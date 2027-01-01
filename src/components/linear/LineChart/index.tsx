import { Fragment } from 'react';
import { extent as d3Extent, max, min } from 'd3-array';
import { easeLinear } from 'd3-ease';
import type { ScaleLinear } from 'd3-scale';
import { select } from 'd3-selection';
import {
  curveBumpX,
  curveCatmullRom,
  curveLinear,
  curveStep,
  line,
  symbol,
  symbolCircle,
  symbolCross,
  symbolDiamond,
  symbolSquare,
  symbolStar,
  symbolTriangle,
  symbolWye,
} from 'd3-shape';
import 'd3-transition';

import {
  Axis,
  ChartFrameBase,
  ReferenceLine,
  useChartFrame,
  type ChartScale,
  type ChartScaleType,
  type DrawContext,
  type FrameInternals,
  type LayerMeasure,
  type LayerPaint,
  type LinearScaleConfig,
  type YSide,
} from '@/components/ChartFrame';
import type { AxisConfig, ChartProps, SeriesAxisConfig, TooltipConfig } from '@/types';
import { isFiniteNumber, isValidX, pinnedEnd, pinnedStart, presentRows, toFiniteNumber } from '@/utils/domain';

/**
 * Props for LineChart.
 *
 * Performance: the chart redraws when a prop changes by value; inline
 * literals (e.g. `x={{ key: 'year' }}`) do not redraw. `data`, and functions
 * such as `x.convert`, compare by reference. `className`, `style` and
 * `tooltip` do not trigger a redraw.
 */
export interface LineChartProps<TData = any> extends ChartProps<TData> {
  x: AxisConfig<TData>;
  y: Array<SeriesAxisConfig<TData>>;
  tooltip?: TooltipConfig;
  yLeftLabel?: string;
  yRightLabel?: string;
  showGuideLines?: boolean;
  reverse?: boolean;
  referenceLines?: Array<{
    x?: number | string;
    yLeft?: number;
    yRight?: number;
    className?: string;
    showText?: boolean;
  }>;
}

const EMPTY_DATA: unknown[] = [];
const DEFAULT_MARGIN = { top: 40, bottom: 40, left: 40, right: 20 };
const NO_MARGIN = { top: 0, bottom: 0, left: 0, right: 0 };
const DEFAULT_REFERENCE_LINES: NonNullable<LineChartProps['referenceLines']> = [];

/** A Marks series: the frame owns `start`/`end`, axis settings and time. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as SeriesAxisConfig<TData = any>
export type LineMarksSeries<TData = any> = Omit<
  SeriesAxisConfig<TData>,
  'start' | 'end' | 'axis' | 'scalingFunction' | 'time' | 'bin' | 'convert'
>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as SeriesAxisConfig<TData = any>
export interface LineMarksProps<TData = any> {
  /** Rows for this layer. Default: the frame's `data`. */
  data?: TData[];
  y: LineMarksSeries<TData>[];
  /** The y scale the layer uses. Default `left`. */
  yAxis?: YSide;
  /** Dashed guides to the hovered point (needs the tooltip on). */
  showGuideLines?: boolean;
}

const SHAPES = {
  circle: symbolCircle,
  diamond: symbolDiamond,
  triangle: symbolTriangle,
  square: symbolSquare,
  cross: symbolCross,
  star: symbolStar,
  wye: symbolWye,
};
const CURVES = { rounded: curveCatmullRom, step: curveStep, line: curveLinear, bumpX: curveBumpX };
const SUPPORTED: ReadonlyArray<readonly [ChartScaleType, ChartScaleType]> = [
  ['linear', 'linear'],
  ['time', 'linear'],
  ['band', 'linear'],
];

type Row = Record<string, unknown>;
type Column = LineMarksSeries;

/** Present rows only: sparse holes and `null` / `undefined` slots are skipped. */
function* present<T>(rows: readonly T[]): Generator<T> {
  for (let i = 0; i < rows.length; i++) if (i in rows && rows[i] != null) yield rows[i];
}

// One extent per series, then min-of-mins / max-of-maxes: a single flattened
// extent compares mixed types differently (numeric [5, 6] plus string
// ['10', '2'] must stay [5, 6]). No rows×series temporary array.
const measureLines = (series: Column[], data: unknown[]): LayerMeasure => {
  const mins: Array<number | undefined> = [];
  const maxes: Array<number | undefined> = [];
  for (const column of series) {
    const [lo, hi] = d3Extent(
      (function* () {
        for (const d of present(data as Row[])) {
          const v = d[column.key];
          if (typeof v !== 'number' || Number.isFinite(v)) yield v;
        }
      })() as Iterable<number>,
    );
    mins.push(lo);
    maxes.push(hi);
  }
  return {
    value: { lo: min(mins as number[]), hi: max(maxes as number[]) },
    valueAxis: () => ({ label: series.map((column) => column.key).join(', ') }),
  };
};

