import type { PlotlyLayout, PlotlyShape, PlotlyTrace } from "plotly.js-cartesian-dist-min";
import { useMemo } from "react";
import type { DisruptionWindow, ResourceSeries } from "../types/simulation";
import { PlotlyChart } from "./PlotlyChart";

interface InventoryChartProps {
  baseline: ResourceSeries;
  intervention: ResourceSeries;
  window: DisruptionWindow;
}

export function InventoryChart({
  baseline,
  intervention,
  window,
}: InventoryChartProps) {
  const { data, layout } = useMemo(() => {
    const days = baseline.stock.map((pt) => pt.day);
    const revDays = [...days].reverse();

    const traces: PlotlyTrace[] = [
      {
        x: [...days, ...revDays],
        y: [
          ...baseline.stock.map((pt) => pt.p90),
          ...[...baseline.stock].reverse().map((pt) => pt.p10),
        ],
        type: "scatter",
        mode: "lines",
        fill: "tozeroy",
        fillcolor: "rgba(234, 88, 12, 0.12)",
        line: { color: "transparent", width: 0 },
        name: "Baseline Reserve P10–P90",
        legendgroup: "base-stock",
        hoverinfo: "skip",
      },
      {
        x: days,
        y: baseline.stock.map((pt) => pt.p50),
        type: "scatter",
        mode: "lines",
        name: "Baseline Reserve (P50)",
        legendgroup: "base-stock",
        line: { color: "#EA580C", width: 2.2, dash: "dash" },
        hovertemplate: `Baseline Stock P50: %{y:,.0f} ${baseline.unit}<extra></extra>`,
      },
      {
        x: [...days, ...revDays],
        y: [
          ...intervention.stock.map((pt) => pt.p90),
          ...[...intervention.stock].reverse().map((pt) => pt.p10),
        ],
        type: "scatter",
        mode: "lines",
        fill: "tozeroy",
        fillcolor: "rgba(13, 148, 136, 0.16)",
        line: { color: "transparent", width: 0 },
        name: "Intervention Reserve P10–P90",
        legendgroup: "int-stock",
        hoverinfo: "skip",
      },
      {
        x: days,
        y: intervention.stock.map((pt) => pt.p50),
        type: "scatter",
        mode: "lines",
        name: "Intervention Reserve (P50)",
        legendgroup: "int-stock",
        line: { color: "#0F766E", width: 2.5 },
        hovertemplate: `Intervention Stock P50: %{y:,.0f} ${baseline.unit}<extra></extra>`,
      },
    ];

    const shapes: PlotlyShape[] = [];
    if (window.start_day > 0 && window.end_day >= window.start_day) {
      shapes.push({
        type: "rect",
        xref: "x",
        yref: "paper",
        x0: window.start_day - 0.5,
        x1: window.end_day + 0.5,
        y0: 0,
        y1: 1,
        fillcolor: "rgba(245, 158, 11, 0.10)",
        line: { color: "rgba(217, 119, 6, 0.30)", width: 1, dash: "dot" },
        layer: "below",
      });
    }

    const chartLayout: PlotlyLayout = {
      autosize: true,
      height: 300,
      margin: { l: 64, r: 20, t: 20, b: 48 },
      paper_bgcolor: "#FFFFFF",
      plot_bgcolor: "#FFFFFF",
      font: { family: "Inter, Segoe UI, system-ui, sans-serif", size: 12, color: "#334155" },
      hovermode: "x unified",
      legend: { orientation: "h", y: -0.24, x: 0, font: { size: 11 } },
      xaxis: {
        title: { text: "Simulation Day", font: { size: 12 } },
        gridcolor: "#F1F5F9",
        zeroline: false,
      },
      yaxis: {
        title: { text: `Reserve Inventory (${baseline.unit})`, font: { size: 12 } },
        gridcolor: "#F1F5F9",
        rangemode: "nonnegative",
      },
      shapes,
    };

    return { data: traces, layout: chartLayout };
  }, [baseline, intervention, window]);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="mb-2">
        <h3 className="text-sm font-semibold text-slate-900">
          {baseline.label} — Reserve Inventory Drawdown &amp; Recovery
        </h3>
        <p className="text-xs text-slate-500">
          End-of-day community storage trajectory (P10–P90 spread and P50 median). Zero indicates stock depletion.
        </p>
      </div>
      <PlotlyChart
        data={data}
        layout={layout}
        config={{
          toImageButtonOptions: {
            format: "png",
            filename: `${baseline.key}-reserve-inventory`,
            scale: 2,
          },
        }}
        className="h-72 w-full"
        ariaLabel={`${baseline.label} reserve inventory trajectory chart`}
      />
    </section>
  );
}
