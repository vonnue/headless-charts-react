import { useEffect } from 'react';
import { extent, max, min } from 'd3-array';
import { format as d3format } from 'd3-format';
import type { ScaleLinear } from 'd3-scale';
import type { Selection } from 'd3-selection';
import 'd3-transition';
import { twMerge } from 'tailwind-merge';

import {
  Axis,
  ChartFrameBase,
  ReferenceLine,
  useChartFrame,
  type ChartScale,
  type ChartScaleType,
  type DrawContext,
  type FrameInternals,
  type FrameScale,
  type LayerMeasure,
  type LayerPaint,
  type MeasureContext,
  type YSide,
} from '@/components/ChartFrame';
import type {
  AxisConfig,
  ChartOrientation,
  ChartProps,
  TooltipConfig,
} from '@/types';
import { bin1D, chartClassName } from '@/utils';
import { clampToDomain, isFiniteNumber, presentRows, pinnedEnd, pinnedStart } from '@/utils/domain';
import { warnOnceInDev } from '@/utils/devEnvironment';
import {
  orientationMessages,
  resolveOrientation,
  type OrientationEvidence,
  warnOrientation,
  warnOrientationResolution,
} from '@/utils/orientation';
import {
  makeDateFormatter,
  makeDateParser,
  useTimeAxisWarnings,
  warnIfBarWidthCapped,
} from '@/utils/timeScale';
import { escapeHtml } from '@/utils/escapeHtml';
import { tooltipRows } from '@/utils/tooltipRows';

/** A value series: one bar (or segment) per row. */
export interface BarSeriesConfig<TData = any> extends AxisConfig<TData> {
  /** Corner radius in px. Default 0. */
  rx?: number;
}

/** The category axis. */
export interface BarCategoryConfig<TData = any> extends AxisConfig<TData> {
  /** Px removed from each bar's thickness (BarChart's `y.padding` today). Default 0. */
  padding?: number;
}

/** @deprecated Use {@link BarSeriesConfig}. */
export type BarAxisConfig<TData = any> = BarSeriesConfig<TData>;

/** A line across the plot at a value. Use `y` in vertical and `x` in horizontal. */
export interface BarReferenceLine {
  x?: number;
  y?: number;
  className?: string;
}

export type BarStacking =
  | { type: 'normal' }
  | { type: '100%' }
  | { type: 'diverging'; negative: string[]; neutral?: string; percent?: boolean };

export interface BarDataLabel<TData = any> {
  className?: string;
  /** Label text. Default: the value (the share for '100%' stacking). */
  text?: (row: TData, series: BarSeriesConfig<TData>) => string;
}

interface BarChartBaseProps<TData> extends ChartProps<TData> {
  data: TData[];
  /**
   * Omitted = grouped. `'normal'` stacks from 0 in series order (negatives
   * stack the other way), `'100%'` normalises each row to its total, and
   * `'diverging'` puts the `negative` series on the negative side of 0.
   */
  stacking?: BarStacking;
  /** Each series becomes a step of a running total. Wins over `stacking`. */
  waterfall?: boolean | { padding?: number };
  /** Horizontal only: bars grow to the right (default) or to the left. */
  direction?: 'left' | 'right';
  referenceLines?: BarReferenceLine[];
  dataLabel?: BarDataLabel<TData>;
  /** d3-format specifier for value-axis ticks. */
  tickFormat?: string;
  /** Integer value-axis ticks. */
  wholeNumbers?: boolean;
  /** @deprecated Use `padding.bar`. Read only when `padding.bar` is not set. */
  paddingBar?: number;
  tooltip?: TooltipConfig;
}

/** Vertical (default): categories on x, series on y. */
export interface BarChartVerticalProps<TData = any> extends BarChartBaseProps<TData> {
  orientation?: 'vertical';
  x: BarCategoryConfig<TData>;
  y: BarSeriesConfig<TData>[];
}

/** Horizontal: categories on y, series on x. */
export interface BarChartHorizontalProps<TData = any> extends BarChartBaseProps<TData> {
  orientation?: 'horizontal';
  y: BarCategoryConfig<TData>;
  x: BarSeriesConfig<TData>[];
}

export type BarChartProps<TData = any> =
  | BarChartVerticalProps<TData>
  | BarChartHorizontalProps<TData>;

/**
 * @deprecated Use {@link BarChartVerticalProps}. Will be removed in 0.4.0.
 */
export type ColumnChartProps<TData = any> = BarChartVerticalProps<TData>;
/** @deprecated Use {@link BarChartVerticalProps}. Will be removed in 0.4.0. */
export type ColumnChartGroupedProps<TData = any> = ColumnChartProps<TData>;

/** Wrapper props: `stacking` defaults to `{ type: 'normal' }`. */
export type BarChartStackedProps<TData = any> = BarChartHorizontalProps<TData>;
export type ColumnChartStackedProps<TData = any> = BarChartVerticalProps<TData>;

export type BarChartName =
  | 'BarChart'
  | 'ColumnChart'
  | 'BarChartStacked'
  | 'ColumnChartStacked';

/** Set by the public component or a wrapper; not part of the public props. */
export interface BarRendererProps {
  /** The component the caller rendered, for warnings */
  chartName: BarChartName;
  /** Orientation a wrapper pins */
  pinned?: ChartOrientation;
  /** A wrapper's default margin (BarChartStacked) */
  defaultMargin?: NonNullable<ChartProps['margin']>;
  /** A wrapper's default band padding (BarChartStacked: 0.3) */
  defaultBandPadding?: number;
}

type Layout = 'grouped' | 'normal' | '100%' | 'diverging' | 'waterfall';
/** One drawn segment: value-axis extent [lo, hi] in domain units. */
interface Segment {
  lo: number;
  hi: number;
  /** The row's raw value (NaN when missing) */
  value: number;
  /** Share of the row ('100%' and diverging `percent`) */
  share?: number;
}
const PERCENT = d3format('.0%');

type Row = Record<string, unknown>;

const VERTICAL_MARGIN = { top: 40, bottom: 40, left: 40, right: 40 };
const DEFAULT_REFERENCE_LINES: BarReferenceLine[] = [];
const EMPTY_DATA: never[] = [];
const NO_TIME_AXIS: AxisConfig = { key: '' };
const COUNT_KEY = 'count';

