import type { PlotlyLayout, PlotlyShape, PlotlyTrace } from "plotly.js-cartesian-dist-min";
import { useMemo } from "react";
import type { DisruptionWindow, ResourceSeries } from "../types/simulation";
import { PlotlyChart } from "./PlotlyChart";

interface GapUncertaintyChartProps {
  baseline: ResourceSeries;
  intervention: ResourceSeries;
  window: DisruptionWindow;
}

export function GapUncertaintyChart({
  baseline,
  intervention,
  window,
}: GapUncertaintyChartProps) {
  const { data, layout } = useMemo(() => {
    const days = baseline.gap.map((pt) => pt.day);
    const revDays = [...days].reverse();

    const traces: PlotlyTrace[] = [
      {
        x: [...days, ...revDays],
        y: [
          ...baseline.gap.map((pt) => pt.p90),
          ...[...baseline.gap].reverse().map((pt) => pt.p10),
        ],
        type: "scatter",
        mode: "lines",
        fill: "tozeroy",
        fillcolor: "rgba(220, 38, 38, 0.14)",
        line: { color: "transparent", width: 0 },
        name: "Baseline P10–P90",
        legendgroup: "baseline",
        hoverinfo: "skip",
      },
      {
        x: days,
        y: baseline.gap.map((pt) => pt.p50),
        type: "scatter",
        mode: "lines+markers",
        name: "Baseline Median (P50)",
        legendgroup: "baseline",
        line: { color: "#DC2626", width: 2.5 },
        marker: { color: "#DC2626", size: 4 },
        hovertemplate: `Baseline P50: %{y:,.1f} ${baseline.unit}<extra></extra>`,
      },
      {
        x: [...days, ...revDays],
        y: [
          ...intervention.gap.map((pt) => pt.p90),
          ...[...intervention.gap].reverse().map((pt) => pt.p10),
        ],
        type: "scatter",
        mode: "lines",
        fill: "tozeroy",
        fillcolor: "rgba(13, 148, 136, 0.18)",
        line: { color: "transparent", width: 0 },
        name: "Intervention P10–P90",
        legendgroup: "intervention",
        hoverinfo: "skip",
      },
      {
        x: days,
        y: intervention.gap.map((pt) => pt.p50),
        type: "scatter",
        mode: "lines+markers",
        name: "Intervention Median (P50)",
        legendgroup: "intervention",
        line: { color: "#0D9488", width: 2.5 },
        marker: { color: "#0D9488", size: 4 },
        hovertemplate: `Intervention P50: %{y:,.1f} ${baseline.unit}<extra></extra>`,
      },
    ];

    const shapes: PlotlyShape[] = [];
    const annotations = [];
    if (window.start_day > 0 && window.end_day >= window.start_day) {
      shapes.push({
        type: "rect",
        xref: "x",
        yref: "paper",
        x0: window.start_day - 0.5,
        x1: window.end_day + 0.5,
        y0: 0,
        y1: 1,
        fillcolor: "rgba(245, 158, 11, 0.12)",
        line: { color: "rgba(217, 119, 6, 0.35)", width: 1, dash: "dot" },
        layer: "below",
      });
      annotations.push({
        x: (window.start_day + window.end_day) / 2,
        y: 1.02,
        xref: "x" as const,
        yref: "paper" as const,
        text: `Outage (Days ${window.start_day}–${window.end_day})`,
        showarrow: false,
        font: { size: 11, color: "#B45309" },
        yanchor: "bottom" as const,
      });
    }

    const chartLayout: PlotlyLayout = {
      autosize: true,
      height: 320,
      margin: { l: 64, r: 20, t: 36, b: 48 },
      paper_bgcolor: "#FFFFFF",
      plot_bgcolor: "#FFFFFF",
      font: { family: "Inter, Segoe UI, system-ui, sans-serif", size: 12, color: "#334155" },
      hovermode: "x unified",
      legend: { orientation: "h", y: -0.22, x: 0, font: { size: 11 } },
      xaxis: {
        title: { text: "Simulation Day", font: { size: 12 } },
        gridcolor: "#F1F5F9",
        zeroline: false,
      },
      yaxis: {
        title: { text: `Unmet Demand (${baseline.unit}/day)`, font: { size: 12 } },
        gridcolor: "#F1F5F9",
        rangemode: "nonnegative",
      },
      shapes,
      annotations,
    };

    return { data: traces, layout: chartLayout };
  }, [baseline, intervention, window]);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            {baseline.label} — Daily Shortage Gap &amp; Uncertainty Band
          </h3>
          <p className="text-xs text-slate-500">
            Shaded envelopes show P10–P90 Monte Carlo spread; solid lines show median (P50) daily unmet demand.
          </p>
        </div>
      </div>
      <PlotlyChart
        data={data}
        layout={layout}
        config={{
          toImageButtonOptions: {
            format: "png",
            filename: `${baseline.key}-shortage-gap`,
            scale: 2,
          },
        }}
        className="h-80 w-full"
        ariaLabel={`${baseline.label} shortage gap and uncertainty chart`}
      />
    </section>
  );
}
