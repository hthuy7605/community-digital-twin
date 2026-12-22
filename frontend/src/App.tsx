import { Activity, Droplets, RefreshCw, Utensils, Zap } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  deleteScenarioApi,
  fetchPresets,
  fetchSavedScenarios,
  runSimulationApi,
  saveScenarioApi,
} from "./api/client";
import { AssumptionsPanel } from "./components/AssumptionsPanel";
import { ControlPanel } from "./components/ControlPanel";
import { DisclaimerBanner } from "./components/DisclaimerBanner";
import { GapUncertaintyChart } from "./components/GapUncertaintyChart";
import { InventoryChart } from "./components/InventoryChart";
import { KpiGrid } from "./components/KpiGrid";
import type {
  ResourceKey,
  SavedScenario,
  ScenarioPreset,
  SimulationConfig,
  SimulationResponse,
} from "./types/simulation";

const RESOURCE_TABS: Array<{
  key: ResourceKey;
  label: string;
  Icon: typeof Droplets;
}> = [
  { key: "water", label: "Potable Water", Icon: Droplets },
  { key: "food", label: "Emergency Food", Icon: Utensils },
  { key: "power", label: "Backup Power", Icon: Zap },
];

export default function App() {
  const [presets, setPresets] = useState<ScenarioPreset[]>([]);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [savedScenarios, setSavedScenarios] = useState<SavedScenario[]>([]);
  const [config, setConfig] = useState<SimulationConfig | null>(null);
  const [lastSimulatedConfig, setLastSimulatedConfig] = useState<SimulationConfig | null>(null);
  const [activeResource, setActiveResource] = useState<ResourceKey>("water");
  const [result, setResult] = useState<SimulationResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [retryAction, setRetryAction] = useState<"bootstrap" | "simulate" | "scenarios">("bootstrap");

  const simAbortRef = useRef<AbortController | null>(null);
  const bootAbortRef = useRef<AbortController | null>(null);

  const executeSimulation = useCallback(async (nextConfig: SimulationConfig) => {
    simAbortRef.current?.abort();
    const controller = new AbortController();
    simAbortRef.current = controller;

    setIsLoading(true);
    setError(null);
    setRetryAction("simulate");
    try {
      const response = await runSimulationApi(nextConfig, controller.signal);
      if (!controller.signal.aborted) {
        setResult(response);
        setLastSimulatedConfig(nextConfig);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : "Unable to run simulation.");
        setRetryAction("simulate");
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  const reloadSavedScenarios = useCallback(async () => {
    setError(null);
    try {
      const loaded = await fetchSavedScenarios();
      setSavedScenarios(loaded);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Saved scenarios unavailable: ${err.message}`
          : "Saved scenarios unavailable.",
      );
      setRetryAction("scenarios");
    }
  }, []);

  const bootstrap = useCallback(async () => {
    bootAbortRef.current?.abort();
    const controller = new AbortController();
    bootAbortRef.current = controller;

    setIsLoading(true);
    setError(null);
    setRetryAction("bootstrap");
    try {
      const loadedPresets = await fetchPresets(controller.signal);
      if (controller.signal.aborted) return;

      let loadedSaved: SavedScenario[] = [];
      let savedLoadWarning: string | null = null;
      try {
        loadedSaved = await fetchSavedScenarios(controller.signal);
      } catch (savedErr) {
        if (savedErr instanceof DOMException && savedErr.name === "AbortError") return;
        savedLoadWarning =
          savedErr instanceof Error
            ? `Saved scenarios unavailable: ${savedErr.message}`
            : "Saved scenarios unavailable.";
      }
      if (controller.signal.aborted) return;

      setPresets(loadedPresets);
      setSavedScenarios(loadedSaved);
      if (loadedPresets.length > 0) {
        const initial = loadedPresets[0];
        setActivePresetId(initial.id);
        setConfig(initial.config);
        await executeSimulation(initial.config);
        if (savedLoadWarning && !controller.signal.aborted) {
          setError(savedLoadWarning);
          setRetryAction("scenarios");
        }
      } else {
        setIsLoading(false);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Failed to initialize simulator.");
      setRetryAction("bootstrap");
      setIsLoading(false);
    }
  }, [executeSimulation]);

  useEffect(() => {
    void bootstrap();
    return () => {
      bootAbortRef.current?.abort();
      simAbortRef.current?.abort();
    };
  }, [bootstrap]);

  const handleSelectPreset = (preset: ScenarioPreset) => {
    setActivePresetId(preset.id);
    setConfig(preset.config);
    void executeSimulation(preset.config);
  };

  const handleLoadSaved = (scenario: SavedScenario) => {
    setActivePresetId(null);
    setConfig(scenario.config);
    void executeSimulation(scenario.config);
  };

  const handleSaveScenario = async (name: string, description: string) => {
    if (!config) return;
    const created = await saveScenarioApi({ name, description, config });
    setSavedScenarios((prev) => [created, ...prev]);
  };

  const handleDeleteScenario = async (scenarioId: string) => {
    try {
      setError(null);
      await deleteScenarioApi(scenarioId);
      setSavedScenarios((prev) => prev.filter((item) => item.id !== scenarioId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete saved scenario.");
    }
  };

  const handleChangeConfig = (next: SimulationConfig) => {
    setActivePresetId(null);
    setConfig(next);
  };

  const handleRetry = () => {
    if (retryAction === "scenarios") {
      void reloadSavedScenarios();
    } else if (retryAction === "simulate" && config) {
      void executeSimulation(config);
    } else {
      void bootstrap();
    }
  };

  const hasPendingChanges = Boolean(
    config &&
      lastSimulatedConfig &&
      JSON.stringify(config) !== JSON.stringify(lastSimulatedConfig),
  );

  const activeBaseline = result?.baseline.resources[activeResource];
  const activeIntervention = result?.intervention.resources[activeResource];
  const activeComparison = result?.comparison[activeResource];
  const activeWindow = result?.disruption_windows[activeResource];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <DisclaimerBanner text={result?.disclaimer} />

      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white shadow-xs">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                Community Digital Twin
              </h1>
              <p className="text-xs text-slate-500">
                Configurable Synthetic Resource-Shortage &amp; Intervention Explorer
              </p>
            </div>
          </div>

          {result && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
              <span className="rounded-md bg-slate-100 px-2.5 py-1 font-medium">
                {result.trials} Monte Carlo trials
              </span>
              <span className="rounded-md bg-slate-100 px-2.5 py-1 font-medium">
                Seed #{result.seed}
              </span>
              <span className="rounded-md bg-slate-100 px-2.5 py-1 font-medium">
                {result.horizon_days}-day horizon
              </span>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        {error && (
          <div
            role="alert"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          >
            <div>
              <span className="font-semibold">Simulation error: </span>
              {error}
            </div>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 rounded-md bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[330px_1fr]">
          {config ? (
            <ControlPanel
              presets={presets}
              activePresetId={activePresetId}
              savedScenarios={savedScenarios}
              config={config}
              activeResource={activeResource}
              isLoading={isLoading}
              hasPendingChanges={hasPendingChanges}
              onSelectPreset={handleSelectPreset}
              onLoadSaved={handleLoadSaved}
              onSaveScenario={handleSaveScenario}
              onDeleteScenario={handleDeleteScenario}
              onChangeConfig={handleChangeConfig}
              onRunSimulation={() => void executeSimulation(config)}
            />
          ) : isLoading ? (
            <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white p-4" />
          ) : (
            <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-4 text-center text-xs text-slate-500">
              <p>Controls unavailable while backend is unreachable.</p>
            </div>
          )}

          <div className="min-w-0 space-y-5">
            {/* Resource tabs */}
            <div
              role="tablist"
              aria-label="Community resources"
              className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs"
            >
              {RESOURCE_TABS.map(({ key, label, Icon }) => {
                const selected = activeResource === key;
                const prob = result?.baseline.resources[key].kpis.stockout_probability_pct;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveResource(key)}
                    className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                      selected
                        ? "bg-slate-900 text-white shadow-xs"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{label}</span>
                    {typeof prob === "number" && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                          selected
                            ? "bg-white/15 text-white"
                            : prob > 50
                              ? "bg-rose-100 text-rose-700"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {prob.toFixed(0)}% risk
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {activeBaseline && activeIntervention && activeComparison && activeWindow ? (
              <>
                <KpiGrid
                  baseline={activeBaseline}
                  intervention={activeIntervention}
                  comparison={activeComparison}
                />

                <GapUncertaintyChart
                  baseline={activeBaseline}
                  intervention={activeIntervention}
                  window={activeWindow}
                />

                <InventoryChart
                  baseline={activeBaseline}
                  intervention={activeIntervention}
                  window={activeWindow}
                />

                <AssumptionsPanel assumptions={result.assumptions} />
              </>
            ) : (
              <div className="flex h-80 items-center justify-center rounded-xl border border-slate-200 bg-white text-sm text-slate-500">
                {isLoading
                  ? "Running Monte Carlo resource simulation..."
                  : "Adjust parameters and click Run Simulation to inspect results."}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