const num = (d: Row, key: string): number => {
  const v = d[key];
  // null/'' would coerce to 0; treat them as missing so the non-finite rule applies.
  return v == null || v === '' ? Number.NaN : Number(v);
};

const isSeriesArray = (value: unknown): value is BarSeriesConfig[] =>
  Array.isArray(value);

const barEvidence = (x: unknown, y: unknown): OrientationEvidence | null => {
  const xArr = isSeriesArray(x);
  const yArr = isSeriesArray(y);
  if (xArr && !yArr) return { orientation: 'horizontal', clause: 'the series array is on x' };
  if (yArr && !xArr) return { orientation: 'vertical', clause: 'the series array is on y' };
  return null;
};

const horizontalMargin = (
  series: BarSeriesConfig[] | undefined,
  direction: 'left' | 'right',
) => ({
  top: series?.some((column) => column.axis?.location === 'top') ? 60 : 40,
  bottom: series?.some((column) => column.axis?.location === 'bottom') ? 60 : 40,
  left: 60,
  right: direction === 'right' ? 20 : 40,
});

/**
 * Segments per series (outer) and row (inner) for a stacked or waterfall
 * layout. Missing values (NaN) give zero-length segments.
 */
const stackSegments = (
  layout: Exclude<Layout, 'grouped'>,
  rows: Row[],
  keys: string[],
  diverging: { negative: Set<string>; neutral?: string; percent: boolean },
): Segment[][] => {
  const out: Segment[][] = keys.map(() => []);
  rows.forEach((row) => {
    const values = keys.map((key) => num(row, key));
    if (layout === 'waterfall') {
      let cum = 0;
      values.forEach((v, i) => {
        const prev = cum;
        if (Number.isFinite(v)) cum += v;
        out[i].push({ lo: Math.min(prev, cum), hi: Math.max(prev, cum), value: v });
      });
    } else if (layout === 'normal') {
      let pos = 0;
      let neg = 0;
      values.forEach((v, i) => {
        if (!Number.isFinite(v)) {
          out[i].push({ lo: pos, hi: pos, value: v });
        } else if (v >= 0) {
          out[i].push({ lo: pos, hi: pos + v, value: v });
          pos += v;
        } else {
          out[i].push({ lo: neg + v, hi: neg, value: v });
          neg += v;
        }
      });
    } else if (layout === '100%') {
      const parts = values.map((v) => (Number.isFinite(v) ? Math.max(0, v) : 0));
      const total = parts.reduce((a, b) => a + b, 0);
      let cum = 0;
      parts.forEach((part, i) => {
        const share = total > 0 ? part / total : 0;
        out[i].push({ lo: cum, hi: cum + share, value: values[i], share });
        cum += share;
      });
    } else {
      const parts = values.map((v) => (Number.isFinite(v) ? Math.abs(v) : 0));
      const total = parts.reduce((a, b) => a + b, 0);
      const scale = diverging.percent ? (total > 0 ? 1 / total : 0) : 1;
      const neutralIndex = diverging.neutral ? keys.indexOf(diverging.neutral) : -1;
      const half = neutralIndex >= 0 ? (parts[neutralIndex] * scale) / 2 : 0;
      const segs: Segment[] = keys.map(() => ({ lo: 0, hi: 0, value: Number.NaN }));
      let negCur = -half;
      // The last `negative` key touches 0, so walk them from the end outward.
      for (let i = keys.length - 1; i >= 0; i -= 1) {
        if (!diverging.negative.has(keys[i]) || i === neutralIndex) continue;
        const len = parts[i] * scale;
        segs[i] = { lo: negCur - len, hi: negCur, value: values[i] };
        negCur -= len;
      }
      let posCur = half;
      keys.forEach((key, i) => {
        if (i === neutralIndex) {
          segs[i] = { lo: -half, hi: half, value: values[i] };
          return;
        }
        if (diverging.negative.has(key)) return;
        const len = parts[i] * scale;
        segs[i] = { lo: posCur, hi: posCur + len, value: values[i] };
        posCur += len;
      });
      segs.forEach((seg, i) => {
        if (diverging.percent) seg.share = parts[i] * scale;
        out[i].push(seg);
      });
    }
  });
  return out;
};

const resolveBandPadding = (
  paddingBarProp: number | undefined,
  paddingBarKey: number | undefined,
  fallback: number,
): number => {
  if (isFiniteNumber(paddingBarKey)) return paddingBarKey;
  if (isFiniteNumber(paddingBarProp)) return paddingBarProp;
  return fallback;
};


/** A Marks series: the frame owns `start`/`end`, axis settings, time and binning. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as BarSeriesConfig<TData = any>
export type BarMarksSeries<TData = any> = Omit<
  BarSeriesConfig<TData>,
  'start' | 'end' | 'axis' | 'scalingFunction' | 'time' | 'bin' | 'convert'
>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as BarSeriesConfig<TData = any>
export interface BarMarksProps<TData = any> {
  /** Rows for this layer. Default: the frame's `data`. */
  data?: TData[];
  /** Value series on a linear y (vertical bars, on a band or time x) */
  y?: BarMarksSeries<TData>[];
  /** Value series on a linear x (horizontal bars, on a band y) */
  x?: BarMarksSeries<TData>[];
  /** The y scale the layer uses. Default `left`. */
  yAxis?: YSide;
  /** Optional check: it is derived from the frame (a band y is horizontal). */
  orientation?: ChartOrientation;
  stacking?: BarStacking;
  waterfall?: boolean | { padding?: number };
  dataLabel?: BarDataLabel<TData>;
  /** Count rows into bins of the category key; draws one `count` series. */
  bin?: AxisConfig['bin'];
  /** Px removed from each bar's thickness. Default 0. */
  inset?: number;
  /** @internal The standalone component, for warnings */
  chartName?: string;
  /** @internal BarChart's bin source (horizontal `x[0].bin`) */
  binAxis?: AxisConfig;
}

const SUPPORTED: ReadonlyArray<readonly [ChartScaleType, ChartScaleType]> = [
  ['band', 'linear'],
  ['time', 'linear'],
  ['linear', 'band'],
];

