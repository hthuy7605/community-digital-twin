declare module "plotly.js-cartesian-dist-min" {
  export interface PlotlyTrace {
    x?: (number | string)[];
    y?: number[];
    type?: "scatter" | "bar";
    mode?: string;
    name?: string;
    fill?: "none" | "tozeroy" | "tonexty";
    fillcolor?: string;
    line?: {
      color?: string;
      width?: number;
      dash?: "solid" | "dash" | "dot";
      shape?: "linear" | "spline" | "hv";
    };
    marker?: {
      color?: string;
      size?: number;
    };
    hovertemplate?: string;
    hoverinfo?: string;
    showlegend?: boolean;
    legendgroup?: string;
  }

  export interface PlotlyShape {
    type: "rect" | "line";
    xref: "x" | "paper";
    yref: "y" | "paper";
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    fillcolor?: string;
    line?: {
      color?: string;
      width?: number;
      dash?: string;
    };
    layer?: "below" | "above";
  }

  export interface PlotlyAnnotation {
    x: number;
    y: number;
    xref?: "x" | "paper";
    yref?: "y" | "paper";
    text: string;
    showarrow?: boolean;
    font?: {
      size?: number;
      color?: string;
    };
    xanchor?: "left" | "center" | "right";
    yanchor?: "top" | "middle" | "bottom";
  }

  export interface PlotlyLayout {
    title?: { text: string; font?: { size?: number; color?: string }; x?: number };
    autosize?: boolean;
    height?: number;
    margin?: { l?: number; r?: number; t?: number; b?: number };
    paper_bgcolor?: string;
    plot_bgcolor?: string;
    font?: { family?: string; size?: number; color?: string };
    hovermode?: "x unified" | "closest" | false;
    legend?: {
      orientation?: "h" | "v";
      y?: number;
      x?: number;
      xanchor?: "left" | "center" | "right";
      yanchor?: "top" | "bottom";
      font?: { size?: number };
    };
    xaxis?: {
      title?: { text: string; font?: { size?: number } };
      gridcolor?: string;
      zeroline?: boolean;
      dtick?: number;
      range?: [number, number];
    };
    yaxis?: {
      title?: { text: string; font?: { size?: number } };
      gridcolor?: string;
      zeroline?: boolean;
      rangemode?: "tozero" | "nonnegative" | "normal";
    };
    shapes?: PlotlyShape[];
    annotations?: PlotlyAnnotation[];
  }

  export interface PlotlyConfig {
    responsive?: boolean;
    displaylogo?: boolean;
    modeBarButtonsToRemove?: string[];
    toImageButtonOptions?: {
      format?: "png" | "svg";
      filename?: string;
      scale?: number;
    };
  }

  const Plotly: {
    react(
      root: HTMLElement,
      data: PlotlyTrace[],
      layout?: PlotlyLayout,
      config?: PlotlyConfig,
    ): Promise<HTMLElement>;
    purge(root: HTMLElement): void;
    Plots: {
      resize(root: HTMLElement): void;
    };
  };

  export default Plotly;
}
