import { extent as d3Extent, max, min } from 'd3-array';
import { scaleLinear } from 'd3';
import { select } from 'd3-selection';
import {
  stack,
  stackOffsetDiverging,
  stackOffsetExpand,
  stackOffsetWiggle,
  stackOrderInsideOut,
  stackOrderReverse,
} from 'd3';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import {
  AxisConfig,
  ChartProps,
  SeriesAxisConfig,
  TooltipConfig,
} from '@/types';
import { timeFormat, utcFormat } from 'd3-time-format';
import { isFiniteNumber, toFiniteNumber, niceDomain, presentRows as compactRows, pinnedEnd, pinnedExtent, pinnedStart } from '@/utils/domain';
import { resolveDrawing } from '@/utils/drawing';
import { createTimeScale, isUtcTime, makeDateParser } from '@/utils/timeScale';
import { tooltipRows } from '@/utils/tooltipRows';
import useTooltip from '@/hooks/useTooltip';
import { area, line, type SeriesPoint } from 'd3-shape';
import { chartClassName } from '@/utils';
import { twMerge } from 'tailwind-merge';
import { zoom } from 'd3-zoom';
import * as d3 from 'd3';
import { drawAxis } from '@/hooks/useAxis';
import useChartSize from '@/hooks/useChartSize';
import { warnOnceInDev } from '@/utils/devEnvironment';
import {
  resolveSurplusBaseline,
  segmentLinePath,
  signRunPaths,
  splitSegments,
  splitSignRuns,
  type AreaSurplusDeficitConfig,
  type SurplusPoint,
} from './surplusDeficit';

export type {
  AreaSurplusDeficitBaseline,
  AreaSurplusDeficitConfig,
} from './surplusDeficit';

/**
 * Props for AreaChart.
 *
 * Performance: the chart redraws whenever `data`, `x`, `y`, `stacking`,
 * `bands`, `surplusDeficit`, `drawing`, `padding`, `margin` or `zooming`
 * change by reference. Hoist these config
 * objects and arrays to module scope or wrap them in `useMemo`; inline
 * literals (e.g. `x={{ key: 'year' }}`) are new on every parent render, so the
 * chart is torn down and redrawn each time, which resets the zoom. `className`,
 * `style` and the tooltip callbacks do not trigger a redraw.
 */
/**
 * One forecast / uncertainty band on an AreaChart fan chart.
 *
 * Bands are painted in array order: the first entry is the outermost
 * (drawn first, underneath), and later entries sit on top. Put the
 * widest interval first (for example 90%, then 50%) so the inner band
 * stays visible. Every band shares the chart's `x` and is drawn under
 * the central series line (`y`).
 *
 * A point is skipped when either edge is missing or non-finite, or when
 * `low > high`. A band with no valid points is not drawn.
 */
export interface AreaBandConfig {
  /** Data key for the lower edge of the band. */
  low: string;
  /** Data key for the upper edge of the band. */
  high: string;
  /** CSS class for the band fill, typically a `text-*` colour. */
  className?: string;
  /**
   * Label used in the default tooltip (for example `"90%"`). Falls back
   * to `` `${low}–${high}` `` when omitted.
   */
  label?: string;
}

export interface AreaChartProps<TData = any> extends ChartProps<TData> {
  data: TData[];
  id: string;
  className?: string;
  x: AxisConfig<TData>;
  y: Array<SeriesAxisConfig<TData>>;
  stacking?: {
    type?: 'normal' | '100%' | 'streamgraph' | 'diverging';
  };
  /**
   * Forecast / uncertainty bands around the central series (`y`). When
   * this array is present and non-empty, AreaChart draws a fan chart:
   * each entry is a `low`–`high` area that shares `x`, painted in array
   * order (outermost first), with every `y` series drawn as a line on
   * top. `stacking` is ignored in this mode. Omit the prop, or pass an
   * empty array, for the usual stacked-area behaviour.
   */
  bands?: AreaBandConfig[];
  /**
   * Surplus/deficit mode. `true` fills each `y` series against 0; an object
   * configures the baseline (a number, or `{ key }` for another series) and
   * the colours. The area between each series and the reference is filled
   * in `positiveClassName` where the series is above the reference and in
   * `negativeClassName` where it is below, split where the lines cross.
   * Series are drawn as lines at their raw values: stacking is turned off,
   * and a `stacking` prop passed alongside logs a dev warning. When `bands`
   * is a non-empty array it wins, with a dev warning. `false`, `undefined`
   * or `null` leaves the chart as it is.
   */
  surplusDeficit?: boolean | AreaSurplusDeficitConfig;

  padding?: {
    top?: number;
    right?: number;
    bottom?: number;
    left?: number;
  };
  tooltip?: TooltipConfig;
  zooming?: {
    enabled: boolean;
    min?: number;
    max?: number;
  };
}

