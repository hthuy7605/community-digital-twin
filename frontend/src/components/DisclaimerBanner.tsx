import { AlertTriangle } from "lucide-react";

interface DisclaimerBannerProps {
  text?: string;
}

const DEFAULT_DISCLAIMER =
  "Educational Simulation Only — Synthetic Data. These outputs explore stylized 'what-if' sensitivity under explicit assumptions and are NOT real-world forecasts or predictions.";

export function DisclaimerBanner({ text }: DisclaimerBannerProps) {
  return (
    <div
      role="note"
      aria-label="Educational simulation disclaimer"
      className="border-b border-amber-200 bg-amber-50/90 px-4 py-2.5 text-amber-950"
    >
      <div className="mx-auto flex max-w-7xl items-start gap-2.5 text-xs sm:items-center sm:text-sm">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 sm:mt-0" aria-hidden="true" />
        <p className="leading-snug">
          <span className="font-semibold">Educational Model Notice: </span>
          {text || DEFAULT_DISCLAIMER}
        </p>
      </div>
    </div>
  );
}