/** What one paint of a Marks layer works from. */
const prepare = (p: BarMarksProps, ctx: MeasureContext) => {
  const chartName = p.chartName ?? 'BarChart.Marks';
  const { id, orientation } = ctx;
  const isVertical = orientation === 'vertical';
  const categoryConfig = isVertical ? ctx.x : ctx.y;
  const categoryKey = 'key' in categoryConfig ? categoryConfig.key ?? '' : '';
  const wrong = (isVertical ? p.x : p.y) && !(isVertical ? p.y : p.x);
  if ((p.orientation && p.orientation !== orientation) || wrong) {
    warnOnceInDev(
      `${chartName}#${id}:frame-orientation`,
      `[headless-charts] ${chartName}#${id}: the frame's scales make this layer ${orientation} (a band y is horizontal); it draws nothing.`,
    );
    return null;
  }
  const rawSeries = ((isVertical ? p.y : p.x) ?? []) as BarSeriesConfig[];
  const binConfig = categoryConfig.type === 'time' ? undefined : p.binAxis?.bin ?? p.bin;
  const isBinned = binConfig != null;
  const waterfallPadding =
    typeof p.waterfall === 'object' && isFiniteNumber(p.waterfall.padding) ? p.waterfall.padding : 0;
  const layout: Layout = isBinned ? 'grouped' : p.waterfall ? 'waterfall' : p.stacking?.type ?? 'grouped';
  const toDate = categoryConfig.type === 'time' ? makeDateParser(categoryConfig) : null;

  let data: Row[];
  let series: BarSeriesConfig[];
  if (isBinned) {
    const binAxis = { ...(p.binAxis ?? { key: categoryKey }), bin: binConfig };
    data = bin1D(ctx.data as Row[], binAxis).map((b) => ({ [categoryKey]: b.label, [COUNT_KEY]: b.count }));
    const style = rawSeries[0] ?? binAxis;
    series = [{ key: COUNT_KEY, className: style.className, rx: (style as BarSeriesConfig).rx }];
  } else {
    // Sparse holes and null / undefined rows are skipped.
    const rows = presentRows(ctx.data as Row[]);
    data = toDate ? rows.filter((d) => toDate(d[categoryKey]) != null) : (rows as Row[]);
    series = rawSeries;
  }
  const keys = series.map((column) => column.key);
  const spec = layout === 'diverging' && p.stacking?.type === 'diverging' ? p.stacking : undefined;
  const neutral = spec?.neutral && keys.includes(spec.neutral) ? spec.neutral : undefined;
  const diverging = {
    negative: new Set((spec?.negative ?? []).filter((key) => keys.includes(key) && key !== neutral)),
    neutral,
    percent: !!spec?.percent,
  };
  const stacked = layout !== 'grouped';
  const segments = stacked ? stackSegments(layout, data, keys, diverging) : [];
  const shareLayout = layout === '100%' || (layout === 'diverging' && diverging.percent);
  return {
    chartName, id, isVertical, data, series, keys, layout, stacked, segments, diverging,
    shareLayout, waterfallPadding, isBinned,
  };
};

type Prepared = ReturnType<typeof prepare>;
/** `measure` prepares once per paint; `draw` reads it back through `ctx.measure`. */
const prepared = new WeakMap<LayerMeasure, Prepared>();

const measureBars = (p: BarMarksProps, ctx: MeasureContext): LayerMeasure => {
  const s = prepare(p, ctx);
  if (!s) {
    const empty: LayerMeasure = { rows: [] };
    prepared.set(empty, null);
    return empty;
  }
  const { data, series, stacked, segments, layout, diverging } = s;
  const valueOf = (d: Row, key: string) => {
    const v = num(d, key);
    return Number.isFinite(v) ? v : undefined;
  };
  let lo: number | undefined;
  let hi: number | undefined;
  if (!stacked) {
    // Skips sparse holes; no rows×series array.
    const [a, b] = extent(
      (function* (): Generator<number> {
        for (const column of series) {
          for (let i = 0; i < data.length; i++) {
            if (!(i in data)) continue;
            const v = valueOf(data[i], column.key);
            if (v !== undefined) yield v;
          }
        }
      })(),
    );
    [lo, hi] = [a, b];
  } else if (series.some((column) => data.some((d) => valueOf(d, column.key) !== undefined))) {
    if (layout === '100%') [lo, hi] = [0, 1];
    else if (layout === 'diverging') {
      const m = diverging.percent
        ? 1
        : max(segments.flat(), (seg) => Math.max(Math.abs(seg.lo), Math.abs(seg.hi))) ?? 0;
      [lo, hi] = [-m, m];
    } else {
      lo = min(segments.flat(), (seg) => seg.lo);
      hi = max(segments.flat(), (seg) => seg.hi);
    }
  }
  if (layout === '100%' && data.some((d) => series.some((column) => num(d, column.key) < 0))) {
    warnOnceInDev(
      `${s.chartName}#${s.id}:percent-negative`,
      `[headless-charts] ${s.chartName}#${s.id}: '100%' stacking treats negative values as 0.`,
    );
  }
  const measure: LayerMeasure = {
    rows: data,
    barLike: true,
    value: { lo, hi, zeroBaseline: true, share: layout === '100%' },
    valueAxis: (scale) => ({
      label: s.isBinned ? 'Count' : s.keys.join(', '),
      tickMax: stacked ? (scale.scale.domain()[1] as number) : hi,
      percent: s.shareLayout,
      absTicks: layout === 'diverging' && diverging.percent,
      centerTitle: layout === 'diverging',
    }),
  };
  prepared.set(measure, s);
  return measure;
};