// Stable defaults: fresh literals each render would change refreshChart's
// identity and redraw the chart on every render.
const EMPTY_DATA: unknown[] = [];
const DEFAULT_STACKING: AreaChartProps['stacking'] = { type: 'normal' };
const DEFAULT_PADDING = { top: 0, right: 0, bottom: 0, left: 0 };
const DEFAULT_MARGIN = { top: 20, right: 20, bottom: 20, left: 40 };
const DEFAULT_STYLE = {};

/* catalog:start */
/**
 * Plots series as filled bands over a shared axis, showing a trend and the
 * composition of a total at the same time.
 *
 * @remarks
 *
 * **Use when**
 * - Both the overall trend and each series’ share of it need to be visible
 *   at once
 * - Series are stacked parts of a meaningful total, e.g. revenue by product
 *   line
 * - Relative share matters more than absolute values — set `stacking.type:
 *   "100%"`
 * - A single series should read as volume or magnitude rather than a bare
 *   line
 *
 * **Avoid when**
 * - Series need to be compared precisely against each other — stacked bands
 *   make all but the bottom one hard to read; use LineChart
 * - Series can be negative and would overlap confusingly — use LineChart, or
 *   `stacking.type: "diverging"`
 * - The x axis is categorical rather than continuous — use BarChart with
 *   `stacking`
 * - There is a single series and no notion of a total — use LineChart
 *
 * **Specialised types**
 * - Streamgraph — Set `stacking={{ type: "streamgraph" }}`. Bands are
 *   ordered inside-out and offset by wiggle.
 * - 100% stacked area chart — Set `stacking={{ type: "100%" }}`. The y axis
 *   becomes 0–100% of the period total.
 * - Diverging area chart — Set `stacking={{ type: "diverging" }}`. Series
 *   order is reversed so positive and negative stacks mirror each other.
 * - Fan chart — Set `bands` to an array of `{ low, high, className?, label?
 *   }`, outermost first. The central series in `y` is drawn as a line on top
 *   of the bands. Stacking is ignored.
 * - Surplus/deficit filled line — Set `surplusDeficit` (baseline 0),
 *   `surplusDeficit={{ baseline: 50 }}` for a fixed baseline, or
 *   `surplusDeficit={{ baseline: { key: "plan" } }}` to compare with another
 *   series. Stacking is turned off and series are drawn at their raw values.
 * - Time-scaled area chart — Set `x.scalingFunction: "time"` with
 *   `x.time.format`, or `x.time.isISO` for ISO strings. ISO dates are read,
 *   placed and labelled in UTC by default, so calendar days (`2025-01-31`)
 *   land on the right day in every time zone; set `x.time.utc: false` for
 *   the viewer's local time, or `x.time.utc: true` to read `x.time.format`
 *   strings in UTC.
 *
 * Also called: area graph, stacked area chart, mountain chart.
 *
 * Answers: trend, composition. Required props: `id`, `data`, `x`, `y`.
 *
 * @example
 * ```tsx
 * <AreaChart
 *   id="revenue-by-product"
 *   className="w-full h-64"
 *   data={data}
 *   x={{ key: 'year' }}
 *   y={[
 *     { key: 'iphone', className: 'text-purple-900' },
 *     { key: 'macbook', className: 'text-purple-700' },
 *     { key: 'ipad', className: 'text-purple-500' },
 *   ]}
 * />
 * ```
 *
 * @example Streamgraph
 * ```tsx
 * <AreaChart
 *   id="genre-streamgraph"
 *   className="w-full h-64"
 *   data={data}
 *   x={{ key: 'year' }}
 *   y={[
 *     { key: 'iphone', className: 'text-purple-900' },
 *     { key: 'macbook', className: 'text-purple-700' },
 *     { key: 'ipad', className: 'text-purple-500' },
 *   ]}
 *   stacking={{ type: 'streamgraph' }}
 * />
 * ```
 *
 * @example 100% stacked area chart
 * ```tsx
 * <AreaChart
 *   id="market-share"
 *   className="w-full h-64"
 *   data={data}
 *   x={{ key: 'year' }}
 *   y={[
 *     { key: 'iphone', className: 'text-purple-900' },
 *     { key: 'macbook', className: 'text-purple-700' },
 *   ]}
 *   stacking={{ type: '100%' }}
 * />
 * ```
 *
 * @example Diverging area chart
 * ```tsx
 * <AreaChart
 *   id="flows"
 *   className="w-full h-64"
 *   data={data}
 *   x={{ key: 'year' }}
 *   y={[
 *     { key: 'inflow', className: 'text-green-700' },
 *     { key: 'outflow', className: 'text-red-700' },
 *   ]}
 *   stacking={{ type: 'diverging' }}
 * />
 * ```
 *
 * @example Fan chart
 * ```tsx
 * <AreaChart
 *   id="forecast-fan"
 *   className="w-full h-64"
 *   data={data}
 *   x={{ key: 'year' }}
 *   y={[{ key: 'median', className: 'text-blue-800' }]}
 *   bands={[
 *     { low: 'p05', high: 'p95', className: 'text-blue-200', label: '90%' },
 *     { low: 'p25', high: 'p75', className: 'text-blue-400', label: '50%' },
 *   ]}
 * />
 * ```
 *
 * @example Surplus/deficit filled line
 * ```tsx
 * <AreaChart
 *   id="actual-vs-plan"
 *   className="w-full h-64"
 *   data={data}
 *   x={{ key: 'month' }}
 *   y={[{ key: 'actual', className: 'text-blue-800' }]}
 *   surplusDeficit={{ baseline: { key: 'plan' } }}
 * />
 * ```
 *
 * @example Time-scaled area chart
 * ```tsx
 * <AreaChart
 *   id="daily-volume"
 *   className="w-full h-64"
 *   data={data}
 *   x={{ key: 'date', scalingFunction: 'time', time: { isISO: true } }}
 *   y={[{ key: 'volume', className: 'text-blue-500' }]}
 * />
 * ```
 *
 * @see LineChart — series must be compared precisely, or there is no
 *   meaningful total
 * @see BarChart — the x axis is categorical rather than continuous
 *   (`stacking`)
 * @see PieChart — showing composition at one point in time only
 */
