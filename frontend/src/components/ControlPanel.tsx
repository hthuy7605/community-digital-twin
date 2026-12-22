import { Bookmark, Play, RotateCcw, Save, Sliders, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { PARAMETER_GUIDES, type ParameterGuide } from "../data/parameterGuides";
import type {
  DisruptionConfig,
  InterventionConfig,
  ResourceKey,
  SavedScenario,
  ScenarioPreset,
  SimulationConfig,
} from "../types/simulation";
import { ParamTooltip } from "./ParamTooltip";

interface ControlPanelProps {
  presets: ScenarioPreset[];
  activePresetId: string | null;
  savedScenarios: SavedScenario[];
  config: SimulationConfig;
  activeResource: ResourceKey;
  isLoading: boolean;
  hasPendingChanges: boolean;
  onSelectPreset: (preset: ScenarioPreset) => void;
  onLoadSaved: (scenario: SavedScenario) => void;
  onSaveScenario: (name: string, description: string) => Promise<void>;
  onDeleteScenario: (id: string) => Promise<void>;
  onChangeConfig: (next: SimulationConfig) => void;
  onRunSimulation: () => void;
}

const RESOURCE_LABELS: Record<ResourceKey, string> = {
  water: "Potable Water",
  food: "Emergency Food",
  power: "Backup Power",
};

interface SliderRowProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  guide: ParameterGuide;
  onChange: (value: number) => void;
}

function SliderRow({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  suffix = "",
  guide,
  onChange,
}: SliderRowProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <ParamTooltip label={label} guide={guide}>
          <label
            htmlFor={id}
            className="cursor-help font-medium text-slate-700 decoration-slate-300 decoration-dotted underline-offset-2 hover:underline"
          >
            {label}
          </label>
        </ParamTooltip>
        <span className="font-semibold text-slate-900 tabular-nums">
          {value}
          {suffix}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-teal-600"
      />
    </div>
  );
}

