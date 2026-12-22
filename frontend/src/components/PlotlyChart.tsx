import Plotly, {
  type PlotlyConfig,
  type PlotlyLayout,
  type PlotlyTrace,
} from "plotly.js-cartesian-dist-min";
import { useEffect, useRef } from "react";

interface PlotlyChartProps {
  data: PlotlyTrace[];
  layout: PlotlyLayout;
  config?: PlotlyConfig;
  className?: string;
  ariaLabel: string;
}

const DEFAULT_CONFIG: PlotlyConfig = {
  responsive: true,
  displaylogo: false,
  modeBarButtonsToRemove: ["lasso2d", "select2d", "autoScale2d"],
};

export function PlotlyChart({
  data,
  layout,
  config,
  className = "h-80 w-full",
  ariaLabel,
}: PlotlyChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;

    let disposed = false;
    const mergedConfig: PlotlyConfig = { ...DEFAULT_CONFIG, ...config };

    void Plotly.react(node, data, layout, mergedConfig).catch(() => {
      // Ignore transient plot errors during unmount.
    });

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            if (!disposed && node.isConnected) {
              Plotly.Plots.resize(node);
            }
          })
        : null;
    observer?.observe(node);

    return () => {
      disposed = true;
      observer?.disconnect();
    };
  }, [data, layout, config]);

  useEffect(() => {
    const node = containerRef.current;
    return () => {
      if (node) {
        Plotly.purge(node);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      className={className}
    />
  );
}