const drawLines = (series: Column[], side: YSide, guides: boolean, ctx: DrawContext): LayerPaint | void => {
  const yScale = ctx.y?.scale as ScaleLinear<number, number> | undefined;
  if (!yScale) return;
  const { scales, plot, g } = ctx;
  const data = ctx.data as Row[];
  const { duration } = ctx.drawing;
  const valueOf = (column: Column) => (d: Row) =>
    yScale(toFiniteNumber(d[column.key]) ?? (column.unknown === 'zero' ? 0 : NaN));
  // Only absent rows are skipped (#164); a present row with a missing value breaks the line.
  const lineRows = presentRows(data) as Row[];
  const defined = (column: Column) => (d: Row) =>
    (scales.x.type === 'band' || isValidX(scales.x.value(d), scales.x.type === 'time')) &&
    (toFiniteNumber(d[column.key]) !== undefined || column.unknown === 'zero');
  const rowsOf = (column: Column) => lineRows.filter(defined(column));
  const seriesG = g.append('g').attr('class', `${side}-g`).attr('clip-path', `url(#${ctx.clipId})`);
  // Labels and hover guides sit outside the plot clip.
  const labelsG = g.append('g').attr('class', 'line-labels');
  const guideG = g.append('g').attr('class', 'guides');

  const draw = () => {
    seriesG
      .selectAll<SVGGElement, Column>('g.group')
      .data(series, (column) => column.key)
      .join((enter) => enter.append('g').attr('class', 'group'))
      .each(function (column) {
        const columnG = select(this);
        const rows = rowsOf(column);
        const path = line<Row>()
          .defined(defined(column))
          .x((d) => scales.x.position(d))
          .y(valueOf(column))
          .curve(CURVES[column.curve as keyof typeof CURVES] ?? curveLinear);
        const isNew = columnG.select(`path.${side}-series`).empty();
        const seriesPath = columnG
          .selectAll<SVGPathElement, Row[]>(`path.${side}-series`)
          .data([lineRows])
          .join((enter) =>
            enter
              .append('path')
              .attr('class', `${side}-series stroke-current ${column.className || ''}`)
              .attr('fill', 'none'),
          )
          .attr('d', path);
        if (duration && isNew) {
          const l = seriesPath.node()?.getTotalLength?.() ?? 0;
          const t = seriesPath.attr('stroke-dasharray', `0,${l}`).transition().duration(duration);
          if (side === 'left') t.ease(easeLinear);
          t.attr('stroke-dasharray', `${l},${l}`).on('end', () => seriesPath.attr('stroke-dasharray', null));
        } else if (!isNew) {
          seriesPath.interrupt().attr('stroke-dasharray', null).attr('stroke-dashoffset', null);
        }
        const marker = column.symbol && column.symbol !== 'none' ? column.symbol : null;
        const y = valueOf(column);
        columnG
          .selectAll(`path.${side}-circles`)
          .data(marker ? rows : [])
          .join('path')
          .attr('d', symbol().type(SHAPES[marker ?? 'circle']).size(column.size || 16))
          .attr('class', `${side}-circles ${column.className} fill-current`)
          .attr('transform', (d) => `translate(${scales.x.position(d)},${y(d)})`);
      });
    labelsG
      .selectAll('text.y-line-labels')
      .data(series.filter((column) => column.label?.show && rowsOf(column).length))
      .join('text')
      .attr('class', (column) => `y-line-labels ${column.label?.className || ''}`)
      .text((column) => column.key)
      .attr('x', plot.right - 10)
      .attr('y', (column) => {
        const rows = rowsOf(column);
        return yScale(rows[rows.length - 1][column.key] as number);
      });
  };
  draw();

  return {
    zoom: draw,
    hover: (state) => {
      guideG.selectAll('*').remove();
      const d = state?.datums[0] as Row | undefined;
      if (!guides || !state || !d) return;
      const values = series.map((column) => toFiniteNumber(d[column.key])).filter(isFiniteNumber);
      const top = values.length ? yScale(max(values) as number) : plot.bottom;
      const guide = (x1: number, x2: number, y1: number, y2: number, dash: string) =>
        guideG
          .append('line')
          .attr('class', 'axis-point-line text-gray-200 stroke-current')
          .attr('x1', x1)
          .attr('x2', x2)
          .attr('y1', y1)
          .attr('y2', y2)
          .style('stroke-dasharray', dash);
      guide(state.px, state.px, Math.min(top, plot.bottom), plot.bottom, '10,7');
      values.forEach((v) => guide(state.px, plot.right, yScale(v), yScale(v), '10,5'));
    },
    tooltipRows: (datums) =>
      (datums as Row[]).flatMap((d) =>
        series
          .filter((column) => toFiniteNumber(d[column.key]) !== undefined || column.unknown === 'zero')
          .map((column) => ({ key: column.key, label: column.key, value: d[column.key], datum: d })),
      ),
  };
};