export function ControlPanel({
  presets,
  activePresetId,
  savedScenarios,
  config,
  activeResource,
  isLoading,
  hasPendingChanges,
  onSelectPreset,
  onLoadSaved,
  onSaveScenario,
  onDeleteScenario,
  onChangeConfig,
  onRunSimulation,
}: ControlPanelProps) {
  const [scenarioName, setScenarioName] = useState("");
  const [scenarioDesc, setScenarioDesc] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [trialsDraft, setTrialsDraft] = useState(String(config.trials));
  const [seedDraft, setSeedDraft] = useState(String(config.seed));

  useEffect(() => {
    setTrialsDraft(String(config.trials));
  }, [config.trials]);

  useEffect(() => {
    setSeedDraft(String(config.seed));
  }, [config.seed]);

  const commitTrialsDraft = () => {
    const parsed = Number.parseInt(trialsDraft, 10);
    const clamped = Number.isNaN(parsed)
      ? config.trials
      : Math.min(1000, Math.max(50, parsed));
    setTrialsDraft(String(clamped));
    if (clamped !== config.trials) {
      onChangeConfig({ ...config, trials: clamped });
    }
  };

  const commitSeedDraft = () => {
    const parsed = Number.parseInt(seedDraft, 10);
    const clamped = Number.isNaN(parsed)
      ? config.seed
      : Math.min(2_147_483_647, Math.max(0, parsed));
    setSeedDraft(String(clamped));
    if (clamped !== config.seed) {
      onChangeConfig({ ...config, seed: clamped });
    }
  };

  const currentDisruption = config.disruptions[activeResource];

  const updateDisruption = (patch: Partial<DisruptionConfig>) => {
    onChangeConfig({
      ...config,
      disruptions: {
        ...config.disruptions,
        [activeResource]: { ...currentDisruption, ...patch },
      },
    });
  };

  const updateIntervention = (patch: Partial<InterventionConfig>) => {
    onChangeConfig({
      ...config,
      intervention: { ...config.intervention, ...patch },
    });
  };

  const handleSaveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!scenarioName.trim()) {
      setSaveError("Enter a scenario name before saving.");
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await onSaveScenario(scenarioName.trim(), scenarioDesc.trim());
      setScenarioName("");
      setScenarioDesc("");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save scenario.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <aside className="space-y-4">
      {/* Presets */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Synthetic Scenario Presets
          </h2>
          <Sliders className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        </div>
        <div className="mt-3 space-y-2">
          {presets.map((preset) => {
            const active = preset.id === activePresetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className={`w-full rounded-lg border p-2.5 text-left transition ${
                  active
                    ? "border-teal-600 bg-teal-50/70 ring-1 ring-teal-600"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <div className="text-xs font-semibold text-slate-900">{preset.name}</div>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-600">{preset.summary}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Community & Monte Carlo */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          Community &amp; Uncertainty
        </h2>
        <SliderRow
          id="population-slider"
          label="Synthetic Population"
          value={config.population}
          min={500}
          max={50000}
          step={500}
          guide={PARAMETER_GUIDES.population}
          onChange={(population) => onChangeConfig({ ...config, population })}
        />
        <SliderRow
          id="horizon-slider"
          label="Horizon Length"
          value={config.horizon_days}
          min={7}
          max={60}
          suffix=" days"
          guide={PARAMETER_GUIDES.horizon_days}
          onChange={(horizon_days) =>
            onChangeConfig({
              ...config,
              horizon_days,
              disruptions: {
                water: {
                  ...config.disruptions.water,
                  start_day: Math.min(config.disruptions.water.start_day, horizon_days),
                },
                food: {
                  ...config.disruptions.food,
                  start_day: Math.min(config.disruptions.food.start_day, horizon_days),
                },
                power: {
                  ...config.disruptions.power,
                  start_day: Math.min(config.disruptions.power.start_day, horizon_days),
                },
              },
            })
          }
        />
        <SliderRow
          id="uncertainty-slider"
          label="Stochastic Uncertainty"
          value={config.uncertainty_pct}
          min={0}
          max={40}
          suffix="%"
          guide={PARAMETER_GUIDES.uncertainty_pct}
          onChange={(uncertainty_pct) => onChangeConfig({ ...config, uncertainty_pct })}
        />
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <div>
            <ParamTooltip label="Monte Carlo Trials" guide={PARAMETER_GUIDES.trials}>
              <label
                htmlFor="trials-input"
                className="block cursor-help text-[11px] font-medium text-slate-600 decoration-slate-300 decoration-dotted underline-offset-2 hover:underline"
              >
                Monte Carlo Trials
              </label>
            </ParamTooltip>
            <input
              id="trials-input"
              type="number"
              min={50}
              max={1000}
              step={50}
              value={trialsDraft}
              onChange={(e) => {
                const raw = e.target.value;
                setTrialsDraft(raw);
                const parsed = Number.parseInt(raw, 10);
                if (!Number.isNaN(parsed) && parsed >= 50 && parsed <= 1000) {
                  onChangeConfig({ ...config, trials: parsed });
                }
              }}
              onBlur={commitTrialsDraft}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <ParamTooltip label="Random Seed" guide={PARAMETER_GUIDES.seed}>
              <label
                htmlFor="seed-input"
                className="block cursor-help text-[11px] font-medium text-slate-600 decoration-slate-300 decoration-dotted underline-offset-2 hover:underline"
              >
                Random Seed
              </label>
            </ParamTooltip>
            <input
              id="seed-input"
              type="number"
              min={0}
              max={2147483647}
              value={seedDraft}
              onChange={(e) => {
                const raw = e.target.value;
                setSeedDraft(raw);
                const parsed = Number.parseInt(raw, 10);
                if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 2_147_483_647) {
                  onChangeConfig({ ...config, seed: parsed });
                }
              }}
              onBlur={commitSeedDraft}
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Active Resource Disruption */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-wide text-rose-700 uppercase">
            Disruption — {RESOURCE_LABELS[activeResource]}
          </h2>
        </div>
        <SliderRow
          id="disruption-severity"
          label="Supply Drop Severity"
          value={currentDisruption.severity_pct}
          min={0}
          max={100}
          step={5}
          suffix="%"
          guide={PARAMETER_GUIDES.severity_pct}
          onChange={(severity_pct) => updateDisruption({ severity_pct })}
        />
        <SliderRow
          id="disruption-start"
          label="Outage Start Day"
          value={currentDisruption.start_day}
          min={1}
          max={config.horizon_days}
          suffix=""
          guide={PARAMETER_GUIDES.start_day}
          onChange={(start_day) => updateDisruption({ start_day })}
        />
        <SliderRow
          id="disruption-duration"
          label="Outage Duration"
          value={currentDisruption.duration_days}
          min={0}
          max={30}
          suffix=" days"
          guide={PARAMETER_GUIDES.duration_days}
          onChange={(duration_days) => updateDisruption({ duration_days })}
        />
        <SliderRow
          id="disruption-recovery"
          label="Recovery Ramp"
          value={currentDisruption.recovery_days}
          min={0}
          max={15}
          suffix=" days"
          guide={PARAMETER_GUIDES.recovery_days}
          onChange={(recovery_days) => updateDisruption({ recovery_days })}
        />
        <SliderRow
          id="disruption-surge"
          label="Disruption Demand Surge"
          value={currentDisruption.demand_surge_pct}
          min={0}
          max={60}
          step={5}
          suffix="%"
          guide={PARAMETER_GUIDES.demand_surge_pct}
          onChange={(demand_surge_pct) => updateDisruption({ demand_surge_pct })}
        />
      </section>

      {/* Intervention Levers */}
      <section className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/30 p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-wide text-teal-800 uppercase">
            Intervention Levers
          </h2>
          <button
            type="button"
            onClick={() =>
              updateIntervention({
                extra_reserve_days: 0,
                rationing_pct: 0,
                emergency_supply_pct: 0,
                aid_delay_days: 2,
              })
            }
            className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Zero levers
          </button>
        </div>
        <SliderRow
          id="int-reserve"
          label="Pre-positioned Extra Reserves"
          value={config.intervention.extra_reserve_days}
          min={0}
          max={10}
          step={0.5}
          suffix=" days"
          guide={PARAMETER_GUIDES.extra_reserve_days}
          onChange={(extra_reserve_days) => updateIntervention({ extra_reserve_days })}
        />
        <SliderRow
          id="int-rationing"
          label="Demand Conservation / Rationing"
          value={config.intervention.rationing_pct}
          min={0}
          max={40}
          step={5}
          suffix="%"
          guide={PARAMETER_GUIDES.rationing_pct}
          onChange={(rationing_pct) => updateIntervention({ rationing_pct })}
        />
        <SliderRow
          id="int-aid"
          label="Emergency Aid Inflow"
          value={config.intervention.emergency_supply_pct}
          min={0}
          max={80}
          step={5}
          suffix="%"
          guide={PARAMETER_GUIDES.emergency_supply_pct}
          onChange={(emergency_supply_pct) => updateIntervention({ emergency_supply_pct })}
        />
        <SliderRow
          id="int-delay"
          label="Aid Mobilization Delay"
          value={config.intervention.aid_delay_days}
          min={0}
          max={10}
          suffix=" days"
          guide={PARAMETER_GUIDES.aid_delay_days}
          onChange={(aid_delay_days) => updateIntervention({ aid_delay_days })}
        />

        {hasPendingChanges && (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
            Parameters modified — click Run Simulation to update results.
          </p>
        )}

        <button
          type="button"
          onClick={onRunSimulation}
          disabled={isLoading}
          className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          {isLoading ? "Running Monte Carlo..." : "Run Simulation"}
        </button>
      </section>

      {/* Saved Scenarios (SQLite, synthetic only) */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Saved Scenarios (Local SQLite)
          </h2>
          <Bookmark className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        </div>
        <p className="text-[11px] text-slate-500">
          Stores synthetic parameters only — do not enter personal information.
        </p>

        <form onSubmit={(e) => void handleSaveSubmit(e)} className="space-y-2">
          <div>
            <label htmlFor="scenario-name" className="sr-only">
              Scenario Name
            </label>
            <input
              id="scenario-name"
              type="text"
              placeholder="Scenario name (e.g., Harbor Drill v2)"
              maxLength={100}
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="scenario-desc" className="sr-only">
              Scenario Description
            </label>
            <input
              id="scenario-desc"
              type="text"
              placeholder="Optional short notes"
              maxLength={400}
              value={scenarioDesc}
              onChange={(e) => setScenarioDesc(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
            />
          </div>
          {saveError && <p className="text-[11px] font-medium text-rose-700">{saveError}</p>}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? "Saving..." : "Save Scenario"}
          </button>
        </form>

        {savedScenarios.length > 0 && (
          <ul className="divide-y divide-slate-100 pt-1">
            {savedScenarios.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                <button
                  type="button"
                  onClick={() => onLoadSaved(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate text-xs font-semibold text-slate-800 hover:text-teal-700">
                    {item.name}
                  </div>
                  {item.description && (
                    <div className="truncate text-[11px] text-slate-500">{item.description}</div>
                  )}
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${item.name}`}
                  onClick={() => void onDeleteScenario(item.id)}
                  className="rounded p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
}
