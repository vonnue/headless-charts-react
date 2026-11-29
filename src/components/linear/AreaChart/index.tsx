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
import { isFiniteNumber } from '@/utils/domain';
import { createTimeScale, isUtcTime, makeDateParser } from '@/utils/timeScale';
import { tooltipRows } from '@/utils/tooltipRows';
import useTooltip from '@/hooks/useTooltip';
import { area } from 'd3-shape';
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
 * `padding`, `margin` or `zooming` change by reference. Hoist these config
 * objects and arrays to module scope or wrap them in `useMemo`; inline
 * literals (e.g. `x={{ key: 'year' }}`) are new on every parent render, so the
 * chart is torn down and redrawn each time, which resets the zoom. `className`,
 * `style` and the tooltip callbacks do not trigger a redraw.
 */
export interface AreaChartProps<TData = any> extends ChartProps<TData> {
  data: TData[];
  id: string;
  className?: string;
  x: AxisConfig<TData>;
  y: Array<SeriesAxisConfig<TData>>;
  stacking?: {
    type?: 'normal' | '100%' | 'streamgraph' | 'diverging';
  };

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
  tooltip,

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
      return tooltipRows([
        `${xValue}`,
        ...y.map((column) => [column.key, d[column.key]] as const),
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
    svg.selectAll('*').remove();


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
                mapPresent((d) =>
                  // @ts-ignore
                  x.convert ? x.convert(d) : d[x.key]
                )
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

    const stackerFn = stack().keys(y.map((column) => column.key));

    stacking?.type === '100%' && stackerFn.offset(stackOffsetExpand);

    stacking?.type === 'streamgraph' &&
      stackerFn.offset(stackOffsetWiggle).order(stackOrderInsideOut);

    stacking?.type === 'diverging' &&
      stackerFn.offset(stackOffsetDiverging).order(stackOrderReverse);

    const dataStacked = stackerFn(data as Iterable<{ [key: string]: number }>);

    const yFn = scaleLinear()
      // @ts-ignore
      .domain([
        min(dataStacked, (d) => min(d, (d) => d[0])) ?? 0,
        max(dataStacked, (d) => max(d, (d) => d[1])) ?? 0,
      ])
      .range([
        height - (margin?.bottom ?? 0) - (padding?.bottom ?? 0),
        (margin?.top ?? 0) + (padding?.top ?? 0),
      ]);

    // Get combined Y-axis label from series
    const yLabels = y
      .map((column) => column.axis?.label)
      .filter(Boolean)
      .join(', ');

    // Draw Y-axis using shared utility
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

    const areaFn = area()
      .x((d: any) =>
        x.scalingFunction === 'time'
          ? xFn(toDateTime(d.data))
          : xFn(d.data[x.key])
      )
      .y0((d: any) => yFn(d[0]))
      .y1((d: any) => yFn(d[1]));

    const areaG = g.append('g').attr('class', 'area');

    const redraw = () => {
      areaG
        .selectAll('path')
        .data(dataStacked)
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
  }, [width, height, id, data, x, y, stacking, padding, margin, zooming, parseDate]);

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
