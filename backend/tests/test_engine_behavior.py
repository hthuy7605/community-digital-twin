"""Behavioral, invariant, monotonicity, and edge-case tests for the simulation engine."""

from __future__ import annotations

import math

import pytest

from community_twin.simulation.engine import run_simulation
from community_twin.simulation.models import (
    DEFAULT_RESOURCE_SPECS,
    DisruptionConfig,
    DisruptionWindow,
    InterventionConfig,
    ResourceKey,
    ResourceSpec,
    SimulationConfig,
)
from community_twin.simulation.presets import get_presets


def _base_config(
    *,
    population: int = 5000,
    horizon_days: int = 30,
    trials: int = 200,
    seed: int = 42,
    uncertainty_pct: float = 15.0,
    disruptions: dict[ResourceKey, DisruptionConfig] | None = None,
    intervention: InterventionConfig | None = None,
    resource_specs: dict[ResourceKey, ResourceSpec] | None = None,
) -> SimulationConfig:
    return SimulationConfig(
        population=population,
        horizon_days=horizon_days,
        trials=trials,
        seed=seed,
        uncertainty_pct=uncertainty_pct,
        disruptions=disruptions
        or {
            "water": DisruptionConfig(
                start_day=4,
                duration_days=5,
                severity_pct=70.0,
                recovery_days=3,
                demand_surge_pct=10.0,
            ),
            "food": DisruptionConfig(
                start_day=4,
                duration_days=4,
                severity_pct=50.0,
                recovery_days=2,
                demand_surge_pct=0.0,
            ),
            "power": DisruptionConfig(
                start_day=4,
                duration_days=5,
                severity_pct=85.0,
                recovery_days=3,
                demand_surge_pct=15.0,
            ),
        },
        intervention=intervention
        or InterventionConfig(
            extra_reserve_days=2.0,
            rationing_pct=20.0,
            emergency_supply_pct=35.0,
            aid_delay_days=2,
        ),
        resource_specs=resource_specs or DEFAULT_RESOURCE_SPECS,
    )


def test_determinism_identical_seed() -> None:
    cfg = _base_config(seed=123, trials=100)
    assert run_simulation(cfg) == run_simulation(cfg)


def test_invariants_bounds_and_percentile_ordering() -> None:
    res = run_simulation(_base_config())
    for outcome in (res.baseline, res.intervention):
        for rkey in ("water", "food", "power"):
            rdata = outcome.resources[rkey]
            assert len(rdata.gap) == 30
            assert len(rdata.stock) == 30
            for day_band in rdata.gap:
                assert 0.0 <= day_band.p10 <= day_band.p50 <= day_band.p90
            for day_band in rdata.stock:
                assert 0.0 <= day_band.p10 <= day_band.p50 <= day_band.p90
            assert 0.0 <= rdata.kpis.stockout_probability_pct <= 100.0
            assert 0.0 <= rdata.kpis.expected_shortage_days <= 30.0


def test_zero_uncertainty_collapses_percentiles_and_zero_disruption_has_zero_gap() -> None:
    no_disruption: dict[ResourceKey, DisruptionConfig] = {
        "water": DisruptionConfig(
            start_day=5, duration_days=0, severity_pct=0.0, recovery_days=0, demand_surge_pct=0.0
        ),
        "food": DisruptionConfig(
            start_day=5, duration_days=0, severity_pct=0.0, recovery_days=0, demand_surge_pct=0.0
        ),
        "power": DisruptionConfig(
            start_day=5, duration_days=0, severity_pct=0.0, recovery_days=0, demand_surge_pct=0.0
        ),
    }
    cfg = _base_config(uncertainty_pct=0.0, disruptions=no_disruption)
    res = run_simulation(cfg)
    for rkey in ("water", "food", "power"):
        base_r = res.baseline.resources[rkey]
        assert base_r.kpis.total_unmet_demand_p50 == 0.0
        assert base_r.kpis.stockout_probability_pct == 0.0
        assert res.comparison[rkey].unmet_demand_reduction_pct == 0.0
        assert math.isfinite(res.comparison[rkey].unmet_demand_reduction_pct)
        for pt in base_r.stock:
            assert pt.p10 == pt.p50 == pt.p90


def test_complete_supply_cut_with_zero_reserve_matches_full_demand() -> None:
    spec = DEFAULT_RESOURCE_SPECS["water"]
    zero_reserve_specs: dict[ResourceKey, ResourceSpec] = {
        **DEFAULT_RESOURCE_SPECS,
        "water": ResourceSpec(
            key="water",
            label=spec.label,
            unit=spec.unit,
            per_capita_demand=spec.per_capita_demand,
            supply_ratio=1.0,
            initial_reserve_days=0.0,
            max_capacity_days=5.0,
        ),
    }
    disruptions: dict[ResourceKey, DisruptionConfig] = {
        "water": DisruptionConfig(
            start_day=3, duration_days=4, severity_pct=100.0, recovery_days=0, demand_surge_pct=0.0
        ),
        "food": DisruptionConfig(
            start_day=3, duration_days=0, severity_pct=0.0, recovery_days=0, demand_surge_pct=0.0
        ),
        "power": DisruptionConfig(
            start_day=3, duration_days=0, severity_pct=0.0, recovery_days=0, demand_surge_pct=0.0
        ),
    }
    cfg = _base_config(
        population=1000,
        horizon_days=10,
        trials=50,
        uncertainty_pct=0.0,
        disruptions=disruptions,
        intervention=InterventionConfig(),
        resource_specs=zero_reserve_specs,
    )
    res = run_simulation(cfg)
    expected_daily = 1000 * spec.per_capita_demand
    assert res.baseline.resources["water"].kpis.total_unmet_demand_p50 == pytest.approx(
        expected_daily * 4
    )
    assert res.baseline.resources["water"].kpis.expected_shortage_days == pytest.approx(4.0)