/**
 * Lines inside a `<ChartFrame>`, on a linear, time or band x (band: at the
 * band centre) and the `yAxis` scale. Cartesian frames only. The frame owns
 * the scales, axes and pointer; see `ChartFrame`.
 *
 * @example
 * ```tsx
 * <ChartFrame id="rev" data={rows} x={{ type: 'band', key: 'month' }}>
 *   <BarChart.Marks y={[{ key: 'revenue' }]} />
 *   <LineChart.Marks y={[{ key: 'margin', className: 'text-amber-500' }]} yAxis="right" />
 * </ChartFrame>
 * ```
 */
export const LineMarks = <TData,>(props: LineMarksProps<TData>) => {
  const side = props.yAxis ?? 'left';
  const series = props.y as Column[];
  const ref = useChartFrame(
    {
      name: 'LineChart.Marks',
      yAxis: side,
      data: props.data,
      supportedScales: SUPPORTED,
      measure: (ctx) => measureLines(series, ctx.data),
      draw: (ctx) => drawLines(series, side, !!props.showGuideLines, ctx),
    },
    props,
  );
  return <g ref={ref} data-layer='line-marks' />;
};

const NEAREST: FrameInternals = { pointer: 'nearest', tooltipOffset: { x: 10, y: 10 } };

/* catalog:start */
/**
 * Plots one or more numeric series against a shared ordered or time axis to
 * show how values move.
 *
 * @remarks
 *
 * **Use when**
 * - The x axis is time or another continuous ordered dimension and the shape
 *   of the movement is the point
 * - Several series must be compared against each other over the same axis
 * - Two measures on different scales need separate left and right axes (set
 *   `axis.location: "right"` on the second series)
 * - Gaps in the data should break the line — missing keys are skipped rather
 *   than zeroed
 *
 * **Avoid when**
 * - The x axis is categorical with no inherent order — use BarChart, since a
 *   line implies continuity that is not there
 * - The split of a total matters as much as the trend — use AreaChart
 * - There are only two or three points per series — use BarChart, where
 *   individual values are easier to read
 * - The data is discrete events or durations rather than a measured value —
 *   use TimeLineChart
 *
 * **Specialised types**
 * - Bump chart — Convert values to ranks with `utils.convertToRanks(data, y,
 *   x)` — it takes the same `y` array and `x` object you pass to the chart —
 *   then set `curve: "bumpX"` and `label: { show: true }` on each series,
 *   and `reverse` so rank 1 sits at the top.
 * - Step chart — Set `curve: "step"` on each series.
 * - Dual-axis line chart — Give the second series `axis: { location: "right"
 *   }` and widen `margin.right`. Label the scales with `yLeftLabel` and
 *   `yRightLabel`.
 * - Time-scaled line chart — Set `x.scalingFunction: "time"` and
 *   `x.time.format` (or `x.time.isISO`) to parse date strings. ISO dates are
 *   read, placed and labelled in UTC by default, so calendar days
 *   (`2025-01-31`) land on the right day in every time zone; set
 *   `x.time.utc: false` for the viewer's local time, or `x.time.utc: true`
 *   to read `x.time.format` strings in UTC.
 *
 * Also called: line graph, multi-line chart, trend line chart.
 *
 * Answers: trend, ranking. Required props: `id`, `data`, `x`, `y`.
 *
 * @example
 * ```tsx
 * <LineChart
 *   id="revenue-trend"
 *   className="w-full h-64"
 *   data={data}
 *   x={{ key: 'month' }}
 *   y={[
 *     { key: 'revenue', className: 'text-blue-500' },
 *     { key: 'forecast', className: 'text-gray-400', curve: 'step' },
 *   ]}
 * />
 * ```
 *
 * @example Bump chart
 * ```tsx
 * import { utils } from '@headless-charts/react';
 *
 * const x = { key: 'year' };
 * const y = [
 *   { key: 'macbook', curve: 'bumpX', label: { show: true } },
 *   { key: 'iphone', curve: 'bumpX', label: { show: true } },
 * ];
 *
 * <LineChart
 *   id="rank-over-time"
 *   className="w-full h-64"
 *   data={utils.convertToRanks(data, y, x)}
 *   x={x}
 *   y={y}
 *   reverse
 *   yLeftLabel="rank"
 * />
 * ```
 *
 * @example Step chart
 * ```tsx
 * <LineChart
 *   id="rate-changes"
 *   className="w-full h-64"
 *   data={data}
 *   x={{ key: 'date' }}
 *   y={[{ key: 'rate', curve: 'step', className: 'text-blue-500' }]}
 * />
 * ```
 *
 * @example Dual-axis line chart
 * ```tsx
 * <LineChart
 *   id="revenue-vs-rate"
 *   className="w-full h-64"
 *   data={data}
 *   margin={{ right: 40 }}
 *   yLeftLabel="Revenue"
 *   yRightLabel="Conversion"
 *   x={{ key: 'month' }}
 *   y={[
 *     { key: 'revenue', className: 'text-green-500' },
 *     { key: 'conversion', className: 'text-blue-500', axis: { location: 'right' } },
 *   ]}
 * />
 * ```
 *
 * @example Time-scaled line chart
 * ```tsx
 * <LineChart
 *   id="daily-signups"
 *   className="w-full h-64"
 *   data={data}
 *   x={{ key: 'date', scalingFunction: 'time', time: { isISO: true } }}
 *   y={[{ key: 'signups', className: 'text-blue-500' }]}
 * />
 * ```
 *
 * @see AreaChart — volume under the curve or composition of a total
 *   matters
 * @see BarChart — few discrete periods, individual values matter more
 *   than the trend
 * @see TimeLineChart — plotting events and durations rather than a
 *   continuous measure
 * @see ScatterPlot — the x axis is a measure rather than time, and points
 *   should not be joined
 * @see SparklineChart — more than ~8 series would overplot; one
 *   comparable row per series
 * @see Bars + line — one series is a volume or count that should be drawn
 *   as bars, not a second line
 */
