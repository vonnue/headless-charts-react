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
import { isFiniteNumber, niceDomain, pinnedEnd, pinnedStart } from '@/utils/domain';
import { resolveDrawing } from '@/utils/drawing';
import { createTimeScale, isUtcTime, makeDateParser } from '@/utils/timeScale';
import { tooltipRows } from '@/utils/tooltipRows';
import useTooltip from '@/hooks/useTooltip';
import { area, line } from 'd3-shape';
import { chartClassName } from '@/utils';
import { twMerge } from 'tailwind-merge';
import { zoom } from 'd3-zoom';
import * as d3 from 'd3';
import { drawAxis } from '@/hooks/useAxis';
import useChartSize from '@/hooks/useChartSize';

/**
 * Props for AreaChart.
 *
 * Performance: the chart redraws whenever `data`, `x`, `y`, `stacking`,
 * `bands`, `drawing`, `padding`, `margin` or `zooming` change by reference. Hoist these config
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
const AreaChart = <TData = any,>({
  data = EMPTY_DATA as TData[],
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
}: AreaChartProps<TData>) => {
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
      ]);
    },
  });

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

    svg
      .append('clipPath')
      .attr('id', 'clip')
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
      return (
        (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) &&
        Number.isFinite(Number(v))
      );
    };

    const xFn =
      x.scalingFunction === 'time' ? createTimeScale(x) : scaleLinear();

    // Present slots only, matching Array#map: sparse holes are skipped.
    const mapPresent = function* <T>(fn: (d: TData, i: number) => T): Generator<T> {
      for (let i = 0; i < data.length; i++) {
        if (i in data) yield fn(data[i], i);
      }
    };

    const setDefaultXDomain = (xFunction: any) => {
      const startPinned = isFiniteNumber(x.start);
      const endPinned = isFiniteNumber(x.end);
      // When both ends are pinned, skip the data walk so x.convert is not called.
      let dataStart;
      let dataEnd;
      if (!startPinned || !endPinned) {
        [dataStart, dataEnd] =
          x.scalingFunction === 'time'
            ? d3Extent(mapPresent((d) => toDateTime(d)))
            : d3Extent(
                mapPresent((d) => {
                  if (!isValidX(d)) return undefined;
                  return x.convert
                    ? x.convert(d)
                    : Number((d as Record<string, unknown>)[x.key]);
                })
              );
      }
      xFunction.domain([
        startPinned ? x.start : dataStart,
        endPinned ? x.end : dataEnd,
      ]);
    };

    setDefaultXDomain(xFn);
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
    const { duration, delay } = resolveDrawing(drawing);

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
              for (const value of mapPresent((d) =>
                finiteValue((d as Record<string, unknown>)[column.key])
              )) {
                if (value !== undefined) yield value;
              }
            })()
          );
        }

        for (const band of bands) {
          pushExtent(
            (function* () {
              for (let i = 0; i < data.length; i++) {
                if (!(i in data)) continue;
                const row = data[i] as Record<string, unknown>;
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
    } else {
      const stackerFn = stack().keys(y.map((column) => column.key));

      stacking?.type === '100%' && stackerFn.offset(stackOffsetExpand);

      stacking?.type === 'streamgraph' &&
        stackerFn.offset(stackOffsetWiggle).order(stackOrderInsideOut);

      stacking?.type === 'diverging' &&
        stackerFn.offset(stackOffsetDiverging).order(stackOrderReverse);

      dataStacked = stackerFn(data as Iterable<{ [key: string]: number }>);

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

      const drawableBands = bands.filter((band) => {
        for (let i = 0; i < data.length; i++) {
          if (i in data && isValidBandPoint(data[i], band)) return true;
        }
        return false;
      });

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
          .attr('clip-path', 'url(#clip)')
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
          .attr('clip-path', 'url(#clip)');
      };

      redraw();

      if (duration) {
        const revealId = `${id}-fan-reveal`;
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

      const presentRows = Array.from(mapPresent((d) => d)).filter(isValidX);
      const bisectFan = d3
        .bisector((d: TData) =>
          x.scalingFunction === 'time'
            ? toDateTime(d).getTime()
            : Number((d as Record<string, unknown>)[x.key])
        )
        .left;

      const closestFanDatum = (event: MouseEvent): TData | undefined => {
        if (presentRows.length === 0) return undefined;
        const [mouseX] = d3.pointer(event);
        const x0 = xFn.invert(mouseX);
        const i = bisectFan(presentRows, x0, 1);
        const d0 = presentRows[Math.max(0, i - 1)];
        const d1 = presentRows[Math.min(presentRows.length - 1, i)];
        if (d0 == null) return d1;
        if (d1 == null) return d0;
        const x0n = Number(x0);
        const t0 =
          x.scalingFunction === 'time'
            ? toDateTime(d0).getTime()
            : Number((d0 as Record<string, unknown>)[x.key]);
        const t1 =
          x.scalingFunction === 'time'
            ? toDateTime(d1).getTime()
            : Number((d1 as Record<string, unknown>)[x.key]);
        return x0n - t0 > t1 - x0n ? d1 : d0;
      };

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
          const closest = closestFanDatum(event);
          if (closest !== undefined) {
            tooltipHandlers.current.onMouseOver(event, closest);
          }
        })
        .on('mouseleave', () => tooltipHandlers.current.onMouseLeave());
    } else {
      const areaFn = area()
        .x((d: any) =>
          x.scalingFunction === 'time'
            ? xFn(toDateTime(d.data))
            : xFn(d.data[x.key])
        )
        .y0((d: any) => yFn(d[0]))
        .y1((d: any) => yFn(d[1]));

      const areaG = g.append('g').attr('class', 'area');

      redraw = () => {
        areaG
          .selectAll('path')
          .data(dataStacked!)
          .join('path')
          // @ts-ignore
          .attr('d', areaFn)
          .attr('class', (d: any, i) =>
            twMerge(
              'fill-current stroke-1 [fill-opacity:50%]',
              y[i].className,
              d?.className || ''
            )
          )
          .attr('clip-path', 'url(#clip)')
          .on('mousemove', (event: MouseEvent) => {
            const [mouseX] = d3.pointer(event);
            const x0 = xFn.invert(mouseX);

            // Find closest data point
            const bisect = d3.bisector((d: any) =>
              x.scalingFunction === 'time'
                ? toDateTime(d).getTime()
                : Number(d[x.key])
            ).left;

            const i = bisect(data, x0, 1);
            const d0 = data[i - 1];
            const d1 = data[i];
            const closestData =
              Number(x0) -
                (x.scalingFunction === 'time'
                  ? toDateTime(d0).getTime()
                  : Number((d0 as any)[x.key])) >
              (x.scalingFunction === 'time'
                ? toDateTime(d1).getTime()
                : Number((d1 as any)[x.key])) -
                Number(x0)
                ? d1
                : d0;

            tooltipHandlers.current.onMouseOver(event, closestData);
          })
          .on('mouseenter', (event: MouseEvent) => {
            tooltipHandlers.current.onMouseOver(event, data[0]);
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
  }, [width, height, id, data, x, y, stacking, bands, drawing, padding, margin, zooming, parseDate]);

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
