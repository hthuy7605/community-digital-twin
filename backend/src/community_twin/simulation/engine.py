"""Vectorized NumPy Monte Carlo stock-and-flow simulation engine."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from numpy.typing import NDArray

from community_twin.simulation.models import (
    DEFAULT_RESOURCE_SPECS,
    EDUCATIONAL_DISCLAIMER,
    MODEL_ASSUMPTIONS,
    RESOURCE_ORDER,
    DailyBand,
    DisruptionConfig,
    DisruptionWindow,
    InterventionConfig,
    ResourceComparison,
    ResourceKey,
    ResourceKpis,
    ResourceSeries,
    ResourceSpec,
    ScenarioOutcome,
    SimulationConfig,
    SimulationResult,
)

FloatArray = NDArray[np.float64]


@dataclass(frozen=True, slots=True)
class _ResourceNoise:
    """Shared Common Random Numbers (CRN) draws for one resource across scenarios."""

    demand_noise: FloatArray
    supply_noise: FloatArray
    disruption_loss: FloatArray


def _draw_resource_noise(
    *,
    seed: int,
    resource_index: int,
    trials: int,
    horizon_days: int,
    uncertainty_pct: float,
    disruption: DisruptionConfig,
) -> _ResourceNoise:
    """Generate deterministic CRN arrays for one resource isolated from other resources."""
    sigma = uncertainty_pct / 100.0
    child_seed = np.random.SeedSequence([seed, resource_index + 1])
    rng = np.random.default_rng(child_seed)

    if sigma == 0.0:
        demand_noise = np.ones((trials, horizon_days), dtype=np.float64)
        supply_noise = np.ones((trials, horizon_days), dtype=np.float64)
        dur_eff = np.full(
            trials,
            disruption.duration_days
            if (disruption.duration_days > 0 and disruption.severity_pct > 0.0)
            else 0,
            dtype=np.int64,
        )
        sev_eff = np.full(trials, disruption.severity_pct / 100.0, dtype=np.float64)
    else:
        demand_noise = np.clip(
            rng.normal(1.0, sigma, size=(trials, horizon_days)),
            0.5,
            1.5,
        ).astype(np.float64)
        supply_noise = np.clip(
            rng.normal(1.0, sigma * 0.75, size=(trials, horizon_days)),
            0.5,
            1.5,
        ).astype(np.float64)
        if disruption.duration_days > 0 and disruption.severity_pct > 0.0:
            dur_std = max(0.5, disruption.duration_days * sigma)
            dur_raw = np.rint(
                disruption.duration_days + rng.normal(0.0, dur_std, size=trials)
            )
            dur_eff = np.maximum(1, dur_raw.astype(np.int64))
            sev_factor = rng.normal(1.0, sigma * 0.5, size=trials)
            sev_eff = np.clip(
                (disruption.severity_pct / 100.0) * sev_factor,
                0.0,
                1.0,
            ).astype(np.float64)
        else:
            dur_eff = np.zeros(trials, dtype=np.int64)
            sev_eff = np.zeros(trials, dtype=np.float64)

    disruption_loss = _build_disruption_loss_matrix(
        trials=trials,
        horizon_days=horizon_days,
        start_day=disruption.start_day,
        recovery_days=disruption.recovery_days,
        dur_eff=dur_eff,
        sev_eff=sev_eff,
    )
    return _ResourceNoise(
        demand_noise=demand_noise,
        supply_noise=supply_noise,
        disruption_loss=disruption_loss,
    )


def _build_disruption_loss_matrix(
    *,
    trials: int,
    horizon_days: int,
    start_day: int,
    recovery_days: int,
    dur_eff: NDArray[np.int64],
    sev_eff: FloatArray,
) -> FloatArray:
    """Compute per-trial, per-day fractional supply loss in [0, 1]."""
    loss = np.zeros((trials, horizon_days), dtype=np.float64)
    start_idx = start_day - 1
    if start_idx >= horizon_days:
        return loss

    days = np.arange(horizon_days, dtype=np.int64)[None, :]  # (1, H)
    dur_col = dur_eff[:, None]  # (N, 1)
    sev_col = sev_eff[:, None]  # (N, 1)
    outage_end = start_idx + dur_col

    in_outage = (dur_col > 0) & (days >= start_idx) & (days < outage_end)
    loss = np.where(in_outage, sev_col, loss)

    if recovery_days > 0:
        rec_end = outage_end + recovery_days
        in_recovery = (dur_col > 0) & (days >= outage_end) & (days < rec_end)
        steps_into_recovery = (days - outage_end + 1).astype(np.float64)
        ramp = np.clip(1.0 - steps_into_recovery / float(recovery_days + 1), 0.0, 1.0)
        loss = np.where(in_recovery, sev_col * ramp, loss)

    return np.clip(loss, 0.0, 1.0)


def _to_daily_bands(matrix: FloatArray) -> tuple[DailyBand, ...]:
    """Compute daily P10, P50, P90 bands across trials for an (N, H) array."""
    p10, p50, p90 = np.percentile(matrix, [10.0, 50.0, 90.0], axis=0)
    horizon = matrix.shape[1]
    return tuple(
        DailyBand(
            day=day_idx + 1,
            p10=round(float(p10[day_idx]), 2),
            p50=round(float(p50[day_idx]), 2),
            p90=round(float(p90[day_idx]), 2),
        )
        for day_idx in range(horizon)
    )


def _simulate_single_resource(
    *,
    population: int,
    horizon_days: int,
    spec: ResourceSpec,
    disruption: DisruptionConfig,
    intervention: InterventionConfig,
    noise: _ResourceNoise,
) -> ResourceSeries:
    """Run stock-and-flow daily conservation loop for one resource across all trials."""
    trials = noise.demand_noise.shape[0]
    base_demand = float(population) * spec.per_capita_demand
    base_supply = base_demand * spec.supply_ratio

    initial_stock = base_demand * (spec.initial_reserve_days + intervention.extra_reserve_days)
    max_capacity = max(base_demand * spec.max_capacity_days, initial_stock)

    surge_mult = 1.0 + (disruption.demand_surge_pct / 100.0)
    ration_mult = 1.0 - (intervention.rationing_pct / 100.0)
    aid_daily = base_demand * (intervention.emergency_supply_pct / 100.0)
    aid_start_idx = (disruption.start_day - 1) + intervention.aid_delay_days
    low_stock_threshold = 1.5 * base_demand

    stock_mat = np.zeros((trials, horizon_days), dtype=np.float64)
    gap_mat = np.zeros((trials, horizon_days), dtype=np.float64)
    demand_mat = np.zeros((trials, horizon_days), dtype=np.float64)
    supply_mat = np.zeros((trials, horizon_days), dtype=np.float64)

    current_stock = np.full(trials, initial_stock, dtype=np.float64)

    for day_idx in range(horizon_days):
        loss_t = noise.disruption_loss[:, day_idx]
        disrupted_t = loss_t > 0.0

        demand_t = base_demand * noise.demand_noise[:, day_idx]
        demand_t = np.where(disrupted_t, demand_t * surge_mult, demand_t)

        if intervention.rationing_pct > 0.0:
            ration_active = disrupted_t | (current_stock < low_stock_threshold)
            demand_t = np.where(ration_active, demand_t * ration_mult, demand_t)

        aid_t = (
            np.where(disrupted_t, aid_daily, 0.0)
            if (aid_daily > 0.0 and day_idx >= aid_start_idx)
            else 0.0
        )
        supply_t = np.maximum(
            0.0,
            base_supply * (1.0 - loss_t) * noise.supply_noise[:, day_idx] + aid_t,
        )

        available_t = current_stock + supply_t
        gap_t = np.maximum(0.0, demand_t - available_t)
        next_stock = np.clip(available_t - demand_t, 0.0, max_capacity)

        demand_mat[:, day_idx] = demand_t
        supply_mat[:, day_idx] = supply_t
        gap_mat[:, day_idx] = gap_t
        stock_mat[:, day_idx] = next_stock
        current_stock = next_stock

    total_unmet_per_trial = np.sum(gap_mat, axis=1)
    peak_gap_per_trial = np.max(gap_mat, axis=1)
    shortage_days_per_trial = np.sum(gap_mat > 1e-6, axis=1)
    stockout_prob = float(np.mean(shortage_days_per_trial > 0) * 100.0)

    kpis = ResourceKpis(
        total_unmet_demand_p50=round(float(np.percentile(total_unmet_per_trial, 50.0)), 2),
        total_unmet_demand_p90=round(float(np.percentile(total_unmet_per_trial, 90.0)), 2),
        peak_daily_gap_p50=round(float(np.percentile(peak_gap_per_trial, 50.0)), 2),
        peak_daily_gap_p90=round(float(np.percentile(peak_gap_per_trial, 90.0)), 2),
        expected_shortage_days=round(float(np.mean(shortage_days_per_trial)), 2),
        stockout_probability_pct=round(stockout_prob, 2),
    )

    return ResourceSeries(
        key=spec.key,
        label=spec.label,
        unit=spec.unit,
        gap=_to_daily_bands(gap_mat),
        stock=_to_daily_bands(stock_mat),
        demand=_to_daily_bands(demand_mat),
        supply=_to_daily_bands(supply_mat),
        kpis=kpis,
    )


def _compute_comparison(
    baseline: ResourceSeries,
    intervention: ResourceSeries,
) -> ResourceComparison:
    """Calculate relative and absolute deltas between Intervention and Baseline."""
    base_unmet = baseline.kpis.total_unmet_demand_p50
    int_unmet = intervention.kpis.total_unmet_demand_p50
    if base_unmet <= 0.0:
        reduction_pct = 0.0
    else:
        reduction_pct = round(((base_unmet - int_unmet) / base_unmet) * 100.0, 2)

    days_saved = round(
        baseline.kpis.expected_shortage_days - intervention.kpis.expected_shortage_days,
        2,
    )
    prob_delta = round(
        intervention.kpis.stockout_probability_pct - baseline.kpis.stockout_probability_pct,
        2,
    )
    return ResourceComparison(
        unmet_demand_reduction_pct=reduction_pct,
        shortage_days_saved=days_saved,
        stockout_probability_delta_pct=prob_delta,
    )


def run_simulation(config: SimulationConfig) -> SimulationResult:
    """Run paired Baseline vs. Intervention Monte Carlo simulations using CRN."""
    zero_intervention = InterventionConfig()
    baseline_resources: dict[ResourceKey, ResourceSeries] = {}
    intervention_resources: dict[ResourceKey, ResourceSeries] = {}
    comparisons: dict[ResourceKey, ResourceComparison] = {}
    windows: dict[ResourceKey, DisruptionWindow] = {}

    for idx, rkey in enumerate(RESOURCE_ORDER):
        spec = config.resource_specs.get(rkey, DEFAULT_RESOURCE_SPECS[rkey])
        disruption = config.disruptions[rkey]

        noise = _draw_resource_noise(
            seed=config.seed,
            resource_index=idx,
            trials=config.trials,
            horizon_days=config.horizon_days,
            uncertainty_pct=config.uncertainty_pct,
            disruption=disruption,
        )

        base_series = _simulate_single_resource(
            population=config.population,
            horizon_days=config.horizon_days,
            spec=spec,
            disruption=disruption,
            intervention=zero_intervention,
            noise=noise,
        )
        int_series = _simulate_single_resource(
            population=config.population,
            horizon_days=config.horizon_days,
            spec=spec,
            disruption=disruption,
            intervention=config.intervention,
            noise=noise,
        )

        baseline_resources[rkey] = base_series
        intervention_resources[rkey] = int_series
        comparisons[rkey] = _compute_comparison(base_series, int_series)

        if disruption.duration_days > 0 and disruption.severity_pct > 0.0:
            end_day = min(config.horizon_days, disruption.start_day + disruption.duration_days - 1)
            recovery_end_day = min(
                config.horizon_days,
                disruption.start_day + disruption.duration_days + disruption.recovery_days - 1,
            )
            windows[rkey] = DisruptionWindow(
                start_day=min(config.horizon_days, disruption.start_day),
                end_day=max(min(config.horizon_days, disruption.start_day), end_day),
                recovery_end_day=max(
                    min(config.horizon_days, disruption.start_day), recovery_end_day
                ),
            )
        else:
            windows[rkey] = DisruptionWindow(start_day=0, end_day=0, recovery_end_day=0)

    return SimulationResult(
        horizon_days=config.horizon_days,
        trials=config.trials,
        seed=config.seed,
        uncertainty_pct=config.uncertainty_pct,
        baseline=ScenarioOutcome(resources=baseline_resources),
        intervention=ScenarioOutcome(resources=intervention_resources),
        comparison=comparisons,
        disruption_windows=windows,
        assumptions=MODEL_ASSUMPTIONS,
        disclaimer=EDUCATIONAL_DISCLAIMER,
    )
