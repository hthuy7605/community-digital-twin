import { Info } from "lucide-react";
import { type ReactNode, useEffect, useId, useState } from "react";
import type { ParameterGuide } from "../data/parameterGuides";

interface ParamTooltipProps {
  label: string;
  guide: ParameterGuide;
  children?: ReactNode;
}

export function ParamTooltip({ label, guide, children }: ParamTooltipProps) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <span
      className="relative inline-flex items-center gap-1"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      {children}
      <button
        type="button"
        aria-label={`About ${label}`}
        aria-describedby={open ? tooltipId : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-teal-700 focus:text-teal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {open && (
        <div
          id={tooltipId}
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-0 z-40 mb-2 w-72 rounded-xl border border-slate-200 bg-slate-900 p-3 text-left text-[11px] leading-relaxed text-slate-100 shadow-lg lg:bottom-auto lg:left-full lg:top-1/2 lg:mb-0 lg:ml-2.5 lg:-translate-y-1/2"
        >
          <p className="font-semibold text-white">{label}</p>
          <p className="mt-1 text-slate-300">{guide.summary}</p>
          <dl className="mt-2 space-y-1.5 border-t border-slate-700/80 pt-2">
            <div>
              <dt className="inline font-semibold text-teal-300">Higher ↑: </dt>
              <dd className="inline text-slate-200">{guide.increase}</dd>
            </div>
            <div>
              <dt className="inline font-semibold text-amber-300">Lower ↓: </dt>
              <dd className="inline text-slate-200">{guide.decrease}</dd>
            </div>
            <div>
              <dt className="inline font-semibold text-sky-300">Interaction: </dt>
              <dd className="inline text-slate-200">{guide.interaction}</dd>
            </div>
          </dl>
        </div>
      )}
    </span>
  );
}
