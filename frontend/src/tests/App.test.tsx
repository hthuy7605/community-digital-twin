import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import * as client from "../api/client";
import type { SavedScenario, ScenarioPreset, SimulationResponse } from "../types/simulation";

vi.mock("../components/PlotlyChart", () => ({
  PlotlyChart: ({
    ariaLabel,
    data,
  }: {
    ariaLabel: string;
    data: unknown[];
  }) => (
    <div role="img" aria-label={ariaLabel} data-trace-count={data.length}>
      {ariaLabel}
    </div>
  ),
}));

const MOCK_PRESETS: ScenarioPreset[] = [
  {
    id: "coastal-storm",
    name: "Coastal Storm & Grid Outage",
    summary: "Severe power outage and water pumping stress.",
    config: {
      population: 5000,
      horizon_days: 30,
      trials: 200,
      seed: 42,
      uncertainty_pct: 15,
      disruptions: {
        water: { start_day: 4, duration_days: 4, severity_pct: 65, recovery_days: 3, demand_surge_pct: 10 },
        food: { start_day: 4, duration_days: 3, severity_pct: 40, recovery_days: 2, demand_surge_pct: 5 },
        power: { start_day: 4, duration_days: 5, severity_pct: 85, recovery_days: 3, demand_surge_pct: 15 },
      },
      intervention: {
        extra_reserve_days: 2,
        rationing_pct: 20,
        emergency_supply_pct: 35,
        aid_delay_days: 2,
      },
    },
  },
  {
    id: "prolonged-drought",
    name: "Prolonged Drought & Water Main Stress",
    summary: "Sustained potable water drop.",
    config: {
      population: 5000,
      horizon_days: 30,
      trials: 200,
      seed: 108,
      uncertainty_pct: 12,
      disruptions: {
        water: { start_day: 3, duration_days: 14, severity_pct: 55, recovery_days: 5, demand_surge_pct: 15 },
        food: { start_day: 6, duration_days: 5, severity_pct: 20, recovery_days: 2, demand_surge_pct: 0 },
        power: { start_day: 3, duration_days: 8, severity_pct: 25, recovery_days: 3, demand_surge_pct: 20 },
      },
      intervention: {
        extra_reserve_days: 3,
        rationing_pct: 25,
        emergency_supply_pct: 30,
        aid_delay_days: 3,
      },
    },
  },
];