const drawBars = (p: BarMarksProps, ctx: DrawContext): LayerPaint | void => {
  const cached = ctx.measure && prepared.has(ctx.measure);
  const s = cached
    ? prepared.get(ctx.measure as LayerMeasure)
    : prepare(p, { ...ctx, x: ctx.scales.x.config, y: (ctx.y as FrameScale).config });
  if (!s || !ctx.y) return;
  const { chartName, id, isVertical, data, series, layout, stacked, segments, diverging } = s;
  const label = p.dataLabel as BarDataLabel<Row> | undefined;
  const valueAxis = isVertical ? 'y' : 'x';
  const categoryAxis = isVertical ? 'x' : 'y';
  const category = isVertical ? ctx.scales.x : ctx.y;
  const value = isVertical ? ctx.y : ctx.scales.x;
  const valueScale = value.scale as ScaleLinear<number, number>;
  const leftward = !isVertical && 'reverse' in value.config && !!value.config.reverse;
  const { bandStart, bandwidth: bandSize, slot: slotSize } = category;
  if (category.timeBar) warnIfBarWidthCapped(chartName, id, category.timeBar);

  const domain = valueScale.domain() as [number, number];
  const inverted = domain[0] > domain[1];
  if (inverted) {
    warnOnceInDev(
      `${chartName}#${id}:inverted-domain`,
      `${chartName} "${id}": ${valueAxis} start (${domain[0]}) > end (${domain[1]}); bars cannot render on an inverted axis.`,
    );
  }
  const baseline = valueScale(clampToDomain(0, domain));
  const valueEnd = (v: number) =>
    inverted || !Number.isFinite(v) ? baseline : valueScale(clampToDomain(v, domain));

  const seriesCount = Math.max(1, series.length);
  // Grouped and waterfall split the band per series; stacks use the full band.
  const slot = layout === 'grouped' || layout === 'waterfall' ? bandSize / seriesCount : bandSize;
  const inset = (p.inset ?? 0) + (layout === 'waterfall' ? s.waterfallPadding : 0);
  const rawThickness = slot - inset;
  const thicknessName = isVertical ? 'width' : 'height';
  if (layout === 'waterfall' && data.length > 0 && !(rawThickness > 0)) {
    warnOnceInDev(
      `${chartName}#${id}:waterfall-zero-width`,
      `[headless-charts] ${chartName}#${id}: waterfall bars have no ${thicknessName}: each step gets ${+slot.toFixed(1)}px of the bar (${+bandSize.toFixed(1)}px / ${seriesCount} series) and the waterfall padding takes all of it, so the bars are invisible. Reduce the waterfall padding, use fewer series, or widen the bars`,
    );
  }
  if (rawThickness <= 0 && inset && layout !== 'waterfall') {
    warnOnceInDev(
      `${chartName}#${id}:${categoryAxis}.padding`,
      `${chartName}#${id}: ${categoryAxis}.padding (${inset}) >= bar band (${slot.toFixed(1)}px); bars have no ${thicknessName}.`,
    );
  }
  const thickness = Math.max(0, rawThickness);
  const { duration, delay } = ctx.drawing;
  const ownPointer = ctx.pointer === 'marks';
  const rowsOf = (row: Row) => {
    const shares = s.shareLayout ? stackSegments(layout as Exclude<Layout, 'grouped'>, [row], s.keys, diverging) : null;
    return s.keys.map((key, i) => ({ key, label: key, value: row[key], share: shares?.[i][0]?.share, datum: row }));
  };
  const html = (d: Row) => {
    const row = d ?? {};
    const at = category.value(row);
    const label = at instanceof Date ? makeDateFormatter(category.config as AxisConfig)(at) : String(at ?? '');
    return `${escapeHtml(label)} <br/> ${tooltipRows(
      rowsOf(row).map((r) => [r.key, `${r.value}${r.share === undefined ? '' : ` (${PERCENT(r.share)})`}`] as const),
    )}`;
  };
  const bind = <E extends Element>(sel: Selection<E, Row, SVGGElement, unknown>) =>
    ownPointer
      ? sel
        .on('mouseenter', (event: MouseEvent, d) => ctx.tooltip.show(event, d, html))
        .on('mousemove', (event: MouseEvent) => ctx.tooltip.move(event))
        .on('mouseleave', () => ctx.tooltip.hide())
      : sel;

  const alongOf = (lo: number, hi: number, finite: boolean) => {
    const a = valueEnd(lo);
    const b = valueEnd(hi);
    return { lo: Math.min(a, b), len: finite && !inverted ? Math.abs(b - a) : 0, mid: (a + b) / 2, endAt: b };
  };
  // A grouped bar spans [0, value]; a segment [lo, hi].
  const along = (d: Row, i: number, key: string, si: number) => {
    if (!stacked) {
      const v = num(d, key);
      return alongOf(0, v, Number.isFinite(v));
    }
    const seg = segments[si][i];
    return alongOf(seg.lo, seg.hi, Number.isFinite(seg.lo));
  };
  // Bars grow from the baseline; segments from their side nearer 0.
  const from = (i: number, si: number) => {
    if (!stacked) return baseline;
    const seg = segments[si][i];
    return valueEnd(seg.lo >= 0 || seg.hi <= 0 ? (seg.lo >= 0 ? seg.lo : seg.hi) : 0);
  };
  const across = isVertical ? 'x' : 'y';
  const alongAttr = isVertical ? 'y' : 'x';
  const thick = isVertical ? 'width' : 'height';
  const long = isVertical ? 'height' : 'width';
  const marksG = ctx.g.append('g').attr('class', 'marks').attr('clip-path', `url(#${ctx.clipId})`);

  series.forEach((column, si) => {
    if (data.some((d) => !Number.isFinite(num(d, column.key)))) {
      warnOnceInDev(
        `${chartName}#${id}:${valueAxis}.key:${column.key}`,
        `${chartName}#${id}: non-numeric value for ${valueAxis}.key "${column.key}"; those bars are drawn empty.`,
      );
    }
    const offset = stacked && layout !== 'waterfall' ? 0 : si * slot;
    const barsG = marksG.append('g');
    if (stacked && column.className) barsG.attr('class', column.className);
    const bars = barsG
      .selectAll<SVGRectElement, Row>('rect')
      .data(data)
      .enter()
      .append('rect')
      .attr('class', (d) =>
        twMerge(
          'fill-current',
          column.classNameNegative && num(d, column.key) < 0 ? column.classNameNegative : column.className,
        ),
      )
      .attr('rx', column.rx || 0)
      .attr(across, (d) => bandStart(d) + offset)
      .attr(thick, thickness)
      .attr(alongAttr, (d, i) => (duration ? from(i, si) : along(d, i, column.key, si).lo))
      .attr(long, (d, i) => (duration ? 0 : along(d, i, column.key, si).len));
    bind(bars);
    if (duration) {
      bars
        .transition()
        .duration(duration)
        .delay((_, i) => i * delay)
        .attr(alongAttr, (d, i) => along(d, i, column.key, si).lo)
        .attr(long, (d, i) => along(d, i, column.key, si).len);
    }
    if (!label) return;
    const dataLabel = label;
    barsG
      .selectAll('text')
      .data(data)
      .enter()
      .append('text')
      .text((d, i) => {
        if (dataLabel.text) return dataLabel.text(d, column);
        const share = stacked ? segments[si][i].share : undefined;
        return share === undefined ? String(d[column.key] ?? '') : PERCENT(share);
      })
      .attr('class', twMerge('fill-current', dataLabel.className || ''))
      .attr('data-testid', 'label')
      .attr('font-size', '0.5em')
      .attr('text-anchor', stacked || isVertical ? 'middle' : leftward ? 'start' : 'end')
      .attr('dominant-baseline', stacked ? 'middle' : null)
      .attr(across, (d) =>
        stacked || isVertical ? bandStart(d) + offset + thickness / 2 : bandStart(d) + (si + 1) * slot - slot / 4,
      )
      .attr(alongAttr, (d, i) => {
        const a = along(d, i, column.key, si);
        if (stacked) return a.mid;
        if (!isVertical) return leftward ? a.endAt + 5 : a.endAt - 2;
        const v = num(d, column.key);
        return v < 0 ? a.endAt - 4 : a.endAt + 12;
      });
  });

  if (ownPointer) {
    bind(
      ctx.g
        .append('g')
        .attr('class', 'hits')
        .selectAll<SVGRectElement, Row>('rect')
        .data(data)
        .enter()
        .append('rect')
        .attr('data-testid', 'bar-hit')
        .attr('fill', 'transparent')
        .attr(across, (d) => bandStart(d) + bandSize / 2 - slotSize / 2)
        .attr(alongAttr, isVertical ? ctx.plot.top : ctx.plot.left)
        .attr(thick, slotSize)
        .attr(long, Math.max(0, isVertical ? ctx.plot.bottom - ctx.plot.top : ctx.plot.right - ctx.plot.left)),
    );
  }
  return { tooltipRows: (datums) => (datums as Row[]).flatMap(rowsOf) };
};