/* catalog:end */
const AreaChart = <TData = any,>(props: AreaChartProps<TData>) => {
  const { data = EMPTY_DATA as TData[],
  id,
  className,
  x,
  y,
  stacking = DEFAULT_STACKING,
  bands,
  tooltip,
  drawing,

  padding = DEFAULT_PADDING,
  margin = DEFAULT_MARGIN,
  zooming,
  style = DEFAULT_STYLE,
  surplusDeficit,
} = props;
  // Detected on the props object: the default above hides whether the caller passed it.
  const stackingPassed = 'stacking' in props;
  const d3Format = x.time?.format || '%Y-%m-%d';
  const { isISO: xTimeIsISO, utc: xTimeUtc } = x.time ?? {};
  // In UTC when x.time.utc is on (the default for isISO, #25), else local.
  const xUtc = isUtcTime({ time: { isISO: xTimeIsISO, utc: xTimeUtc } });
  const formatDate = useMemo(
    () => (xUtc ? utcFormat : timeFormat)(d3Format),
    [d3Format, xUtc]
  );
  // ISO strings via isoParse, else x.time.format (in UTC when xUtc).
  const parseDate = useMemo(
    () =>
      makeDateParser({
        time: { format: d3Format, isISO: xTimeIsISO, utc: xTimeUtc },
      }),
    [d3Format, xTimeIsISO, xTimeUtc]
  );

  const isFanBands = Array.isArray(bands) && bands.length > 0;
  const surplusConfig: AreaSurplusDeficitConfig | undefined =
    !isFanBands &&
    (surplusDeficit === true ||
      (typeof surplusDeficit === 'object' && surplusDeficit !== null))
      ? surplusDeficit === true
        ? {}
        : surplusDeficit
      : undefined;
  const surplusOn = surplusConfig !== undefined;

  const { onMouseOver, onMouseLeave } = useTooltip({
    id,
    tooltip,
    defaultHtml: (d: any) => {
      const xValue =
        x.scalingFunction === 'time'
          ? formatDate(parseDate(d[x.key]) as Date)
          : d[x.key];
      const bandRows =
        bands?.map((band) => {
          const lo = d?.[band.low];
          const hi = d?.[band.high];
          if (!isFiniteNumber(lo) || !isFiniteNumber(hi) || lo > hi) {
            return false as const;
          }
          return [band.label ?? `${band.low}–${band.high}`, `${lo}–${hi}`] as const;
        }) ?? [];
      return tooltipRows([
        `${xValue}`,
        ...y.map((column) => [column.key, d[column.key]] as const),
        ...bandRows,
        ...surplusTooltipRows(d),
      ]);
    },
  });

  // Extra default-tooltip rows in surplus/deficit mode (spec §5).
  const surplusTooltipRows = (
    d: TData
  ): Array<readonly [string, unknown] | false> => {
    if (!surplusOn || d == null) return [];
    const reference = resolveSurplusBaseline(surplusConfig.baseline, String(id));
    const row = d as Record<string, unknown>;
    if (reference.kind === 'number') {
      // Baseline 0: the difference equals the series value, so nothing is added.
      if (reference.value === 0) return [];
      const v = y.length === 1 ? row[y[0].key] : undefined;
      return [
        ['baseline', reference.value],
        y.length === 1 && isFiniteNumber(v) && ['difference', v - reference.value],
      ];
    }
    const compared = y.filter((column) => column.key !== reference.key);
    const refValue = row[reference.key];
    const v = compared.length === 1 ? row[compared[0].key] : undefined;
    return [
      !y.some((column) => column.key === reference.key) && [
        reference.key,
        refValue,
      ],
      compared.length === 1 &&
        isFiniteNumber(v) &&
        isFiniteNumber(refValue) && ['difference', v - refValue],
    ];
  };

  // The D3 listeners call the latest handlers through this ref, so the
  // handlers (new each render) don't need to be refreshChart deps. Declared
  // before the draw effect so it is current when that effect runs.
  const tooltipHandlers = useRef({ onMouseOver, onMouseLeave });
  useEffect(() => {
    tooltipHandlers.current = { onMouseOver, onMouseLeave };
  });

  // Redraws when the svg's rendered size changes, including container-driven
  // resizes (#53). null until measured, so the first draw is at the real size.
  const svgRef = useRef<SVGSVGElement>(null);
  const size = useChartSize(svgRef);
  const measured = size !== null;
  const width = size?.width ?? 0;
  const height = size?.height ?? 0;

  const refreshChart = useCallback(() => {
    const svg = select(`#${id}`);
    // Clear svg; zoom listeners live on the svg and survive the remove().
    svg.on('.zoom', null);
    svg.selectAll('*').interrupt().remove();


    const g = svg.append('g');

    const chartId = String(id).replace(/[^A-Za-z0-9_-]+/g, '_');
    const clipId = `${chartId}-clip`;
    svg
      .append('clipPath')
      .attr('id', clipId)
      .append('rect')
      .attr('x', margin?.left ?? 0)
      .attr('y', (margin?.top ?? 0) - (padding?.top ?? 0))
      .attr(
        'width',
        width -
          (padding?.right ?? 0) -
          (margin?.right ?? 0) -
          (margin?.left ?? 0)
      )
      .attr('height', height - (margin?.top ?? 0) - (margin?.bottom ?? 0));

    const toDateTime = (d: any): Date => parseDate(d[x.key]) as Date;

    // Valid x for drawing and hover: a readable date on a time axis, or a
    // finite number otherwise. Invalid / malformed values break the segment
    // and are left out of the hover index, so paths stay finite and
    // bisector never calls getTime() on null.
    const isValidX = (d: TData | undefined): d is TData => {
      if (d == null) return false;
      if (x.scalingFunction === 'time') {
        const date = parseDate((d as Record<string, unknown>)[x.key]);
        return date instanceof Date && Number.isFinite(date.getTime());
      }
      const v = (d as Record<string, unknown>)[x.key];
      return toFiniteNumber(v) !== undefined;
    };

    const xFn =
      x.scalingFunction === 'time' ? createTimeScale(x) : scaleLinear();

    // Shared pinned extent (#148): holes skipped, rows walked only when an
    // end is unpinned (so x.convert is not called when both ends are pinned).
    const isTime = x.scalingFunction === 'time';
    xFn.domain(
      pinnedExtent(
        [data],
        (d: TData) => {
          if (d == null) return undefined;
          if (isTime) return toDateTime(d);
          if (!isValidX(d)) return undefined;
          return x.convert
            ? x.convert(d)
            : Number((d as Record<string, unknown>)[x.key]);
        },
        x.start,
        x.end
      ) as [number, number]
    );
    xFn.range([
      (margin?.left ?? 0) + (padding?.left ?? 0),
      width - (margin?.right ?? 0) - (padding?.right ?? 0),
    ]);

    // Draw X-axis using shared utility
    const { axisG: xAxisG, axis: xAxis } = drawAxis({
      g,
      scale: xFn,
      config: {
        ...x,
        axis: {
          ...x.axis,
          location: x.axis?.location || 'bottom',
          ticks: x.axis?.ticks || 5,
        },
      },
      dimensions: { width, height },
      margin,
      padding,
      orientation: 'horizontal',
      className: 'axis--x axis',
    });

    const isFan = Array.isArray(bands) && bands.length > 0;
    const surplusRequested =
      surplusDeficit === true ||
      (typeof surplusDeficit === 'object' && surplusDeficit !== null);
    const warn = (suffix: string, message: string) =>
      warnOnceInDev(
        `AreaChart#${id}:surplus-${suffix}`,
        `[headless-charts] AreaChart#${id}: ${message}`
      );
    if (surplusRequested && isFan) {
      warn(
        'bands',
        'bands and surplusDeficit cannot be combined; drawing the fan chart and ignoring surplusDeficit.'
      );
    }
    // `bands` wins over `surplusDeficit`, as it wins over `stacking`.
    const isSurplus = surplusRequested && !isFan;
    if (isSurplus && stackingPassed) {
      warn(
        'stacking',
        'surplusDeficit ignores stacking; series are drawn at their raw values.'
      );
    }
    const presentRows =
      isFan || isSurplus
        ? data.filter(isValidX)
        : [];
    // Default (stacked) mode: sparse holes and null / undefined rows are
    // skipped, as in fan and surplus/deficit mode, so stacking and the hover
    // bisector never read fields of a missing row.
    const stackedRows = isFan || isSurplus ? data : compactRows(data);
    const { duration, delay } = resolveDrawing(drawing);

    const xValue = (d: TData) =>
      x.scalingFunction === 'time'
        ? toDateTime(d).getTime()
        : Number((d as Record<string, unknown>)[x.key]);
    const bisectX = d3.bisector(xValue).left;

    // Clamp to existing rows so bisector.left returning rows.length
    // (pointer past the last x, e.g. a pinned x.end) cannot read undefined.
    const closestDatum = (
      rows: readonly TData[],
      event: MouseEvent
    ): TData | undefined => {
      if (rows.length === 0) return undefined;
      const [mouseX] = d3.pointer(event);
      const x0 = xFn.invert(mouseX);
      const i = bisectX(rows, x0, 1);
      const d0 = rows[Math.max(0, i - 1)];
      const d1 = rows[Math.min(rows.length - 1, i)];
      if (d0 == null) return d1;
      if (d1 == null) return d0;
      const x0n = Number(x0);
      return x0n - xValue(d0) > xValue(d1) - x0n ? d1 : d0;
    };

    const finiteValue = (value: unknown): number | undefined =>
      isFiniteNumber(value) ? value : undefined;

    const isValidBandPoint = (
      d: TData | undefined,
      band: AreaBandConfig
    ): boolean => {
      if (d == null) return false;
      const row = d as Record<string, unknown>;
      const lo = finiteValue(row[band.low]);
      const hi = finiteValue(row[band.high]);
      return isValidX(d) && lo !== undefined && hi !== undefined && lo <= hi;
    };

    const yRange = [
      height - (margin?.bottom ?? 0) - (padding?.bottom ?? 0),
      (margin?.top ?? 0) + (padding?.top ?? 0),
    ];

    let yDomain: [number, number];
    let dataStacked: ReturnType<ReturnType<typeof stack>> | undefined;

    // Surplus/deficit geometry, in data space; projected on each redraw.
    type SurplusSeries = { key: string; className?: string };
    const surplus = (() => {
      if (!isSurplus) return undefined;
      const config = surplusDeficit === true ? {} : surplusDeficit;
      const reference = resolveSurplusBaseline(config.baseline, String(id));
      const refKey = reference.kind === 'series' ? reference.key : undefined;
      const value = (d: TData, key: string) =>
        finiteValue((d as Record<string, unknown>)[key]);
      // Present slots in data order, including rows with invalid x (segment breaks).
      const rows = data.filter(() => true);
      const compared: SurplusSeries[] = y.filter((c) => c.key !== refKey);
      const refEntry = refKey === undefined ? undefined : y.find((c) => c.key === refKey);
      const lines: SurplusSeries[] =
        refKey !== undefined && refEntry === undefined
          ? [...y, { key: refKey }]
          : [...y];

      if (refKey !== undefined) {
        if (y.length > 0 && compared.length === 0) {
          warn(
            `only-reference:${refKey}`,
            `surplusDeficit baseline series "${refKey}" is the only series in y; there is nothing to compare it with.`
          );
        } else if (
          compared.length > 0 &&
          !presentRows.some((d) => value(d, refKey) !== undefined)
        ) {
          warn(
            `no-reference:${refKey}`,
            `surplusDeficit baseline series "${refKey}" has no finite values; nothing is filled.`
          );
        }
      }

      const refAt = (d: TData): number | undefined =>
        reference.kind === 'number' ? reference.value : value(d, reference.key);
      const lineValid = (key: string) => (d: TData) =>
        isValidX(d) && value(d, key) !== undefined;

      const fills = compared.map((column) => {
        const segments = splitSegments(
          rows,
          (d) => lineValid(column.key)(d) && refAt(d) !== undefined,
          xValue
        );
        const positive: SurplusPoint[][] = [];
        const negative: SurplusPoint[][] = [];
        for (const segment of segments) {
          const runs = splitSignRuns(
            segment.map((d) => ({
              x: xValue(d),
              v: value(d, column.key) as number,
              r: refAt(d) as number,
            }))
          );
          positive.push(...runs.positive);
          negative.push(...runs.negative);
        }
        return { key: column.key, positive, negative };
      });

      const seriesLines = lines.map((column) => ({
        key: column.key,
        className: column.className,
        segments: splitSegments(rows, lineValid(column.key), xValue).map(
          (segment) =>
            segment.map((d) => ({
              x: xValue(d),
              v: value(d, column.key) as number,
            }))
        ),
      }));

      return { config, reference, fills, seriesLines };
    })();

    if (isFan) {
      const yStartPin = pinnedStart(y.map((column) => column.start));
      const yEndPin = pinnedEnd(y.map((column) => column.end));
      const bothPinned = yStartPin !== undefined && yEndPin !== undefined;

      let dataMin = 0;
      let dataMax = 0;
      // When both ends are pinned, skip the data walk (same as setDefaultXDomain).
      if (!bothPinned) {
        const mins: number[] = [];
        const maxes: number[] = [];
        const pushExtent = (values: Iterable<number>) => {
          const [lo, hi] = d3Extent(values);
          if (isFiniteNumber(lo)) mins.push(lo);
          if (isFiniteNumber(hi)) maxes.push(hi);
        };

        for (const column of y) {
          pushExtent(
            (function* () {
              for (const d of presentRows) {
                const value = finiteValue((d as Record<string, unknown>)[column.key]);
                if (value !== undefined) yield value;
              }
            })()
          );
        }

        for (const band of bands) {
          pushExtent(
            (function* () {
              for (const d of presentRows) {
                const row = d as Record<string, unknown>;
                const lo = finiteValue(row[band.low]);
                const hi = finiteValue(row[band.high]);
                if (lo === undefined || hi === undefined || lo > hi) continue;
                yield lo;
                yield hi;
              }
            })()
          );
        }

        dataMin = mins.length ? (min(mins) ?? 0) : 0;
        dataMax = maxes.length ? (max(maxes) ?? 0) : 0;
      }

      yDomain = niceDomain(
        bothPinned ? yStartPin : dataMin,
        bothPinned ? yEndPin : dataMax,
        { start: yStartPin, end: yEndPin }
      );
    } else if (surplus) {
      const yStartPin = pinnedStart(y.map((column) => column.start));
      const yEndPin = pinnedEnd(y.map((column) => column.end));
      const bothPinned = yStartPin !== undefined && yEndPin !== undefined;

      let dataMin = 0;
      let dataMax = 0;
      if (!bothPinned) {
        const values: number[] = [];
        const keys = y.map((column) => column.key);
        if (
          surplus.reference.kind === 'series' &&
          !keys.includes(surplus.reference.key)
        ) {
          keys.push(surplus.reference.key);
        }
        for (const d of presentRows) {
          for (const key of keys) {
            const v = finiteValue((d as Record<string, unknown>)[key]);
            if (v !== undefined) values.push(v);
          }
        }
        if (surplus.reference.kind === 'number') {
          values.push(surplus.reference.value);
        }
        dataMin = min(values) ?? 0;
        dataMax = max(values) ?? 0;
      }

      yDomain = niceDomain(
        bothPinned ? yStartPin : dataMin,
        bothPinned ? yEndPin : dataMax,
        { start: yStartPin, end: yEndPin }
      );
    } else {
      const stackerFn = stack()
        .keys(y.map((column) => column.key))
        // A missing value contributes nothing to the stack or the y domain;
        // its point is omitted from that series' path below (#169).
        .value((d, key) => toFiniteNumber(d[key]) ?? 0);

      stacking?.type === '100%' && stackerFn.offset(stackOffsetExpand);

      stacking?.type === 'streamgraph' &&
        stackerFn.offset(stackOffsetWiggle).order(stackOrderInsideOut);

      stacking?.type === 'diverging' &&
        stackerFn.offset(stackOffsetDiverging).order(stackOrderReverse);

      dataStacked = stackerFn(stackedRows as Iterable<{ [key: string]: number }>);

      // @ts-ignore
      yDomain = [
        min(dataStacked, (d) => min(d, (d) => d[0])) ?? 0,
        max(dataStacked, (d) => max(d, (d) => d[1])) ?? 0,
      ];
    }

    const yFn = scaleLinear().domain(yDomain).range(yRange);

    // Get combined Y-axis label from series
    const yLabels = y
      .map((column) => column.axis?.label)
      .filter(Boolean)
      .join(', ');

    // Draw Y-axis using shared utility. y={[]} is legal; skip the axis
    // rather than reading y[0].
    if (y.length > 0) {
      drawAxis({
        g,
        scale: yFn,
        config: {
          key: y[0].key,
          axis: {
            location: 'left',
            ticks: y[0].axis?.ticks || 5,
          },
        },
        dimensions: { width, height },
        margin,
        padding,
        orientation: 'vertical',
        labelText: yLabels || undefined,
        className: 'axis--y axis',
      });
    }

    const xPos = (d: TData) =>
      x.scalingFunction === 'time'
        ? xFn(toDateTime(d))
        : xFn((d as Record<string, number>)[x.key]);

    let redraw: () => void;

    if (isFan) {
      const fanG = g.append('g').attr('class', 'fan');
      const bandG = fanG.append('g').attr('class', 'bands');
      const seriesG = fanG.append('g').attr('class', 'series');

      const drawableBands = bands.filter((band) =>
        presentRows.some((d) => isValidBandPoint(d, band))
      );

      redraw = () => {
        bandG
          .selectAll('path')
          .data(drawableBands)
          .join('path')
          .attr('d', (band) => {
            const bandArea = area<TData>()
              .x((d) => xPos(d))
              .y0((d) => yFn(finiteValue((d as Record<string, unknown>)[band.low]) as number))
              .y1((d) => yFn(finiteValue((d as Record<string, unknown>)[band.high]) as number))
              .defined((d) => isValidBandPoint(d, band));
            return bandArea(data) ?? null;
          })
          .attr('class', (band) =>
            twMerge('fill-current stroke-none [fill-opacity:35%]', band.className)
          )
          .attr('clip-path', `url(#${clipId})`)
          .attr('data-label', (band) => band.label ?? `${band.low}–${band.high}`);

        seriesG
          .selectAll('path')
          .data(y)
          .join('path')
          .attr('class', (column) =>
            twMerge('series-line stroke-current fill-none', column.className)
          )
          .attr('d', (column) => {
            const seriesLine = line<TData>()
              .x((d) => xPos(d))
              .y((d) => yFn(finiteValue((d as Record<string, unknown>)[column.key]) as number))
              .defined(
                (d) =>
                  isValidX(d) &&
                  finiteValue((d as Record<string, unknown>)[column.key]) !==
                    undefined
              );
            return seriesLine(data) ?? null;
          })
          .attr('clip-path', `url(#${clipId})`);
      };

      redraw();

      if (duration) {
        const revealId = `${chartId}-fan-reveal`;
        const xLeft = (margin?.left ?? 0) + (padding?.left ?? 0);
        const xRight = width - (margin?.right ?? 0) - (padding?.right ?? 0);
        g.append('clipPath')
          .attr('id', revealId)
          .append('rect')
          .attr('x', xLeft)
          .attr('y', 0)
          .attr('width', 0)
          .attr('height', height)
          .transition()
          .delay(delay)
          .duration(duration)
          .attr('width', Math.max(0, xRight - xLeft));
        fanG.attr('clip-path', `url(#${revealId})`);
      }

      g.append('rect')
        .attr('class', 'fan-hover')
        .attr('x', margin?.left ?? 0)
        .attr('y', margin?.top ?? 0)
        .attr(
          'width',
          Math.max(0, width - (margin?.left ?? 0) - (margin?.right ?? 0))
        )
        .attr(
          'height',
          Math.max(0, height - (margin?.top ?? 0) - (margin?.bottom ?? 0))
        )
        .attr('fill', 'transparent')
        .attr('pointer-events', 'all')
        .on('mousemove', (event: MouseEvent) => {
          const closest = closestDatum(presentRows, event);
          if (closest !== undefined) {
            tooltipHandlers.current.onMouseOver(event, closest);
          }
        })
        .on('mouseleave', () => tooltipHandlers.current.onMouseLeave());
    } else if (surplus) {
      const sdG = g.append('g').attr('class', 'surplus-deficit');
      const fillsG = sdG.append('g').attr('class', 'fills');
      const seriesG = sdG.append('g').attr('class', 'series');
      const { config, reference } = surplus;
      const px = (xv: number) =>
        x.scalingFunction === 'time' ? xFn(new Date(xv)) : xFn(xv);
      const py = (v: number) => yFn(v);
      const clip = `url(#${clipId})`;

      const fillGroups = fillsG
        .selectAll<SVGGElement, (typeof surplus.fills)[number]>('g.fill')
        .data(surplus.fills)
        .join('g')
        .attr('class', 'fill')
        .attr('data-series', (f) => f.key);

      redraw = () => {
        for (const [sign, runsKey, base, colour] of [
          [
            'surplus',
            'positive',
            'surplus fill-current stroke-none [fill-opacity:50%]',
            config.positiveClassName ?? 'text-green-600',
          ],
          [
            'deficit',
            'negative',
            'deficit fill-current stroke-none [fill-opacity:50%]',
            config.negativeClassName ?? 'text-red-600',
          ],
        ] as const) {
          fillGroups
            .selectAll<SVGPathElement, unknown>(`path.${sign}`)
            .data((f) => (f[runsKey].length > 0 ? [f] : []))
            .join('path')
            .attr('class', twMerge(base, colour))
            .attr('d', (f) => signRunPaths(f[runsKey], px, py))
            .attr('clip-path', clip);
        }

        if (reference.kind === 'number' && config.showBaseline !== false) {
          const [xLeft, xRight] = xFn.range();
          sdG
            .selectAll<SVGLineElement, number>('line.baseline')
            .data([reference.value])
            .join('line')
            .attr(
              'class',
              twMerge(
                'baseline stroke-current fill-none',
                config.baselineClassName ?? 'text-gray-500'
              )
            )
            .attr('stroke-dasharray', '4 3')
            .attr('stroke-width', 1)
            .attr('x1', xLeft)
            .attr('x2', xRight)
            .attr('y1', yFn(reference.value))
            .attr('y2', yFn(reference.value))
            .attr('clip-path', clip);
        }
        // Keep DOM order: fills, baseline, series lines.
        sdG.node()?.appendChild(seriesG.node()!);

        seriesG
          .selectAll<SVGPathElement, (typeof surplus.seriesLines)[number]>('path')
          .data(surplus.seriesLines)
          .join('path')
          .attr('class', (sline) =>
            twMerge('series-line stroke-current fill-none', sline.className)
          )
          .attr('data-series', (sline) => sline.key)
          .attr('d', (sline) =>
            segmentLinePath(
              sline.segments,
              (p) => px(p.x),
              (p) => py(p.v)
            ) || null
          )
          .attr('clip-path', clip);
      };
      redraw();

      g.append('rect')
        .attr('class', 'surplus-deficit-hover')
        .attr('x', margin?.left ?? 0)
        .attr('y', margin?.top ?? 0)
        .attr(
          'width',
          Math.max(0, width - (margin?.left ?? 0) - (margin?.right ?? 0))
        )
        .attr(
          'height',
          Math.max(0, height - (margin?.top ?? 0) - (margin?.bottom ?? 0))
        )
        .attr('fill', 'transparent')
        .attr('pointer-events', 'all')
        .on('mousemove', (event: MouseEvent) => {
          const closest = closestDatum(presentRows, event);
          if (closest !== undefined) {
            tooltipHandlers.current.onMouseOver(event, closest);
          }
        })
        .on('mouseleave', () => tooltipHandlers.current.onMouseLeave());
    } else {
      const areaFn = area<SeriesPoint<TData>>()
        .x((d) =>
          x.scalingFunction === 'time'
            ? xFn(toDateTime(d.data))
            : xFn((d.data as unknown as Record<string, number>)[x.key])
        )
        .y0((d) => yFn(d[0]))
        .y1((d) => yFn(d[1]))
        .defined((d) => isValidX(d.data));

      const areaG = g.append('g').attr('class', 'area');
      // Joining across a missing value is only safe for one ordinary series:
      // stacked layers count the missing value as zero, so the band must
      // shrink to zero height there to avoid overlapping its neighbours.
      const bridgeMissing =
        y.length === 1 &&
        stacking?.type !== '100%' &&
        stacking?.type !== 'diverging';

      redraw = () => {
        areaG
          .selectAll('path')
          .data(dataStacked!)
          .join('path')
          .attr('d', (series) => {
            const points = series as SeriesPoint<TData>[];
            if (!bridgeMissing) return areaFn(points);
            // As in LineChart, omit invalid values and join the neighbouring
            // valid points. null keeps its existing meaning of zero here.
            const key = series.key;
            return areaFn(
              points.filter((point) => {
                const v = (point.data as Record<string, unknown>)[String(key)];
                return toFiniteNumber(v) !== undefined || v === null;
              })
            );
          })
          .attr('class', (d: any, i) =>
            twMerge(
              'fill-current stroke-1 [fill-opacity:50%]',
              y[i].className,
              d?.className || ''
            )
          )
          .attr('clip-path', `url(#${clipId})`)
          .on('mousemove', (event: MouseEvent) => {
            const closest = closestDatum(stackedRows, event);
            if (closest !== undefined) {
              tooltipHandlers.current.onMouseOver(event, closest);
            }
          })
          .on('mouseenter', (event: MouseEvent) => {
            if (stackedRows[0] != null) {
              tooltipHandlers.current.onMouseOver(event, stackedRows[0]);
            }
          })
          .on('mouseleave', () => tooltipHandlers.current.onMouseLeave());
      };
      redraw();
    }

    const extent = [
      [margin?.left ?? 0, margin?.top ?? 0],
      [width, height],
    ];

    if (zooming?.enabled) {
      const zoomFunc = zoom()
        .scaleExtent([zooming?.min || 1, zooming?.max || 1.2])
        // @ts-ignore
        .extent(extent)
        // @ts-ignore
        .translateExtent(extent)
        .on('zoom', zoomed);

      function zoomed(event: MouseEvent) {
        xFn.range(
          [
            (margin?.left ?? 0) + (padding?.left ?? 0),
            width - (margin?.right ?? 0) - (padding?.right ?? 0),
          ].map(
            // @ts-ignore
            (d: any) => event.transform.applyX(d)
          )
        );
        xAxisG.call(xAxis);
        redraw();
      }
      svg.call(zoomFunc);
    }
  }, [width, height, id, data, x, y, stacking, bands, surplusDeficit, drawing, padding, margin, zooming, parseDate, stackingPassed]);

  useEffect(() => {
    if (!measured) return;
    // A style/className size change reaches refreshChart through useChartSize.
    refreshChart();
  }, [refreshChart, id, measured]);

  return (
    <svg
      ref={svgRef}
      data-testid={id}
      id={id}
      style={style}
      className={chartClassName(className)}
    />
  );
};

export default AreaChart;