function makeResponse(waterBaseGap = 120000, waterIntGap = 30000): SimulationResponse {
  const days = [1, 2, 3, 4, 5].map((day) => ({ day, p10: 0, p50: day === 4 ? 1000 : 0, p90: 2000 }));
  const stockDays = [1, 2, 3, 4, 5].map((day) => ({ day, p10: 5000, p50: 8000, p90: 12000 }));
  return {
    horizon_days: 30,
    trials: 200,
    seed: 42,
    uncertainty_pct: 15,
    baseline: {
      resources: {
        water: {
          key: "water",
          label: "Potable Water",
          unit: "Liters",
          gap: days,
          stock: stockDays,
          demand: days,
          supply: days,
          kpis: {
            total_unmet_demand_p50: waterBaseGap,
            total_unmet_demand_p90: waterBaseGap * 1.4,
            peak_daily_gap_p50: 45000,
            peak_daily_gap_p90: 62000,
            expected_shortage_days: 3.4,
            stockout_probability_pct: 82.0,
          },
        },
        food: {
          key: "food",
          label: "Emergency Food",
          unit: "Meals",
          gap: days,
          stock: stockDays,
          demand: days,
          supply: days,
          kpis: {
            total_unmet_demand_p50: 4000,
            total_unmet_demand_p90: 6000,
            peak_daily_gap_p50: 2000,
            peak_daily_gap_p90: 3000,
            expected_shortage_days: 1.0,
            stockout_probability_pct: 30.0,
          },
        },
        power: {
          key: "power",
          label: "Backup Power",
          unit: "kWh",
          gap: days,
          stock: stockDays,
          demand: days,
          supply: days,
          kpis: {
            total_unmet_demand_p50: 35000,
            total_unmet_demand_p90: 48000,
            peak_daily_gap_p50: 11000,
            peak_daily_gap_p90: 14000,
            expected_shortage_days: 4.2,
            stockout_probability_pct: 94.0,
          },
        },
      },
    },
    intervention: {
      resources: {
        water: {
          key: "water",
          label: "Potable Water",
          unit: "Liters",
          gap: days,
          stock: stockDays,
          demand: days,
          supply: days,
          kpis: {
            total_unmet_demand_p50: waterIntGap,
            total_unmet_demand_p90: waterIntGap * 1.3,
            peak_daily_gap_p50: 12000,
            peak_daily_gap_p90: 21000,
            expected_shortage_days: 1.1,
            stockout_probability_pct: 28.0,
          },
        },
        food: {
          key: "food",
          label: "Emergency Food",
          unit: "Meals",
          gap: days,
          stock: stockDays,
          demand: days,
          supply: days,
          kpis: {
            total_unmet_demand_p50: 0,
            total_unmet_demand_p90: 500,
            peak_daily_gap_p50: 0,
            peak_daily_gap_p90: 500,
            expected_shortage_days: 0.1,
            stockout_probability_pct: 4.0,
          },
        },
        power: {
          key: "power",
          label: "Backup Power",
          unit: "kWh",
          gap: days,
          stock: stockDays,
          demand: days,
          supply: days,
          kpis: {
            total_unmet_demand_p50: 9500,
            total_unmet_demand_p90: 16000,
            peak_daily_gap_p50: 3800,
            peak_daily_gap_p90: 5900,
            expected_shortage_days: 1.6,
            stockout_probability_pct: 41.0,
          },
        },
      },
    },
    comparison: {
      water: {
        unmet_demand_reduction_pct: 75.0,
        shortage_days_saved: 2.3,
        stockout_probability_delta_pct: -54.0,
      },
      food: {
        unmet_demand_reduction_pct: 100.0,
        shortage_days_saved: 0.9,
        stockout_probability_delta_pct: -26.0,
      },
      power: {
        unmet_demand_reduction_pct: 72.86,
        shortage_days_saved: 2.6,
        stockout_probability_delta_pct: -53.0,
      },
    },
    disruption_windows: {
      water: { start_day: 4, end_day: 7, recovery_end_day: 10 },
      food: { start_day: 4, end_day: 6, recovery_end_day: 8 },
      power: { start_day: 4, end_day: 8, recovery_end_day: 11 },
    },
    assumptions: ["Synthetic community-level aggregates."],
    disclaimer: "Educational Simulation Only — Synthetic Data. Not a real-world forecast.",
  };
}

