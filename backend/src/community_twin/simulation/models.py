"""Domain dataclasses and synthetic baseline parameters for Community Digital Twin."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

ResourceKey = Literal["water", "food", "power"]
RESOURCE_ORDER: tuple[ResourceKey, ...] = ("water", "food", "power")

EDUCATIONAL_DISCLAIMER: str = (
    "Educational Simulation Only — Synthetic Data. "
    "These outputs explore stylized 'what-if' sensitivity under explicit assumptions "
    "and are NOT real-world forecasts, predictions, or emergency operational guidance."
)

MODEL_ASSUMPTIONS: tuple[str, ...] = (
    "All population, demand, supply, and storage figures are synthetic community-level aggregates.",
    "Daily demand scales linearly with population and applies bounded normal uncertainty "
    "(clipped to 50%-150% of nominal) plus optional disruption demand surges.",
    "Supply inflows are reduced by the configured disruption severity over the outage window "
    "and recover linearly over the configured recovery period.",
    "Baseline and Intervention runs share identical Monte Carlo random draws (Common Random "
    "Numbers) so differences reflect intervention levers rather than sampling noise.",
    "Resources are modeled independently in v1 (cascading power-to-water pump coupling, "
    "spatial distribution bottlenecks, and panic hoarding are intentionally excluded).",
    "Conservation holds strictly on every simulated day: served + gap = demand, "
    "gap >= 0, and 0 <= stock <= effective storage capacity.",
)


@dataclass(frozen=True, slots=True)
class ResourceSpec:
    """Synthetic per-capita baseline specification for a single community resource."""

    key: ResourceKey
    label: str
    unit: str
    per_capita_demand: float
    supply_ratio: float
    initial_reserve_days: float
    max_capacity_days: float


DEFAULT_RESOURCE_SPECS: dict[ResourceKey, ResourceSpec] = {
    "water": ResourceSpec(
        key="water",
        label="Potable Water",
        unit="Liters",
        per_capita_demand=15.0,
        supply_ratio=1.05,
        initial_reserve_days=3.0,
        max_capacity_days=5.0,
    ),
    "food": ResourceSpec(
        key="food",
        label="Emergency Food",
        unit="Meals",
        per_capita_demand=2.5,
        supply_ratio=1.05,
        initial_reserve_days=5.0,
        max_capacity_days=10.0,
    ),
    "power": ResourceSpec(
        key="power",
        label="Backup Power",
        unit="kWh",
        per_capita_demand=3.0,
        supply_ratio=1.05,
        initial_reserve_days=2.0,
        max_capacity_days=4.0,
    ),
}


@dataclass(frozen=True, slots=True)
class DisruptionConfig:
    """Supply disruption and demand-surge settings for one resource."""

    start_day: int = 4
    duration_days: int = 5
    severity_pct: float = 60.0
    recovery_days: int = 3
    demand_surge_pct: float = 0.0


@dataclass(frozen=True, slots=True)
class InterventionConfig:
    """Community preparedness and response levers compared against Baseline."""

    extra_reserve_days: float = 0.0
    rationing_pct: float = 0.0
    emergency_supply_pct: float = 0.0
    aid_delay_days: int = 2


@dataclass(frozen=True, slots=True)
class SimulationConfig:
    """Full synthetic simulation input configuration."""

    population: int
    horizon_days: int
    trials: int
    seed: int
    uncertainty_pct: float
    disruptions: dict[ResourceKey, DisruptionConfig]
    intervention: InterventionConfig = field(default_factory=InterventionConfig)
    resource_specs: dict[ResourceKey, ResourceSpec] = field(
        default_factory=lambda: dict(DEFAULT_RESOURCE_SPECS)
    )


@dataclass(frozen=True, slots=True)
class DailyBand:
    """Percentile uncertainty band for a single simulated day (1-indexed)."""

    day: int
    p10: float
    p50: float
    p90: float


@dataclass(frozen=True, slots=True)
class ResourceKpis:
    """Summary risk and shortage metrics across Monte Carlo trials."""

    total_unmet_demand_p50: float
    total_unmet_demand_p90: float
    peak_daily_gap_p50: float
    peak_daily_gap_p90: float
    expected_shortage_days: float
    stockout_probability_pct: float


@dataclass(frozen=True, slots=True)
class ResourceSeries:
    """Daily percentile trajectories and KPIs for a single resource in one scenario."""

    key: ResourceKey
    label: str
    unit: str
    gap: tuple[DailyBand, ...]
    stock: tuple[DailyBand, ...]
    demand: tuple[DailyBand, ...]
    supply: tuple[DailyBand, ...]
    kpis: ResourceKpis


@dataclass(frozen=True, slots=True)
class ResourceComparison:
    """Delta summary comparing Intervention against Baseline for one resource."""

    unmet_demand_reduction_pct: float
    shortage_days_saved: float
    stockout_probability_delta_pct: float


@dataclass(frozen=True, slots=True)
class DisruptionWindow:
    """Nominal start and end day (1-indexed, inclusive) of a disruption."""

    start_day: int
    end_day: int
    recovery_end_day: int


@dataclass(frozen=True, slots=True)
class ScenarioOutcome:
    """Simulation outcomes across all three resources for Baseline or Intervention."""

    resources: dict[ResourceKey, ResourceSeries]


@dataclass(frozen=True, slots=True)
class SimulationResult:
    """Complete comparative Monte Carlo simulation output."""

    horizon_days: int
    trials: int
    seed: int
    uncertainty_pct: float
    baseline: ScenarioOutcome
    intervention: ScenarioOutcome
    comparison: dict[ResourceKey, ResourceComparison]
    disruption_windows: dict[ResourceKey, DisruptionWindow]
    assumptions: tuple[str, ...]
    disclaimer: str


@dataclass(frozen=True, slots=True)
class ScenarioPreset:
    """Curated synthetic disruption preset for immediate educational exploration."""

    id: str
    name: str
    summary: str
    config: SimulationConfig