/**
 * Bars inside a `<ChartFrame>`: grouped, stacked (`normal`, `100%`,
 * `diverging`), waterfall or binned, on a band or time x (vertical) or a
 * band y (horizontal). Cartesian frames only. The frame owns the scales,
 * axes and pointer; see `ChartFrame`.
 *
 * @example
 * ```tsx
 * <ChartFrame id="rev" data={rows} x={{ type: 'band', key: 'month' }}>
 *   <BarChart.Marks y={[{ key: 'revenue', className: 'text-blue-500' }]} />
 *   <Axis side="bottom" /><Axis side="left" />
 * </ChartFrame>
 * ```
 */
export const BarMarks = <TData,>(props: BarMarksProps<TData>) => {
  const ref = useChartFrame(
    {
      name: 'BarChart.Marks',
      yAxis: props.yAxis,
      data: props.data,
      supportedScales: SUPPORTED,
      measure: (ctx) => measureBars(props as BarMarksProps, ctx),
      draw: (ctx) => drawBars(props as BarMarksProps, ctx),
    },
    props,
  );
  return <g ref={ref} data-layer='bar-marks' />;
};

/**
 * The shared standalone renderer behind `BarChart` and `ColumnChart`: maps
 * the public props onto a `ChartFrame` with one `BarChart.Marks`.
 * @internal Use one of the exported components.
 */
