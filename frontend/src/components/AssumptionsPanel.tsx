import { BookOpen, ShieldAlert } from "lucide-react";

interface AssumptionsPanelProps {
  assumptions: string[];
}

const KEY_LIMITATIONS = [
  "Not a prediction or operational dispatch tool — all demand, supply, and storage curves are synthetic.",
  "Single-zone aggregate model: does not capture neighborhood inequalities, road routing, or household-level hoarding.",
  "Independent resources in v1: power outages do not automatically cascade into water pumping capacity unless configured manually.",
  "Intervention costs, staffing constraints, and volunteer fatigue are not modeled.",
];

export function AssumptionsPanel({ assumptions }: AssumptionsPanelProps) {
  return (
    <section
      aria-labelledby="assumptions-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <BookOpen className="h-4 w-4 text-slate-600" aria-hidden="true" />
        <h2 id="assumptions-heading" className="text-sm font-semibold text-slate-900">
          Model Assumptions, Equations &amp; Key Limitations
        </h2>
      </div>

      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Explicit Modeling Assumptions
          </h3>
          <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-700">
            {assumptions.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <h3 className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
              Daily Conservation Equations
            </h3>
            <div className="mt-2 space-y-1 font-mono text-[11px] text-slate-700">
              <p>Available(t) = Stock(t-1) + Supply(t) + EmergencyAid(t)</p>
              <p>Gap(t) = max(0, Demand(t) - Available(t))</p>
              <p>Stock(t) = min(MaxCapacity, max(0, Available(t) - Demand(t)))</p>
            </div>
          </div>

          <div>
            <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-amber-800 uppercase">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              Key Limitations (Educational Use Only)
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-600">
              {KEY_LIMITATIONS.map((lim) => (
                <li key={lim} className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                  <span>{lim}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