/* catalog:end */
const LineChart = <TData = any,>({
  data = EMPTY_DATA as TData[],
  id,
  className,
  x,
  y,
  tooltip,
  drawing,
  zooming,
  padding,
  margin,
  referenceLines = DEFAULT_REFERENCE_LINES,
  yLeftLabel,
  yRightLabel,
  style,
  reverse = false,
  showGuideLines = false,
}: LineChartProps<TData>) => {
  const left = y.filter((column) => column.axis?.location !== 'right');
  const right = y.filter((column) => column.axis?.location === 'right');
  // An x axis on top flips the y range (bump charts read rank 1 at the top).
  const xOnTop = x.axis?.location === 'top';
  const xScale: ChartScale =
    x.scalingFunction === 'time'
      ? { type: 'time', key: x.key, time: x.time, start: x.start, end: x.end }
      : { type: 'linear', key: x.key, convert: x.convert, start: x.start, end: x.end };
  // A finite start/end on any series of a side pins that end of its axis.
  const valueScale = (series: SeriesAxisConfig[], flip: boolean): LinearScaleConfig => ({
    type: 'linear',
    start: pinnedStart(series.map((column) => column.start)),
    end: pinnedEnd(series.map((column) => column.end)),
    reverse: flip,
  });
  const yAxis = (side: YSide, series: SeriesAxisConfig[], given?: string) =>
    series.length > 0 && (
      <Axis
        side={side}
        label={given || series.map((column) => column.axis?.label || column.key).join(', ')}
        ticks={min(series, (column) => column.axis?.ticks) || undefined}
        titleAt={xOnTop ? 'bottom' : undefined}
      />
    );

  return (
    <ChartFrameBase
      id={id}
      data={data}
      className={className}
      style={style}
      // LineChart reads an unset side as 0.
      margin={margin ? { ...NO_MARGIN, ...margin } : DEFAULT_MARGIN}
      padding={padding}
      drawing={drawing}
      zooming={zooming}
      tooltip={tooltip}
      x={xScale}
      y={{
        left: left.length ? valueScale(left, reverse !== xOnTop) : undefined,
        right: right.length ? valueScale(right, xOnTop) : undefined,
      }}
      internal={NEAREST}
    >
      <Axis side={xOnTop ? 'top' : 'bottom'} label={x.axis?.label} ticks={x.axis?.ticks} />
      {yAxis('left', left, yLeftLabel)}
      {yAxis('right', right, yRightLabel)}
      {left.length > 0 && <LineMarks y={left} showGuideLines={showGuideLines} />}
      {right.length > 0 && <LineMarks y={right} yAxis='right' showGuideLines={showGuideLines} />}
      {referenceLines.map((ref, i) => (
        <Fragment key={i}>
          {ref.x != null ? <ReferenceLine x={ref.x} className={ref.className} /> : null}
          {ref.yLeft != null ? (
            <ReferenceLine
              y={ref.yLeft}
              label={ref.showText ? `y = ${ref.yLeft}` : undefined}
              className={ref.className}
            />
          ) : null}
          {ref.yRight != null ? <ReferenceLine y={ref.yRight} yAxis='right' className={ref.className} /> : null}
        </Fragment>
      ))}
    </ChartFrameBase>
  );
};

/** Lines for a `<ChartFrame>` composition; see {@link LineMarks}. */
LineChart.Marks = LineMarks;

export default LineChart;