export const BarRenderer = <TData,>(
  props: BarChartProps<TData> & BarRendererProps,
) => {
  const {
    chartName,
    pinned,
    defaultMargin,
    defaultBandPadding,
    stacking,
    waterfall,
    className,
    data: dataProp,
    id,
    direction: givenDirection,
    referenceLines = DEFAULT_REFERENCE_LINES,
    dataLabel,
    tickFormat,
    wholeNumbers = false,
    paddingBar,
    tooltip,
    drawing,
    style,
    orientation: givenOrientation,
  } = props;
  const data = (dataProp ?? EMPTY_DATA) as TData[];

  const evidence = barEvidence(props.x, props.y);
  const resolution = resolveOrientation({
    pinned,
    given: givenOrientation,
    evidence,
  });
  const orientation = resolution.orientation;
  const isVertical = orientation === 'vertical';
  const mismatch = resolution.mismatch;
  const direction: 'left' | 'right' =
    isVertical ? 'right' : givenDirection === 'left' ? 'left' : 'right';

  const series = (isVertical ? props.y : props.x) as BarSeriesConfig<TData>[] | undefined;
  const category = (isVertical ? props.x : props.y) as BarCategoryConfig<TData> | undefined;
  const rawSeries = isSeriesArray(series) ? series : [];

  const { bar: paddingBarKey, ...padding } = props.padding ?? {};
  const given = props.margin
    ?? defaultMargin
    ?? (isVertical ? VERTICAL_MARGIN : horizontalMargin(series, direction));
  // BarChart reads an unset side as 0; the frame would default it to 40.
  const margin = { top: 0, right: 0, bottom: 0, left: 0, ...given };
  const bandPadding = resolveBandPadding(
    paddingBar,
    paddingBarKey,
    defaultBandPadding ?? (isVertical ? 0.2 : 0.1),
  );

  const valueAxis = isVertical ? 'y' : 'x';
  const otherAxis = isVertical ? 'x' : 'y';

  const categoryBin = category?.bin;
  const legacySeriesBin =
    !isVertical && isSeriesArray(props.x) ? props.x[0]?.bin : undefined;
  const timeRequested = category?.scalingFunction === 'time';
  const isTime = isVertical && timeRequested;
  const binConfig = isTime ? undefined : (categoryBin ?? legacySeriesBin);
  const isBinned = binConfig != null;
  const requestedLayout: Layout = waterfall ? 'waterfall' : stacking?.type ?? 'grouped';
  const layout: Layout = isBinned ? 'grouped' : requestedLayout;
  const seriesKeysJoined = rawSeries.map((column) => column.key).join('\u0000');
  const stackingKey = stacking ? JSON.stringify(stacking) : '';
  const pinsSet =
    pinnedStart(rawSeries.map((column) => column.start)) !== undefined
    || pinnedEnd(rawSeries.map((column) => column.end)) !== undefined;
  const wrongReference = referenceLines.some((line) =>
    (isVertical ? line.x : line.y) != null && (isVertical ? line.y : line.x) == null);

  useEffect(() => {
    warnOrientationResolution(chartName, 'BarChart', id, resolution);
    if (!isVertical && timeRequested) {
      warnOrientation(
        chartName,
        id,
        'time-ignored',
        orientationMessages.timeIgnored(),
      );
    }
    if (isVertical && givenDirection) {
      warnOnceInDev(
        `${chartName}#${id}:direction-ignored`,
        `[headless-charts] ${chartName}#${id}: direction is only read when orientation is "horizontal".`,
      );
    }
    if (isBinned && requestedLayout !== 'grouped') {
      warnOnceInDev(
        `${chartName}#${id}:bin-layout`,
        `[headless-charts] ${chartName}#${id}: bin draws one count series; stacking/waterfall are ignored.`,
      );
    }
    const spec = stackingKey ? (JSON.parse(stackingKey) as BarStacking) : undefined;
    if (requestedLayout === 'waterfall' && spec) {
      warnOnceInDev(
        `${chartName}#${id}:waterfall-stacking`,
        `[headless-charts] ${chartName}#${id}: waterfall and stacking are both set; waterfall wins and stacking is ignored.`,
      );
    }
    if (spec?.type === 'diverging' && layout === 'diverging') {
      const keys = seriesKeysJoined ? seriesKeysJoined.split('\u0000') : [];
      const unknown = [
        ...(spec.negative ?? []),
        ...(spec.neutral ? [spec.neutral] : []),
      ].filter((key) => !keys.includes(key));
      if (unknown.length) {
        warnOnceInDev(
          `${chartName}#${id}:diverging-unknown`,
          `[headless-charts] ${chartName}#${id}: stacking keys ${unknown.map((k) => `"${k}"`).join(', ')} are not series keys and are ignored.`,
        );
      }
      if (spec.neutral && spec.negative?.includes(spec.neutral)) {
        warnOnceInDev(
          `${chartName}#${id}:diverging-neutral`,
          `[headless-charts] ${chartName}#${id}: stacking.neutral "${spec.neutral}" is also in stacking.negative; it is treated as neutral.`,
        );
      }
    }
    if (!isVertical && categoryBin && legacySeriesBin) {
      warnOnceInDev(
        `${chartName}#${id}:bin-both`,
        `[headless-charts] ${chartName}#${id}: bin is set on both y and x[0]; x[0].bin is ignored.`,
      );
    }
    if (layout === '100%' && pinsSet) {
      warnOnceInDev(
        `${chartName}#${id}:percent-pins`,
        `[headless-charts] ${chartName}#${id}: '100%' stacking uses a [0, 1] share axis; ${valueAxis} start/end are ignored.`,
      );
    }
    if (wrongReference) {
      warnOnceInDev(
        `${chartName}#${id}:reference-axis`,
        `[headless-charts] ${chartName}#${id}: referenceLines use ${valueAxis} when orientation is "${orientation}"; ${otherAxis} is ignored.`,
      );
    }
  }, [
    chartName,
    id,
    resolution,
    isVertical,
    timeRequested,
    givenDirection,
    categoryBin,
    legacySeriesBin,
    isBinned,
    requestedLayout,
    layout,
    stackingKey,
    seriesKeysJoined,
    pinsSet,
    wrongReference,
    valueAxis,
    otherAxis,
    orientation,
  ]);

  const timeAxis = (isTime ? props.x : NO_TIME_AXIS) as AxisConfig<TData>;
  useTimeAxisWarnings(chartName, id, presentRows(data) as TData[], timeAxis);

  const binSource = isVertical || categoryBin || !isSeriesArray(props.x) ? category : props.x[0];
  const categoryKey = isBinned
    ? category?.key || binSource?.key || '_binLabel'
    : category?.key ?? '';
  const categoryScale: ChartScale = isTime
    ? { type: 'time', key: timeAxis.key, time: timeAxis.time, start: timeAxis.start, end: timeAxis.end, bandPadding }
    : { type: 'band', key: categoryKey, bandPadding };
  const valueScale: ChartScale = {
    type: 'linear',
    ...(layout === '100%' ? {} : {
      start: pinnedStart(rawSeries.map((column) => column.start)),
      end: pinnedEnd(rawSeries.map((column) => column.end)),
    }),
    reverse: direction === 'left',
  };
  const valueLocation = rawSeries.find((column) => column.axis?.location)?.axis?.location;
  const valueSide: YSide = isVertical && valueLocation === 'right' ? 'right' : 'left';
  const categorySide: YSide = direction === 'left' ? 'right' : 'left';
  const layerSide = isVertical ? valueSide : categorySide;
  const seriesProp = isBinned ? rawSeries.slice(0, 1) : rawSeries;
  const categoryAxis = category?.axis;

  // An orientation mismatch draws nothing (the warning says why).
  if (mismatch) {
    return <svg id={id} style={style} className={chartClassName(className)} data-testid='bar-chart' />;
  }
  return (
    <ChartFrameBase
      id={id}
      data={data}
      className={className}
      style={style}
      margin={margin}
      padding={padding}
      drawing={drawing}
      tooltip={tooltip}
      x={isVertical ? categoryScale : valueScale}
      y={layerSide === 'left' ? { left: isVertical ? valueScale : categoryScale } : { right: isVertical ? valueScale : categoryScale }}
      data-testid='bar-chart'
      internal={MARKS_POINTER}
    >
      <BarMarks
            chartName={chartName}
            yAxis={layerSide}
            x={isVertical ? undefined : seriesProp}
            y={isVertical ? seriesProp : undefined}
            stacking={stacking}
            waterfall={waterfall}
            dataLabel={dataLabel as BarDataLabel}
            inset={category?.padding}
            bin={binConfig}
            binAxis={isBinned ? { ...binSource, key: binSource?.key ?? '' } : undefined}
          />
          {referenceLines.map((line, i) => {
            const at = isVertical ? line.y : line.x;
            return isFiniteNumber(at) ? (
              <ReferenceLine
                key={i}
                {...(isVertical ? { y: at, yAxis: valueSide } : { x: at })}
                className={line.className}
              />
            ) : null;
          })}
          <Axis
            side={isVertical ? 'bottom' : valueLocation === 'top' ? 'top' : 'bottom'}
            {...(isVertical ? { label: categoryAxis?.label, ticks: categoryAxis?.ticks } : valueAxisProps(rawSeries, isBinned, tickFormat, wholeNumbers))}
          />
          <Axis
            side={layerSide}
            {...(isVertical ? valueAxisProps(rawSeries, isBinned, tickFormat, wholeNumbers) : { label: categoryAxis?.label, ticks: categoryAxis?.ticks })}
          />
    </ChartFrameBase>
  );
};

