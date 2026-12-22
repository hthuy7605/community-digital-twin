import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { runSimulationApi } from "../api/client";
import { AssumptionsPanel } from "../components/AssumptionsPanel";
import { DisclaimerBanner } from "../components/DisclaimerBanner";
import { ParamTooltip } from "../components/ParamTooltip";
import { PARAMETER_GUIDES, type ParameterKey } from "../data/parameterGuides";
import type { SimulationConfig } from "../types/simulation";

const SAMPLE_CONFIG: SimulationConfig = {
  population: 5000,
  horizon_days: 30,
  trials: 100,
  seed: 42,
  uncertainty_pct: 15,
  disruptions: {
    water: { start_day: 4, duration_days: 4, severity_pct: 60, recovery_days: 2, demand_surge_pct: 0 },
    food: { start_day: 4, duration_days: 4, severity_pct: 40, recovery_days: 2, demand_surge_pct: 0 },
    power: { start_day: 4, duration_days: 4, severity_pct: 70, recovery_days: 2, demand_surge_pct: 0 },
  },
  intervention: {
    extra_reserve_days: 2,
    rationing_pct: 15,
    emergency_supply_pct: 25,
    aid_delay_days: 2,
  },
};

describe("Base educational components & API client", () => {
  it("renders explicit educational non-prediction disclaimer", () => {
    render(
      <DisclaimerBanner text="Educational Simulation Only — Synthetic Data. Not a real-world forecast or prediction." />,
    );
    const notice = screen.getByRole("note");
    expect(notice).toHaveTextContent(/educational simulation/i);
    expect(notice).toHaveTextContent(/not/i);
    expect(notice).toHaveTextContent(/forecast|prediction/i);
  });

  it("renders provided model assumptions and explicit limitations", () => {
    render(
      <AssumptionsPanel
        assumptions={[
          "All figures are synthetic community-level aggregates.",
          "Baseline and Intervention share Common Random Numbers.",
        ]}
      />,
    );
    expect(screen.getByText(/synthetic community-level aggregates/i)).toBeInTheDocument();
    expect(screen.getByText(/common random numbers/i)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: /key limitations/i }),
    ).toBeInTheDocument();
  });

  it("surfaces readable API errors and forwards AbortSignal", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({ detail: "Population out of range" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(runSimulationApi(SAMPLE_CONFIG, controller.signal)).rejects.toThrow(
      /population out of range|422/i,
    );
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/simulate"),
      expect.objectContaining({ signal: controller.signal }),
    );
    vi.unstubAllGlobals();
  });

  it("defines structured guidance for all 14 editable simulation parameters", () => {
    const expectedKeys: ParameterKey[] = [
      "population",
      "horizon_days",
      "uncertainty_pct",
      "trials",
      "seed",
      "severity_pct",
      "start_day",
      "duration_days",
      "recovery_days",
      "demand_surge_pct",
      "extra_reserve_days",
      "rationing_pct",
      "emergency_supply_pct",
      "aid_delay_days",
    ];
    expect(Object.keys(PARAMETER_GUIDES).sort()).toEqual([...expectedKeys].sort());
    for (const key of expectedKeys) {
      const guide = PARAMETER_GUIDES[key];
      expect(guide.summary.length).toBeGreaterThan(15);
      expect(guide.increase.length).toBeGreaterThan(15);
      expect(guide.decrease.length).toBeGreaterThan(15);
      expect(guide.interaction.length).toBeGreaterThan(15);
    }
  });

  it("reveals parameter tooltip on hover and dismisses on Escape", async () => {
    const user = userEvent.setup();
    render(<ParamTooltip label="Outage Duration" guide={PARAMETER_GUIDES.duration_days} />);

    const trigger = screen.getByRole("button", { name: /about outage duration/i });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    await user.hover(trigger);
    const tooltip = screen.getByRole("tooltip");
    expect(tooltip).toHaveTextContent(/higher/i);
    expect(tooltip).toHaveTextContent(/lower/i);
    expect(tooltip).toHaveTextContent(/interaction/i);
    expect(tooltip).toHaveTextContent(PARAMETER_GUIDES.duration_days.interaction);

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
