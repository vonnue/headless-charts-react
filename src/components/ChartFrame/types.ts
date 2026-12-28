import type { CSSProperties, ReactNode } from 'react';
import type { ScaleBand, ScaleLinear, ScaleTime } from 'd3-scale';
import type { Selection } from 'd3-selection';
import type { AxisConfig, ChartProps, TooltipConfig } from '@/types';
import type { TimeBarLayout } from '@/utils/timeScale';

/* eslint-disable @typescript-eslint/no-explicit-any -- frame rows are caller data, as in ChartProps<TData = any> */

/** Scale kinds a frame axis can have. Kept open: `log` or `point` can be added later. */
export type ChartScaleType = 'band' | 'linear' | 'time';
type KeyOf<T> = Extract<keyof T, string> | string;

/** Tick and title settings that belong to a scale (an `<Axis>` prop wins over them). */
export interface ScaleAxis {
  label?: string;
  ticks?: number;
}

/** Categories in order of first appearance. `start`/`end` are not read. */
export interface BandScaleConfig<T = any> {
  type: 'band';
  /** Category key read from each layer's rows */
  key: KeyOf<T>;
  /** Space between bands, 0–1 (d3 `scaleBand().padding`). Default 0.2. */
  bandPadding?: number;
  axis?: ScaleAxis;
}

/** Dates read from `key` with `time` (format, ISO, UTC), as on `AxisConfig.time`. */
export interface TimeScaleConfig<T = any> {
  type: 'time';
  key: KeyOf<T>;
  time?: AxisConfig['time'];
  /** Pinned start / end, epoch ms */
  start?: number;
  end?: number;
  reverse?: boolean;
  /** Share of a date slot left empty beside bar-like marks, 0–1. Default 0.2. */
  bandPadding?: number;
  axis?: ScaleAxis;
}

/**
 * Numbers. With `key` (or `convert`) the extent comes from the rows (a
 * positional axis such as LineChart's x); without one it is the union of the
 * layers' value extents (a value axis).
 */
export interface LinearScaleConfig<T = any> {
  type: 'linear';
  key?: KeyOf<T>;
  /** A row's number for the domain extent; positions still read `key` when it is set (as LineChart's `x.convert`). */
  convert?: (d: T) => number;
  start?: number;
  end?: number;
  reverse?: boolean;
  axis?: ScaleAxis;
}

/** One config type for `x`, `y.left` and `y.right`. `type` is the only switch. */
export type ChartScale<T = any> = BandScaleConfig<T> | TimeScaleConfig<T> | LinearScaleConfig<T>;

export type YSide = 'left' | 'right';
export type FrameOrientation = 'vertical' | 'horizontal';
type Sides = Partial<Record<'top' | 'right' | 'bottom' | 'left', number>>;
export type Box = Required<Sides>;

export interface ChartFrameProps<T = any> {
  /** DOM id of the `<svg>`; unique in the document. */
  id: string;
  /** Rows for every layer that does not pass its own `data`. */
  data?: T[];
  className?: string;
  style?: CSSProperties;
  /** Space outside the plot, merged per side over `{ 40, 40, 40, 40 }`. */
  margin?: Sides;
  /** Space inside the plot, merged per side over 0. */
  padding?: Sides;
  drawing?: ChartProps['drawing'];
  /** Zoom a linear or time x (ignored, with a warning, on a band x). */
  zooming?: ChartProps['zooming'];
  /**
   * The shared tooltip, on by default: the closest shared x, with each
   * layer's rows. `tooltip.html` receives a {@link ChartFrameTooltipDatum}.
   * `false` turns it off.
   */
  tooltip?: TooltipConfig | false;
  x: ChartScale<T>;
  /** Default `{ left: { type: 'linear' } }`. A layer on `yAxis="right"` creates `right` if omitted. */
  y?: { left?: ChartScale<T>; right?: ChartScale<T> };
  /** Marks, `<Axis>` and `<ReferenceLine>` children, painted in JSX order. */
  children?: ReactNode;
  'data-testid'?: string;
  'aria-label'?: string;
  role?: string;
}

/** One row of the shared composition tooltip. */
export interface ChartFrameTooltipRow {
  /** Index of the layer in JSX order */
  layer: number;
  key: string;
  label: string;
  value: unknown;
  /** Share of the row total, for 100% and percent-diverging bar layers */
  share?: number;
  datum: unknown;
}

/** What `tooltip.html` receives inside a composition. */
export interface ChartFrameTooltipDatum {
  x: string | number | Date;
  rows: ChartFrameTooltipRow[];
}