const MARKS_POINTER: FrameInternals = { pointer: 'marks' };

/** BarChart's value-axis title (series labels, or Count when binned), ticks and format. */
const valueAxisProps = (
  series: BarSeriesConfig[],
  isBinned: boolean,
  tickFormat: string | undefined,
  wholeNumbers: boolean,
) => ({
  label: isBinned ? 'Count' : series.map((column) => column.axis?.label || column.key || '').join(', '),
  ticks: isBinned ? undefined : series[0]?.axis?.ticks,
  tickFormat,
  wholeNumbers,
});

/* catalog:start */
/**
 * Vertical or horizontal bars comparing one or more measures across
 * categories, grouped side by side when several measures are passed. Set
 * `orientation="horizontal"` for long category labels.
 *
 * @remarks
 *
 * **Use when**
 * - Comparing a numeric measure across a modest number of categories with
 *   short labels
 * - Several measures need comparing within each category, side by side
 * - The categories are periods (years, quarters) and individual values
 *   matter more than the trend line
 * - Category labels are long or there are more than ~12 categories — set
 *   `orientation="horizontal"`
 * - Presenting a ranked list, sorted by value — set
 *   `orientation="horizontal"`
 * - Showing a histogram of raw continuous values — set `bin` on the category
 *   config (`x.bin` in vertical, `y.bin` in horizontal)
 * - Bars should grow leftward from the right edge — set
 *   `orientation="horizontal"` and `direction: "left"`
 *
 * **Avoid when**
 * - The measures are parts of one whole and the grouped default is used —
 *   set `stacking` so the total is readable
 * - The x axis is continuous time with many points — use LineChart
 * - The bars would be nearly equal in height, making differences invisible —
 *   use LollipopChart or a dot-based chart
 * - Two measures should read outward from a shared centre — use SpineChart
 *
 * **Specialised types**
 * - Horizontal bar chart — Set `orientation="horizontal"`; categories go on
 *   `y` and the series array on `x`.
 * - Histogram — Set `x={{ key: "score", bin: { count: 8 } }}` and `y={[{
 *   key: "count" }]}`. Pass the raw rows as `data` — binning and counting
 *   happen internally. Use `bin.thresholds` for explicit edges.
 * - Horizontal histogram — Set `orientation="horizontal"`, `y={{ key, bin
 *   }}` and `x={[{ key: "count" }]}`. Legacy `x[0].bin` is still read; if
 *   both are set, `y.bin` wins.
 * - Diverging bar chart — Supply negative values in the data, set
 *   `start`/`end` on the series to pin a symmetric axis, and style with
 *   `className` plus `classNameNegative`. The example is horizontal.
 * - Time-scaled column chart — Vertical only. Set `x.scalingFunction:
 *   "time"` with `x.time.format`, or `x.time.isISO` for ISO strings. Bar
 *   width comes from the median gap between dates (one slot per step);
 *   `x.time.barWidth` (positive pixels) overrides it but is capped at one
 *   slot, so it can narrow bars but never widen them past their slot. ISO
 *   dates are read, placed and labelled in UTC by default, so calendar days
 *   (`2025-01-31`) land on the right day in every time zone; set
 *   `x.time.utc: false` for the viewer's local time, or `x.time.utc: true`
 *   to read `x.time.format` strings in UTC. Pinned `x.start`/`x.end` (epoch
 *   ms) get no edge padding, so a bar dated exactly on a pinned end is
 *   centred on the plot edge and overhangs it by half a bar; to keep edge
 *   marks inside, pin half a step outside the data (e.g. `start:
 *   Date.UTC(2025, 0, 1) - 12 * 3600_000` for daily data starting 1 Jan
 *   2025).
 * - Stacked bar chart — Set `stacking={{ type: 'normal' }}`. Segments stack
 *   from 0 in series order; negative values stack below 0.
 *   `ColumnChartStacked` is this form as a wrapper.
 * - Horizontal stacked bar chart — Set `orientation="horizontal"` and
 *   `stacking={{ type: 'normal' }}`; categories go on `y`, the series array
 *   on `x`. `BarChartStacked` is this form as a wrapper.
 * - 100% stacked bar chart — Set `stacking={{ type: '100%' }}`. The axis is
 *   [0, 1] with `.0%` ticks (`tickFormat` overrides it); negative values
 *   count as 0; pinned `start`/`end` are ignored. Tooltips and labels show
 *   the share.
 * - Diverging stacked bar chart — Set `stacking={{ type: 'diverging',
 *   negative: ['strongly_disagree', 'disagree'], neutral: 'neutral' }}`.
 *   List series in scale order; the last `negative` key and the first
 *   positive key touch 0; `neutral` is split across 0; `percent: true`
 *   normalises each row to 100%. The example is horizontal. Use a diverging
 *   palette (RdBu, BrBG) with grey for neutral.
 * - Waterfall chart — Set `waterfall` (or `waterfall={{ padding: 4 }}` to
 *   narrow the steps). Each series becomes its own step within the category,
 *   starting where the previous one ended. `waterfall` wins over `stacking`.
 * - Horizontal waterfall chart — Set `orientation="horizontal"` and
 *   `waterfall`; categories go on `y`, the series array on `x`.
 * - Time-scaled stacked column chart — Vertical only. Set `stacking={{ type:
 *   'normal' }}` and `x.scalingFunction: "time"` with `x.time.format` or
 *   `x.time.isISO`; bar width follows the median gap between dates, as for
 *   the time-scaled column chart.
 *
 * Also called: bar chart, bar graph, column chart, column graph, vertical bar chart, grouped bar chart, grouped column chart, clustered column chart, clustered bar chart.
 *
 * Wrapper components: `ColumnChart` (`orientation="vertical"`, deprecated),
 * `BarChartStacked` (`orientation="horizontal" stacking={{ type: "normal"
 * }}`), `ColumnChartStacked` (`orientation="vertical" stacking={{ type:
 * "normal" }}`). Prefer `<BarChart>` with the prop set in new code.
 * `ColumnChart` is deprecated and will be removed in 0.4.0. `BarChartStacked`
 * and `ColumnChartStacked` remain a stable public API.
 *
 * Answers: comparison, composition, distribution, ranking. Required props: `id`, `data`, `x`, `y`.
 *
 * @example
 * ```tsx
 * <BarChart
 *   id="sales-by-year"
 *   className="w-full h-64"
 *   data={data}
 *   x={{ key: 'year' }}
 *   y={[
 *     { key: 'macbook', className: 'fill-purple-800' },
 *     { key: 'iphone', className: 'fill-purple-600' },
 *   ]}
 * />
 * ```
 *
 * @example Horizontal bar chart
 * ```tsx
 * <BarChart
 *   id="sales-by-region"
 *   className="w-full h-64"
 *   orientation="horizontal"
 *   data={data}
 *   y={{ key: 'region' }}
 *   x={[{ key: 'revenue', className: 'fill-blue-500' }]}
 * />
 * ```
 *
 * @example Histogram
 * ```tsx
 * <BarChart
 *   id="score-histogram"
 *   className="w-full h-64"
 *   data={rawRows}
 *   x={{ key: 'score', bin: { count: 8 }, axis: { label: 'Score' } }}
 *   y={[{ key: 'count', className: 'text-blue-500' }]}
 * />
 * ```
 *
 * @example Horizontal histogram
 * ```tsx
 * <BarChart
 *   id="score-histogram"
 *   className="w-full h-64"
 *   orientation="horizontal"
 *   data={rawRows}
 *   y={{ key: 'score', bin: { count: 8 } }}
 *   x={[{ key: 'count', className: 'fill-blue-500' }]}
 * />
 * ```
 *
 * @example Diverging bar chart
 * ```tsx
 * <BarChart
 *   id="yoy-change"
 *   className="w-full h-64"
 *   orientation="horizontal"
 *   data={data}
 *   x={[{
 *     key: 'delta',
 *     className: 'text-green-500',
 *     classNameNegative: 'text-red-500',
 *     start: -10,
 *     end: 10,
 *     axis: { location: 'top' },
 *   }]}
 *   y={{ key: 'year', padding: 10 }}
 * />
 * ```
 *
 * @example Time-scaled column chart
 * ```tsx
 * <BarChart
 *   id="daily-signups"
 *   className="w-full h-64"
 *   data={data}
 *   x={{ key: 'date', scalingFunction: 'time', time: { isISO: true, utc: true } }}
 *   y={[{ key: 'signups', className: 'fill-purple-600' }]}
 * />
 * ```
 *
 * @example Stacked bar chart
 * ```tsx
 * <BarChart
 *   id="revenue-split"
 *   className="w-full h-64"
 *   data={data}
 *   stacking={{ type: 'normal' }}
 *   x={{ key: 'year' }}
 *   y={[
 *     { key: 'macbook', className: 'fill-purple-800' },
 *     { key: 'iphone', className: 'fill-purple-600' },
 *   ]}
 * />
 * ```
 *
 * @example Horizontal stacked bar chart
 * ```tsx
 * <BarChart
 *   id="revenue-by-region"
 *   className="w-full h-64"
 *   data={data}
 *   orientation="horizontal"
 *   stacking={{ type: 'normal' }}
 *   y={{ key: 'year' }}
 *   x={[
 *     { key: 'macbook', className: 'fill-purple-800' },
 *     { key: 'iphone', className: 'fill-purple-600' },
 *   ]}
 * />
 * ```
 *
 * @example 100% stacked bar chart
 * ```tsx
 * <BarChart
 *   id="share-split"
 *   className="w-full h-64"
 *   data={data}
 *   stacking={{ type: '100%' }}
 *   x={{ key: 'year' }}
 *   y={[
 *     { key: 'macbook', className: 'fill-purple-800' },
 *     { key: 'iphone', className: 'fill-purple-600' },
 *   ]}
 * />
 * ```
 *
 * @example Diverging stacked bar chart
 * ```tsx
 * <BarChart
 *   id="survey"
 *   className="w-full h-64"
 *   data={data}
 *   orientation="horizontal"
 *   stacking={{ type: 'diverging', negative: ['disagree'], neutral: 'neutral', percent: true }}
 *   y={{ key: 'question' }}
 *   x={[
 *     { key: 'disagree', className: 'fill-red-600' },
 *     { key: 'neutral', className: 'fill-gray-400' },
 *     { key: 'agree', className: 'fill-blue-600' },
 *   ]}
 * />
 * ```
 *
 * @example Waterfall chart
 * ```tsx
 * <BarChart
 *   id="revenue-bridge"
 *   className="w-full h-64"
 *   data={data}
 *   waterfall
 *   x={{ key: 'year' }}
 *   y={[
 *     { key: 'macbook', className: 'fill-purple-800' },
 *     { key: 'iphone', className: 'fill-purple-600' },
 *   ]}
 * />
 * ```
 *
 * @example Horizontal waterfall chart
 * ```tsx
 * <BarChart
 *   id="profit-walk"
 *   className="w-full h-64"
 *   data={data}
 *   orientation="horizontal"
 *   waterfall
 *   y={{ key: 'year' }}
 *   x={[
 *     { key: 'macbook', className: 'fill-purple-800' },
 *     { key: 'iphone', className: 'fill-purple-600' },
 *   ]}
 * />
 * ```
 *
 * @example Time-scaled stacked column chart
 * ```tsx
 * <BarChart
 *   id="daily-revenue-split"
 *   className="w-full h-64"
 *   data={data}
 *   stacking={{ type: 'normal' }}
 *   x={{ key: 'date', scalingFunction: 'time', time: { isISO: true, utc: true } }}
 *   y={[
 *     { key: 'macbook', className: 'fill-purple-800' },
 *     { key: 'iphone', className: 'fill-purple-600' },
 *   ]}
 * />
 * ```
 *
 * @see LollipopChart — bars look heavy and the value point is the focus
 * @see SpineChart — two opposing measures per category
 * @see LineChart — the axis is continuous time with many points
 * @see BoxPlot — groups should be compared by summary statistics rather
 *   than the full distribution
 * @see Bars + line — a line should be overlaid on the bars, e.g. a rate
 *   against a volume
 */
/* catalog:end */
const BarChart = <TData = any,>(props: BarChartProps<TData>) => (
  <BarRenderer<TData> {...props} chartName='BarChart' />
);

/** Bars for a `<ChartFrame>` composition; see {@link BarMarks}. */
BarChart.Marks = BarMarks;

export default BarChart;
