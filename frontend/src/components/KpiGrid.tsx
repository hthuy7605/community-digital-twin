import { ArrowDownRight, ArrowRight, CheckCircle2 } from "lucide-react";
import type { ResourceComparison, ResourceSeries } from "../types/simulation";

interface KpiGridProps {
  baseline: ResourceSeries;
  intervention: ResourceSeries;
  comparison: ResourceComparison;
}

function formatQty(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 10_000) return `${(value / 1_000).toFixed(1)}k`;
  return value.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

export function KpiGrid({ baseline, intervention, comparison }: KpiGridProps) {
  const unit = baseline.unit;
  const reductionLabel =
    baseline.kpis.total_unmet_demand_p50 === 0
      ? "No baseline gap"
      : `-${comparison.unmet_demand_reduction_pct.toFixed(1)}%`;

  const cards = [
    {
      title: "Total Unmet Demand (P50)",
      baselineText: `${formatQty(baseline.kpis.total_unmet_demand_p50)} ${unit}`,
      interventionText: `${formatQty(intervention.kpis.total_unmet_demand_p50)} ${unit}`,
      badge: reductionLabel,
      positive: comparison.unmet_demand_reduction_pct > 0,
      sub: `P90 worst-case: ${formatQty(baseline.kpis.total_unmet_demand_p90)} → ${formatQty(intervention.kpis.total_unmet_demand_p90)} ${unit}`,
    },
    {
      title: "Peak Daily Gap (P90)",
      baselineText: `${formatQty(baseline.kpis.peak_daily_gap_p90)} ${unit}`,
      interventionText: `${formatQty(intervention.kpis.peak_daily_gap_p90)} ${unit}`,
      badge:
        baseline.kpis.peak_daily_gap_p90 > intervention.kpis.peak_daily_gap_p90
          ? "Peak reduced"
          : "Unchanged",
      positive: baseline.kpis.peak_daily_gap_p90 > intervention.kpis.peak_daily_gap_p90,
      sub: `Median peak (P50): ${formatQty(baseline.kpis.peak_daily_gap_p50)} → ${formatQty(intervention.kpis.peak_daily_gap_p50)}`,
    },
    {
      title: "Expected Shortage Days",
      baselineText: `${baseline.kpis.expected_shortage_days.toFixed(1)} d`,
      interventionText: `${intervention.kpis.expected_shortage_days.toFixed(1)} d`,
      badge:
        comparison.shortage_days_saved > 0
          ? `-${comparison.shortage_days_saved.toFixed(1)} days`
          : "0.0 days",
      positive: comparison.shortage_days_saved > 0,
      sub: "Mean days with unmet demand > 0 across trials",
    },
    {
      title: "Stockout Probability",
      baselineText: `${baseline.kpis.stockout_probability_pct.toFixed(1)}%`,
      interventionText: `${intervention.kpis.stockout_probability_pct.toFixed(1)}%`,
      badge:
        comparison.stockout_probability_delta_pct < 0
          ? `${comparison.stockout_probability_delta_pct.toFixed(1)} pp`
          : `${comparison.stockout_probability_delta_pct.toFixed(1)} pp`,
      positive: comparison.stockout_probability_delta_pct < 0,
      sub: "Share of Monte Carlo runs experiencing any shortage",
    },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <article
          key={card.title}
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
        >
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-xs font-medium text-slate-500">{card.title}</h3>
            <span
              className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                card.positive
                  ? "bg-teal-50 text-teal-800 ring-1 ring-teal-200"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {card.positive ? (
                <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              )}
              {card.badge}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-baseline gap-1.5 tabular-nums">
            <span className="text-xs font-medium text-rose-700 line-through decoration-rose-300">
              {card.baselineText}
            </span>
            <ArrowRight className="h-3 w-3 text-slate-400" aria-hidden="true" />
            <span className="text-lg font-bold text-slate-900">{card.interventionText}</span>
          </div>

          <p className="mt-2 text-[11px] leading-snug text-slate-500 tabular-nums">{card.sub}</p>
        </article>
      ))}
    </div>
  );
}