describe("Community Digital Twin App", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("loads presets, runs initial simulation, and switches resource tabs", async () => {
    const user = userEvent.setup();
    vi.spyOn(client, "fetchPresets").mockResolvedValue(MOCK_PRESETS);
    vi.spyOn(client, "fetchSavedScenarios").mockResolvedValue([]);
    vi.spyOn(client, "runSimulationApi").mockResolvedValue(makeResponse());

    render(<App />);

    expect(await screen.findByRole("note", { name: /disclaimer/i })).toHaveTextContent(/not a real-world forecast/i);
    expect(await screen.findByText(/-75\.0%/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /potable water shortage gap/i })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /backup power/i }));
    expect(screen.getByRole("img", { name: /backup power shortage gap/i })).toBeInTheDocument();
    expect(screen.getByText(/94\.0%/)).toBeInTheDocument();
  });

  it("saves and deletes a synthetic scenario through the API", async () => {
    const user = userEvent.setup();
    const saved: SavedScenario = {
      id: "scen-1",
      name: "Campus Drill",
      description: "Extra water reserves",
      config: MOCK_PRESETS[0].config,
      created_at: "2026-12-22T00:00:00Z",
    };

    vi.spyOn(client, "fetchPresets").mockResolvedValue(MOCK_PRESETS);
    vi.spyOn(client, "fetchSavedScenarios").mockResolvedValue([]);
    vi.spyOn(client, "runSimulationApi").mockResolvedValue(makeResponse());
    const saveSpy = vi.spyOn(client, "saveScenarioApi").mockResolvedValue(saved);
    const deleteSpy = vi.spyOn(client, "deleteScenarioApi").mockResolvedValue(undefined);

    render(<App />);
    await screen.findByText(/-75\.0%/);

    await user.type(screen.getByLabelText(/scenario name/i), "Campus Drill");
    await user.click(screen.getByRole("button", { name: /save scenario/i }));

    await waitFor(() => expect(saveSpy).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Campus Drill")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /delete campus drill/i }));
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith("scen-1"));
    expect(screen.queryByText("Campus Drill")).not.toBeInTheDocument();
  });

  it("displays an accessible alert when simulation API fails", async () => {
    vi.spyOn(client, "fetchPresets").mockResolvedValue(MOCK_PRESETS);
    vi.spyOn(client, "fetchSavedScenarios").mockResolvedValue([]);
    vi.spyOn(client, "runSimulationApi").mockRejectedValue(new Error("Backend unreachable"));

    render(<App />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/backend unreachable/i);
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("shows Retry on initial bootstrap outage and recovers cleanly", async () => {
    const user = userEvent.setup();
    const presetsSpy = vi
      .spyOn(client, "fetchPresets")
      .mockRejectedValueOnce(new Error("API offline"))
      .mockResolvedValueOnce(MOCK_PRESETS);
    vi.spyOn(client, "fetchSavedScenarios").mockResolvedValue([]);
    vi.spyOn(client, "runSimulationApi").mockResolvedValue(makeResponse());

    render(<App />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/api offline/i);

    const retryBtn = screen.getByRole("button", { name: /retry/i });
    await user.click(retryBtn);

    expect(presetsSpy).toHaveBeenCalledTimes(2);
    expect(await screen.findByText(/-75\.0%/)).toBeInTheDocument();
  });

  it("surfaces an alert when deleting a saved scenario fails", async () => {
    const user = userEvent.setup();
    const saved: SavedScenario = {
      id: "scen-err",
      name: "Harbor Drill",
      description: "Test delete failure",
      config: MOCK_PRESETS[0].config,
      created_at: "2026-12-22T00:00:00Z",
    };

    vi.spyOn(client, "fetchPresets").mockResolvedValue(MOCK_PRESETS);
    vi.spyOn(client, "fetchSavedScenarios").mockResolvedValue([saved]);
    vi.spyOn(client, "runSimulationApi").mockResolvedValue(makeResponse());
    vi.spyOn(client, "deleteScenarioApi").mockRejectedValue(new Error("Delete failed"));

    render(<App />);
    await screen.findByText("Harbor Drill");
    await user.click(screen.getByRole("button", { name: /delete harbor drill/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/delete failed/i);
    expect(screen.getByText("Harbor Drill")).toBeInTheDocument();
  });

  it("lets user clear and type 300 in Monte Carlo Trials without clamping mid-typing", async () => {
    const user = userEvent.setup();
    vi.spyOn(client, "fetchPresets").mockResolvedValue(MOCK_PRESETS);
    vi.spyOn(client, "fetchSavedScenarios").mockResolvedValue([]);
    const simSpy = vi.spyOn(client, "runSimulationApi").mockResolvedValue(makeResponse());

    render(<App />);
    await screen.findByText(/-75\.0%/);

    const trialsInput = screen.getByRole("spinbutton", { name: /^monte carlo trials$/i });
    await user.clear(trialsInput);
    await user.type(trialsInput, "300");
    await user.tab();

    expect(trialsInput).toHaveValue(300);
    expect(screen.getByText(/parameters modified/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /run simulation/i }));
    await waitFor(() =>
      expect(simSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ trials: 300 }),
        expect.any(AbortSignal),
      ),
    );
  });

  it("retries fetching saved scenarios when initial saved-scenario load fails", async () => {
    const user = userEvent.setup();
    const saved: SavedScenario = {
      id: "scen-retry",
      name: "Recovered Drill",
      description: "Loaded after retry",
      config: MOCK_PRESETS[0].config,
      created_at: "2026-12-22T00:00:00Z",
    };

    vi.spyOn(client, "fetchPresets").mockResolvedValue(MOCK_PRESETS);
    const savedSpy = vi
      .spyOn(client, "fetchSavedScenarios")
      .mockRejectedValueOnce(new Error("SQLite busy"))
      .mockResolvedValueOnce([saved]);
    vi.spyOn(client, "runSimulationApi").mockResolvedValue(makeResponse());

    render(<App />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/saved scenarios unavailable/i);

    await user.click(screen.getByRole("button", { name: /retry/i }));
    await waitFor(() => expect(savedSpy).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Recovered Drill")).toBeInTheDocument();
  });
});