def test_monotonicity_higher_severity_and_intervention_benefit() -> None:
    base = _base_config()
    mild = _base_config(
        disruptions={
            **base.disruptions,
            "water": DisruptionConfig(
                start_day=4,
                duration_days=5,
                severity_pct=40.0,
                recovery_days=2,
                demand_surge_pct=0.0,
            ),
        }
    )
    severe = _base_config(
        disruptions={
            **base.disruptions,
            "water": DisruptionConfig(
                start_day=4,
                duration_days=5,
                severity_pct=90.0,
                recovery_days=2,
                demand_surge_pct=0.0,
            ),
        }
    )
    res_mild = run_simulation(mild)
    res_severe = run_simulation(severe)
    assert (
        res_severe.baseline.resources["water"].kpis.total_unmet_demand_p50
        >= res_mild.baseline.resources["water"].kpis.total_unmet_demand_p50
    )
    for rkey in ("water", "food", "power"):
        assert (
            res_severe.intervention.resources[rkey].kpis.total_unmet_demand_p50
            <= res_severe.baseline.resources[rkey].kpis.total_unmet_demand_p50
        )
        assert (
            res_severe.intervention.resources[rkey].kpis.expected_shortage_days
            <= res_severe.baseline.resources[rkey].kpis.expected_shortage_days
        )


def test_disruption_beyond_horizon_and_cross_resource_isolation() -> None:
    disruptions_a: dict[ResourceKey, DisruptionConfig] = {
        "water": DisruptionConfig(
            start_day=20, duration_days=5, severity_pct=90.0, recovery_days=2, demand_surge_pct=0.0
        ),
        "food": DisruptionConfig(
            start_day=4, duration_days=4, severity_pct=50.0, recovery_days=2, demand_surge_pct=0.0
        ),
        "power": DisruptionConfig(
            start_day=4, duration_days=5, severity_pct=20.0, recovery_days=2, demand_surge_pct=0.0
        ),
    }
    cfg_a = _base_config(horizon_days=14, disruptions=disruptions_a)
    cfg_b = _base_config(
        horizon_days=14,
        disruptions={
            **disruptions_a,
            "power": DisruptionConfig(
                start_day=4,
                duration_days=5,
                severity_pct=95.0,
                recovery_days=2,
                demand_surge_pct=0.0,
            ),
        },
    )
    res_a = run_simulation(cfg_a)
    res_b = run_simulation(cfg_b)
    assert len(res_a.baseline.resources["water"].gap) == 14
    assert res_a.baseline.resources["water"].kpis.total_unmet_demand_p50 == 0.0
    assert res_a.disruption_windows["water"] == DisruptionWindow(
        start_day=0, end_day=0, recovery_end_day=0
    )
    assert res_a.baseline.resources["food"] == res_b.baseline.resources["food"]
    assert res_a.baseline.resources["water"] == res_b.baseline.resources["water"]


def test_presets_returns_four_valid_runnable_presets() -> None:
    presets = get_presets()
    assert len(presets) == 4
    assert {p.id for p in presets} == {
        "coastal-storm",
        "prolonged-drought",
        "supply-chain-freeze",
        "multi-hazard-surge",
    }
    for preset in presets:
        result = run_simulation(preset.config)
        assert "not" in result.disclaimer.lower()
        assert len(result.assumptions) >= 4


def test_storage_capacity_cap_and_exact_daily_conservation() -> None:
    cfg = _base_config(uncertainty_pct=0.0, trials=50)
    res = run_simulation(cfg)

    for rkey in ("water", "food", "power"):
        spec = DEFAULT_RESOURCE_SPECS[rkey]
        base_demand = cfg.population * spec.per_capita_demand
        base_cap = base_demand * spec.max_capacity_days
        int_initial = base_demand * (
            spec.initial_reserve_days + cfg.intervention.extra_reserve_days
        )
        int_cap = max(base_cap, int_initial)

        base_series = res.baseline.resources[rkey]
        int_series = res.intervention.resources[rkey]

        for pt in base_series.stock:
            assert pt.p90 <= base_cap + 1e-2
        for pt in int_series.stock:
            assert pt.p90 <= int_cap + 1e-2

        # Verify exact deterministic day-by-day conservation:
        # served + gap == demand and stock(t) == clip(available - demand, 0, cap)
        prev_stock = base_demand * spec.initial_reserve_days
        for idx in range(cfg.horizon_days):
            demand = base_series.demand[idx].p50
            supply = base_series.supply[idx].p50
            gap = base_series.gap[idx].p50
            stock = base_series.stock[idx].p50

            available = prev_stock + supply
            served = min(demand, available)
            assert served + gap == pytest.approx(demand, abs=0.05)
            assert gap == pytest.approx(max(0.0, demand - available), abs=0.05)
            assert stock == pytest.approx(min(base_cap, max(0.0, available - demand)), abs=0.05)
            prev_stock = stock
