"""Pydantic v2 request and response schemas for the Community Digital Twin API."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from community_twin.simulation.models import (
    DailyBand,
    DisruptionConfig,
    DisruptionWindow,
    InterventionConfig,
    ResourceComparison,
    ResourceKey,
    ResourceKpis,
    ResourceSeries,
    ScenarioPreset,
    SimulationConfig,
    SimulationResult,
)
from community_twin.storage.repository import SavedScenarioRecord


class DisruptionSchema(BaseModel):
    """Supply disruption parameters for one resource."""

    model_config = ConfigDict(extra="forbid")

    start_day: int = Field(default=4, ge=1, le=60)
    duration_days: int = Field(default=5, ge=0, le=60)
    severity_pct: float = Field(default=60.0, ge=0.0, le=100.0)
    recovery_days: int = Field(default=3, ge=0, le=30)
    demand_surge_pct: float = Field(default=0.0, ge=0.0, le=100.0)

    def to_domain(self) -> DisruptionConfig:
        return DisruptionConfig(
            start_day=self.start_day,
            duration_days=self.duration_days,
            severity_pct=self.severity_pct,
            recovery_days=self.recovery_days,
            demand_surge_pct=self.demand_surge_pct,
        )

    @classmethod
    def from_domain(cls, cfg: DisruptionConfig) -> DisruptionSchema:
        return cls(
            start_day=cfg.start_day,
            duration_days=cfg.duration_days,
            severity_pct=cfg.severity_pct,
            recovery_days=cfg.recovery_days,
            demand_surge_pct=cfg.demand_surge_pct,
        )


class DisruptionsMapSchema(BaseModel):
    """Disruption configuration keyed by the three synthetic community resources."""

    model_config = ConfigDict(extra="forbid")

    water: DisruptionSchema
    food: DisruptionSchema
    power: DisruptionSchema

    def to_domain(self) -> dict[ResourceKey, DisruptionConfig]:
        return {
            "water": self.water.to_domain(),
            "food": self.food.to_domain(),
            "power": self.power.to_domain(),
        }

    @classmethod
    def from_domain(cls, items: dict[ResourceKey, DisruptionConfig]) -> DisruptionsMapSchema:
        return cls(
            water=DisruptionSchema.from_domain(items["water"]),
            food=DisruptionSchema.from_domain(items["food"]),
            power=DisruptionSchema.from_domain(items["power"]),
        )


class InterventionSchema(BaseModel):
    """Community intervention levers compared against Baseline."""

    model_config = ConfigDict(extra="forbid")

    extra_reserve_days: float = Field(default=0.0, ge=0.0, le=14.0)
    rationing_pct: float = Field(default=0.0, ge=0.0, le=40.0)
    emergency_supply_pct: float = Field(default=0.0, ge=0.0, le=100.0)
    aid_delay_days: int = Field(default=2, ge=0, le=30)

    def to_domain(self) -> InterventionConfig:
        return InterventionConfig(
            extra_reserve_days=self.extra_reserve_days,
            rationing_pct=self.rationing_pct,
            emergency_supply_pct=self.emergency_supply_pct,
            aid_delay_days=self.aid_delay_days,
        )

    @classmethod
    def from_domain(cls, cfg: InterventionConfig) -> InterventionSchema:
        return cls(
            extra_reserve_days=cfg.extra_reserve_days,
            rationing_pct=cfg.rationing_pct,
            emergency_supply_pct=cfg.emergency_supply_pct,
            aid_delay_days=cfg.aid_delay_days,
        )


class SimulationRequest(BaseModel):
    """Validated simulation payload enforcing synthetic bounds."""

    model_config = ConfigDict(extra="forbid")

    population: int = Field(default=5000, ge=100, le=250_000)
    horizon_days: int = Field(default=30, ge=7, le=60)
    trials: int = Field(default=300, ge=50, le=1_000)
    seed: int = Field(default=42, ge=0, le=2_147_483_647)
    uncertainty_pct: float = Field(default=15.0, ge=0.0, le=50.0)
    disruptions: DisruptionsMapSchema
    intervention: InterventionSchema = Field(default_factory=InterventionSchema)

    def to_domain(self) -> SimulationConfig:
        return SimulationConfig(
            population=self.population,
            horizon_days=self.horizon_days,
            trials=self.trials,
            seed=self.seed,
            uncertainty_pct=self.uncertainty_pct,
            disruptions=self.disruptions.to_domain(),
            intervention=self.intervention.to_domain(),
        )

    @classmethod
    def from_domain(cls, cfg: SimulationConfig) -> SimulationRequest:
        return cls(
            population=cfg.population,
            horizon_days=cfg.horizon_days,
            trials=cfg.trials,
            seed=cfg.seed,
            uncertainty_pct=cfg.uncertainty_pct,
            disruptions=DisruptionsMapSchema.from_domain(cfg.disruptions),
            intervention=InterventionSchema.from_domain(cfg.intervention),
        )


class DailyBandSchema(BaseModel):
    day: int
    p10: float
    p50: float
    p90: float

    @classmethod
    def from_domain(cls, item: DailyBand) -> DailyBandSchema:
        return cls(day=item.day, p10=item.p10, p50=item.p50, p90=item.p90)


class ResourceKpisSchema(BaseModel):
    total_unmet_demand_p50: float
    total_unmet_demand_p90: float
    peak_daily_gap_p50: float
    peak_daily_gap_p90: float
    expected_shortage_days: float
    stockout_probability_pct: float

    @classmethod
    def from_domain(cls, item: ResourceKpis) -> ResourceKpisSchema:
        return cls(
            total_unmet_demand_p50=item.total_unmet_demand_p50,
            total_unmet_demand_p90=item.total_unmet_demand_p90,
            peak_daily_gap_p50=item.peak_daily_gap_p50,
            peak_daily_gap_p90=item.peak_daily_gap_p90,
            expected_shortage_days=item.expected_shortage_days,
            stockout_probability_pct=item.stockout_probability_pct,
        )


class ResourceSeriesSchema(BaseModel):
    key: ResourceKey
    label: str
    unit: str
    gap: list[DailyBandSchema]
    stock: list[DailyBandSchema]
    demand: list[DailyBandSchema]
    supply: list[DailyBandSchema]
    kpis: ResourceKpisSchema

    @classmethod
    def from_domain(cls, item: ResourceSeries) -> ResourceSeriesSchema:
        return cls(
            key=item.key,
            label=item.label,
            unit=item.unit,
            gap=[DailyBandSchema.from_domain(b) for b in item.gap],
            stock=[DailyBandSchema.from_domain(b) for b in item.stock],
            demand=[DailyBandSchema.from_domain(b) for b in item.demand],
            supply=[DailyBandSchema.from_domain(b) for b in item.supply],
            kpis=ResourceKpisSchema.from_domain(item.kpis),
        )


class ScenarioOutcomeSchema(BaseModel):
    resources: dict[ResourceKey, ResourceSeriesSchema]


class ResourceComparisonSchema(BaseModel):
    unmet_demand_reduction_pct: float
    shortage_days_saved: float
    stockout_probability_delta_pct: float

    @classmethod
    def from_domain(cls, item: ResourceComparison) -> ResourceComparisonSchema:
        return cls(
            unmet_demand_reduction_pct=item.unmet_demand_reduction_pct,
            shortage_days_saved=item.shortage_days_saved,
            stockout_probability_delta_pct=item.stockout_probability_delta_pct,
        )


class DisruptionWindowSchema(BaseModel):
    start_day: int
    end_day: int
    recovery_end_day: int

    @classmethod
    def from_domain(cls, item: DisruptionWindow) -> DisruptionWindowSchema:
        return cls(
            start_day=item.start_day,
            end_day=item.end_day,
            recovery_end_day=item.recovery_end_day,
        )


class SimulationResponse(BaseModel):
    horizon_days: int
    trials: int
    seed: int
    uncertainty_pct: float
    baseline: ScenarioOutcomeSchema
    intervention: ScenarioOutcomeSchema
    comparison: dict[ResourceKey, ResourceComparisonSchema]
    disruption_windows: dict[ResourceKey, DisruptionWindowSchema]
    assumptions: list[str]
    disclaimer: str

    @classmethod
    def from_domain(cls, res: SimulationResult) -> SimulationResponse:
        return cls(
            horizon_days=res.horizon_days,
            trials=res.trials,
            seed=res.seed,
            uncertainty_pct=res.uncertainty_pct,
            baseline=ScenarioOutcomeSchema(
                resources={
                    k: ResourceSeriesSchema.from_domain(v)
                    for k, v in res.baseline.resources.items()
                }
            ),
            intervention=ScenarioOutcomeSchema(
                resources={
                    k: ResourceSeriesSchema.from_domain(v)
                    for k, v in res.intervention.resources.items()
                }
            ),
            comparison={
                k: ResourceComparisonSchema.from_domain(v)
                for k, v in res.comparison.items()
            },
            disruption_windows={
                k: DisruptionWindowSchema.from_domain(v)
                for k, v in res.disruption_windows.items()
            },
            assumptions=list(res.assumptions),
            disclaimer=res.disclaimer,
        )


class ScenarioPresetSchema(BaseModel):
    id: str
    name: str
    summary: str
    config: SimulationRequest

    @classmethod
    def from_domain(cls, preset: ScenarioPreset) -> ScenarioPresetSchema:
        return cls(
            id=preset.id,
            name=preset.name,
            summary=preset.summary,
            config=SimulationRequest.from_domain(preset.config),
        )


class SaveScenarioRequest(BaseModel):
    """Payload to save a named synthetic scenario configuration (zero PII)."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=400)
    config: SimulationRequest

    @field_validator("name")
    @classmethod
    def validate_non_blank_name(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Scenario name must not be blank.")
        return trimmed

    @field_validator("description")
    @classmethod
    def strip_description(cls, value: str) -> str:
        return value.strip()


class SavedScenarioSchema(BaseModel):
    id: str
    name: str
    description: str
    config: SimulationRequest
    created_at: str

    @classmethod
    def from_record(cls, record: SavedScenarioRecord) -> SavedScenarioSchema:
        return cls(
            id=record.id,
            name=record.name,
            description=record.description,
            config=SimulationRequest.model_validate(record.config),
            created_at=record.created_at,
        )


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    database: Literal["ok", "error"]