/** Defaults a layer gives the axis of its value scale. `<Axis>` props and `scale.axis` win. */
export interface AxisDefaults {
  label?: string;
  ticks?: number;
  /** Largest tick value, for `<Axis wholeNumbers>` */
  tickMax?: number;
  /** Format ticks as `.0%` */
  percent?: boolean;
  /** Format the absolute tick value (diverging share axes) */
  absTicks?: boolean;
  /** Centre the axis title over the plot (#99) */
  centerTitle?: boolean;
}

/** What a layer reports before scales are built. */
export interface LayerMeasure {
  /** Rows placed on the layer's category scale (x when vertical) */
  rows?: readonly unknown[];
  /** Band categories, when they are not `String(row[scale.key])` */
  categories?: string[];
  /** Extent on the layer's value scale (y when vertical) */
  value?: { lo?: number; hi?: number; zeroBaseline?: boolean; share?: boolean };
  /** Bars and other marks with a width: a time scale pads by half a slot */
  barLike?: boolean;
  /** Defaults for the value scale's axis */
  valueAxis?: (scale: FrameScale) => AxisDefaults;
}

export interface MeasureContext {
  id: string;
  data: unknown[];
  x: ChartScale;
  y: ChartScale;
  orientation: FrameOrientation;
}

type AnyScale = ScaleBand<string> | ScaleLinear<number, number> | ScaleTime<number, number>;

/** A built scale, as layers see it. */
export interface FrameScale {
  type: ChartScaleType;
  config: ChartScale;
  scale: AnyScale;
  /** The row's raw value on this scale (category, number or Date) */
  value: (d: unknown) => unknown;
  /** Pixel of the row's centre on this scale */
  position: (d: unknown) => number;
  /** Band start of the row (band: `scale(c)`; time bars: centre − width/2) */
  bandStart: (d: unknown) => number;
  /** Bar thickness: the bandwidth, or the time-bar width */
  bandwidth: number;
  /** Space per category or date slot */
  slot: number;
  timeBar?: TimeBarLayout;
  /** No finite values and no pinned end: the domain is a [0, 1] placeholder */
  placeholder: boolean;
  defaults?: (scale: FrameScale) => AxisDefaults;
}

export interface FrameScales {
  x: FrameScale;
  left?: FrameScale;
  right?: FrameScale;
}

/** The pointer state a layer gets for its own hover effects (guide lines). */
export interface HoverState {
  x: unknown;
  px: number;
  datums: unknown[];
}

export interface FrameTooltip {
  show: (event: unknown, datum: unknown, html?: (d: any) => string) => void;
  move: (event: unknown) => void;
  hide: () => void;
}

export interface DrawContext {
  id: string;
  clipId: string;
  svg: Selection<SVGSVGElement, unknown, null, undefined>;
  /** The layer's own `<g>`, emptied before each paint */
  g: Selection<SVGGElement, unknown, null, undefined>;
  width: number;
  height: number;
  margin: Box;
  padding: Box;
  plot: { left: number; right: number; top: number; bottom: number };
  scales: FrameScales;
  /** The layer's y scale (`yAxis`), when it measured */
  y?: FrameScale;
  orientation: FrameOrientation;
  data: unknown[];
  measure?: LayerMeasure;
  drawing: { duration: number; delay: number };
  /** `marks`: layers bind their own mark handlers; otherwise the frame owns the pointer */
  pointer: 'marks' | 'nearest' | 'shared';
  tooltip: FrameTooltip;
}

/** What a paint returns, for zoom and hover. */
export interface LayerPaint {
  /** Re-position after the x range changed (zoom). Without it the layer is redrawn. */
  zoom?: () => void;
  hover?: (state: HoverState | null) => void;
  /** Rows for the shared tooltip from this layer's datums at the hovered x */
  tooltipRows?: (datums: unknown[]) => Omit<ChartFrameTooltipRow, 'layer'>[];
}

/** The contract a child registers with `useChartFrame().useLayer`. */
export interface ChartFrameLayer {
  /** Component name, for warnings */
  name: string;
  yAxis?: YSide;
  /** The layer's rows; falls back to the frame's `data` */
  data?: unknown[];
  /** `[x type, y type]` pairs the layer can draw on. Omit for decorations (Axis). */
  supportedScales?: ReadonlyArray<readonly [ChartScaleType, ChartScaleType]>;
  measure?: (ctx: MeasureContext) => LayerMeasure;
  draw: (ctx: DrawContext) => LayerPaint | void;
}

/** @internal How the frame treats the pointer. */
export type PointerMode = 'marks' | 'nearest' | 'shared';
