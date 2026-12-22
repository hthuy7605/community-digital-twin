export type ResourceKey = "water" | "food" | "power";

export interface DisruptionConfig {
  start_day: number;
  duration_days: number;
  severity_pct: number;
  recovery_days: number;
  demand_surge_pct: number;
}

export interface DisruptionsMap {
  water: DisruptionConfig;
  food: DisruptionConfig;
  power: DisruptionConfig;
}

export interface InterventionConfig {
  extra_reserve_days: number;
  rationing_pct: number;
  emergency_supply_pct: number;
  aid_delay_days: number;
}

export interface SimulationConfig {
  population: number;
  horizon_days: number;
  trials: number;
  seed: number;
  uncertainty_pct: number;
  disruptions: DisruptionsMap;
  intervention: InterventionConfig;
}

export interface DailyBand {
  day: number;
  p10: number;
  p50: number;
  p90: number;
}

export interface ResourceKpis {
  total_unmet_demand_p50: number;
  total_unmet_demand_p90: number;
  peak_daily_gap_p50: number;
  peak_daily_gap_p90: number;
  expected_shortage_days: number;
  stockout_probability_pct: number;
}

export interface ResourceSeries {
  key: ResourceKey;
  label: string;
  unit: string;
  gap: DailyBand[];
  stock: DailyBand[];
  demand: DailyBand[];
  supply: DailyBand[];
  kpis: ResourceKpis;
}

export interface ScenarioOutcome {
  resources: Record<ResourceKey, ResourceSeries>;
}

export interface ResourceComparison {
  unmet_demand_reduction_pct: number;
  shortage_days_saved: number;
  stockout_probability_delta_pct: number;
}

export interface DisruptionWindow {
  start_day: number;
  end_day: number;
  recovery_end_day: number;
}

export interface SimulationResponse {
  horizon_days: number;
  trials: number;
  seed: number;
  uncertainty_pct: number;
  baseline: ScenarioOutcome;
  intervention: ScenarioOutcome;
  comparison: Record<ResourceKey, ResourceComparison>;
  disruption_windows: Record<ResourceKey, DisruptionWindow>;
  assumptions: string[];
  disclaimer: string;
}

export interface ScenarioPreset {
  id: string;
  name: string;
  summary: string;
  config: SimulationConfig;
}

export interface SavedScenario {
  id: string;
  name: string;
  description: string;
  config: SimulationConfig;
  created_at: string;
}

export interface SaveScenarioPayload {
  name: string;
  description: string;
  config: SimulationConfig;
}
