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
import { extent as d3Extent, max, min, minIndex } from 'd3-array';
import { pointer, select, selectAll } from 'd3-selection';
import { scaleLinear } from 'd3';
import { useCallback, useEffect, useRef, useMemo } from 'react';

import { createTimeScale, makeDateParser } from '@/utils/timeScale';
import { AxisConfig, ChartProps, SeriesAxisConfig, TooltipConfig } from '@/types';
import { chartClassName } from '@/utils';
import { resolveDrawing } from '@/utils/drawing';
import { isFiniteNumber, pinnedEnd, pinnedStart, resolveBound } from '@/utils/domain';
import { tooltipRows } from '@/utils/tooltipRows';
import { easeLinear } from 'd3';
import { zoom } from 'd3-zoom';
import { drawAxis } from '@/hooks/useAxis';
import useChartSize from '@/hooks/useChartSize';

/**
 * Props for LineChart.
 *
 * Performance: the chart redraws whenever `data`, `x`, `y`, `tooltip`,
 * `drawing`, `zooming`, `padding`, `margin` or `referenceLines` change by
 * reference. Hoist these config objects and arrays to module scope or wrap
 * them in `useMemo`; inline literals (e.g. `x={{ key: 'year' }}`) are new on
 * every parent render, so the chart is torn down and redrawn each time, which
 * resets the zoom and replays the drawing animation. `className` and `style`
 * do not trigger a redraw.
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

// Stable defaults: fresh literals each render would change refreshChart's
// identity and redraw the chart on every render.
const EMPTY_DATA: unknown[] = [];
const DEFAULT_DRAWING = {};
const DEFAULT_PADDING = { top: 0, bottom: 0, left: 0, right: 0 };
const DEFAULT_MARGIN = { top: 40, bottom: 40, left: 40, right: 20 };
const DEFAULT_REFERENCE_LINES: NonNullable<LineChartProps['referenceLines']> =
  [];
const DEFAULT_STYLE = {};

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
 */
/* catalog:end */
const LineChart = <TData = any,>({
  data = EMPTY_DATA as TData[],
  id,
  className,
  x,
  y,
  tooltip,
  drawing = DEFAULT_DRAWING,
  zooming,
  padding = DEFAULT_PADDING,
  margin = DEFAULT_MARGIN,
  referenceLines = DEFAULT_REFERENCE_LINES,
  yLeftLabel,
  yRightLabel,
  style = DEFAULT_STYLE,
  reverse = false,
  showGuideLines = false,
}: LineChartProps<TData>) => {
  const { format: xTimeFormat, isISO: xTimeIsISO, utc: xTimeUtc } = x.time ?? {};
  // ISO strings via isoParse, else x.time.format; format strings are read in
  // UTC when x.time.utc is set (#25).
  const parseDate = useMemo(
    () =>
      makeDateParser({
        time: { format: xTimeFormat, isISO: xTimeIsISO, utc: xTimeUtc },
      }),
    [xTimeFormat, xTimeIsISO, xTimeUtc]
  );

  // Redraws when the svg's rendered size changes, including container-driven
  // resizes (#53). null until measured, so the first draw is at the real size.
  const svgRef = useRef<SVGSVGElement>(null);
  const size = useChartSize(svgRef);
  const measured = size !== null;
  const width = size?.width ?? 0;
  const height = size?.height ?? 0;

  const refreshChart = useCallback(() => {
    const shapeMapping = {
      circle: symbolCircle,
      diamond: symbolDiamond,
      triangle: symbolTriangle,
      square: symbolSquare,
      cross: symbolCross,
      star: symbolStar,
      wye: symbolWye,
      default: symbolCircle,
    };

    const curveMapping = {
      rounded: curveCatmullRom,
      step: curveStep,
      line: curveLinear,
      bumpX: curveBumpX,
      default: curveLinear,
    };

    const toDateTime = (d: any): Date => parseDate(d[x.key]) as Date;

    // Present slots only, matching Array#map: sparse holes are skipped.
    const mapPresent = function* <T>(fn: (d: TData, i: number) => T): Generator<T> {
      for (let i = 0; i < data.length; i++) {
        if (i in data) yield fn(data[i], i);
      }
    };

    /**
     *
     * @param {scaleLinear} xFunction
     */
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

    const allLeftY = y.filter((column) => column.axis?.location !== 'right'),
      allRightY = y.filter((column) => column.axis?.location === 'right');
    const svg = select(`#${id}`);
    // Clear svg: stop in-flight transitions, drop listeners bound to the svg
    // itself (tooltip + zoom survive selectAll('*').remove()), then children.
    svg.selectAll('*').interrupt();
    svg.on('.zoom', null).on('mouseover mousemove mouseleave', null);
    svg.selectAll('*').remove();


    // scaleUtc when x.time.utc is on (the default for isISO, #25): UTC ticks
    // and tick labels.
    const xFn =
      x.scalingFunction === 'time' ? createTimeScale(x) : scaleLinear();

    setDefaultXDomain(xFn);
    xFn.range([
      (margin?.left ?? 0) + (padding?.left ?? 0),
      width - (margin?.right ?? 0) - (padding?.right ?? 0),
    ]);

    const g = svg.append('g');

    const { duration } = resolveDrawing(drawing);

    // One extent per series, then min-of-mins / max-of-maxes. A single
    // flattened extent compares mixed types differently (numeric [5, 6]
    // plus string ['10', '2'] must stay [5, 6], not [2, 2]). Holes are
    // skipped, as with Array#map. No rows×series temporary array.
    const combinedYExtent = (
      series: typeof allLeftY,
    ): [number | undefined, number | undefined] => {
      const mins: Array<number | undefined> = [];
      const maxes: Array<number | undefined> = [];
      for (const column of series) {
        const [lo, hi] = d3Extent(
          mapPresent((d) => (d as Record<string, number | string>)[column.key]) as Iterable<number>,
        );
        mins.push(lo);
        maxes.push(hi);
      }
      return [min(mins as number[]), max(maxes as number[])];
    };
    const [leftDataMin, leftDataMax] = combinedYExtent(allLeftY);
    const minLeftYs = resolveBound(
        pinnedStart(allLeftY.map((column) => column.start)),
        leftDataMin
      ),
      maxLeftYs = resolveBound(
        pinnedEnd(allLeftY.map((column) => column.end)),
        leftDataMax
      ),
      minTicksLeft =
        allLeftY.length > 0 &&
        min(allLeftY.map((column: any) => column.axis?.ticks));

    const yRange =
      x.axis?.location === 'top'
        ? [
            (margin?.top ?? 0) + (padding?.top ?? 0),
            height - (margin?.bottom ?? 0) - (padding?.bottom ?? 0),
          ]
        : [
            height - (margin?.bottom ?? 0) - (padding?.bottom ?? 0),
            (margin?.top ?? 0) + (padding?.top ?? 0),
          ];

    const yLeftFn =
      allLeftY.length > 0 &&
      scaleLinear()
        .domain(
          (reverse ? [maxLeftYs, minLeftYs] : [minLeftYs, maxLeftYs]) as [
            number,
            number,
          ],
        )
        .range(yRange);

    // Same rule as the left axis: a finite start/end on any right-axis series
    // pins that end of the right axis (narrowing or widening it).
    const [rightDataMin, rightDataMax] = combinedYExtent(allRightY);
    const minRightYs = resolveBound(
        pinnedStart(allRightY.map((column) => column.start)),
        rightDataMin
      ),
      maxRightYs = resolveBound(
        pinnedEnd(allRightY.map((column) => column.end)),
        rightDataMax
      );

    const yRightFn =
        allRightY.length > 0 &&
        scaleLinear().domain([minRightYs, maxRightYs] as [number, number]).range(yRange),
      minTicksRight =
        allRightY.length > 0 &&
        min(allRightY.map((column: any) => column.axis?.ticks));

    const yLeftLabels =
      allLeftY.length > 0 &&
      allLeftY.map((column: any) => column.axis?.label || column.key);

    const yRightLabels =
      allRightY.length > 0 &&
      allRightY.map((column: any) => column.axis?.label || column.key);

    // Calculate Y-axis label position based on X-axis location
    const yAxisLabelY =
      x.axis?.location === 'top'
        ? height - (margin?.bottom ?? 0) + 20
        : (margin?.top ?? 0) - 15;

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

    // Draw Y-left axis using shared utility
    if (allLeftY.length > 0 && yLeftFn) {
      drawAxis({
        g,
        scale: yLeftFn,
        config: {
          key: allLeftY[0].key,
          axis: {
            location: 'left',
            ticks: minTicksLeft || 5,
          },
        },
        dimensions: { width, height },
        margin,
        padding,
        orientation: 'vertical',
        labelText:
          yLeftLabels && yLeftLabels.length > 0
            ? yLeftLabel || yLeftLabels.join(', ')
            : undefined,
        labelY: yAxisLabelY,
        className: 'axis axis--left-y',
      });
    }

    // Draw Y-right axis using shared utility
    if (allRightY.length > 0 && yRightFn) {
      drawAxis({
        g,
        scale: yRightFn,
        config: {
          key: allRightY[0].key,
          axis: {
            location: 'right',
            ticks: minTicksRight || 5,
          },
        },
        dimensions: { width, height },
        margin,
        padding,
        orientation: 'vertical',
        labelText:
          yRightLabels && yRightLabels.length > 0
            ? yRightLabel || yRightLabels.join(', ')
            : undefined,
        labelY: yAxisLabelY,
        className: 'axis axis--right-y',
      });
    }

    // Per-chart id: clipPath ids are page-global, so a shared 'clip' made
    // every chart on the page use the first chart's rect (#32).
    const clipId = `${id}-plot-clip`;
    svg
      .append('clipPath')
      .attr('id', clipId)
      .append('rect')
      .attr('x', margin?.left ?? 0)
      .attr('y', margin?.top ?? 0)
      .attr('width', width - (margin?.right ?? 0) - (margin?.left ?? 0))
      .attr('height', height - (margin?.bottom ?? 0) - (margin?.top ?? 0));

    const leftG = g
      .append('g')
      .attr('class', 'left-g')
      .attr('clip-path', `url(#${clipId})`);

    const drawLeftSeries = () => {
      leftG
        .selectAll<SVGGElement, (typeof allLeftY)[number]>('g.group')
        .data(allLeftY, (column) => column.key)
        .join((enter) => enter.append('g').attr('class', 'group'))
        .each(function (column) {
          const columnG = select(this);

          const seriesData = data.filter(
            (d: any) =>
              isFiniteNumber(d[column.key]) || column.unknown === 'zero'
          );

          const columnCurve =
            //@ts-ignore
            curveMapping[column.curve] || curveMapping['default'];

          const newLine = line()
            .x((d) => {
              return x.scalingFunction === 'time'
                ? xFn(toDateTime(d))
                : // @ts-ignore
                  xFn(d[x.key]);
            })
            // @ts-ignore
            .y((d) => yLeftFn(d[column.key] || (column.unknown === 'zero' && 0)))
            .curve(columnCurve || curveLinear);

          const isNewPath = columnG.select('path.left-series').empty();
          const seriesPath = columnG
            .selectAll('path.left-series')
            .data([seriesData])
            .join((enter) =>
              enter
                .append('path')
                .attr(
                  'class',
                  `left-series stroke-current ${column.className || ''}`
                )
                .attr('fill', 'none')
                .attr('clip-path', `url(#${clipId})`)
            )
            //@ts-ignore
            .attr('d', newLine);

          columnG
            .selectAll('text.y-line-labels')
            .data(column.label?.show ? [column] : [])
            .join('text')
            .attr('class', `y-line-labels ${column.label?.className || ''}`)
            .text(column.key)
            .attr('x', width - (padding?.right ?? 0) - 10)
            .attr('y', () =>
              // @ts-ignore
              yLeftFn(seriesData[seriesData.length - 1][column.key])
            );

          if (duration && isNewPath) {
            // @ts-ignore
            const l = seriesPath.node().getTotalLength();

            seriesPath
              .attr('stroke-dasharray', `0,${l}`)
              .transition()
              .ease(easeLinear)
              .duration(duration)
              .attr('stroke-dasharray', `${l},${l}`)
              .on('end', () => {
                seriesPath
                  .attr('stroke-dasharray', null)
                  .attr('stroke-dashoffset', null);
              });
          } else if (!isNewPath) {
            seriesPath
              .interrupt()
              .attr('stroke-dasharray', null)
              .attr('stroke-dashoffset', null);
          }

          const leftMarker =
            column.symbol && column.symbol !== 'none' ? column.symbol : null;
          columnG
            .selectAll('path.left-circles')
            .data(leftMarker ? seriesData : [])
            .join('path')
            .attr(
              'd',
              symbol()
                .type(shapeMapping[leftMarker || 'circle'] || symbolCircle)
                .size(column.size || 16)
            )
            .attr('class', `left-circles ${column.className} fill-current`)
            .attr(
              'transform',
              (d: any) =>
                `translate(${
                  x.scalingFunction === 'time'
                    ? xFn(toDateTime(d))
                    : xFn(d[x.key])
                  // @ts-ignore
                },${yLeftFn(
                  d[column.key] || (column.unknown === 'zero' && 0)
                )})`
            );
        });
    };

    const rightG = g
      .append('g')
      .attr('class', 'right-g')
      .attr('clip-path', `url(#${clipId})`);

    const drawRightSeries = () => {
      rightG
        .selectAll<SVGGElement, (typeof allRightY)[number]>('g.group')
        .data(allRightY, (column) => column.key)
        .join((enter) => enter.append('g').attr('class', 'group'))
        .each(function (column) {
          const columnG = select(this);

          const columnCurve =
            //@ts-ignore
            curveMapping[column.curve] || curveMapping['default'];

          const newLine = line()
            .x((d: any) =>
              x.scalingFunction === 'time' ? xFn(toDateTime(d)) : xFn(d[x.key])
            )
            .y((d: any) =>
              // @ts-ignore
              yRightFn(d[column.key] || (column.unknown === 'zero' && 0))
            )
            .curve(columnCurve || curveLinear);

          const seriesData = data.filter(
            (d: any) =>
              isFiniteNumber(d[column.key]) || column.unknown === 'zero'
          );

          const isNewPath = columnG.select('path.right-series').empty();
          const seriesPath = columnG
            .selectAll('path.right-series')
            .data([seriesData])
            .join((enter) =>
              enter
                .append('path')
                .attr(
                  'class',
                  `right-series stroke-current ${column.className || ''}`
                )
                .attr('fill', 'none')
                .attr('clip-path', `url(#${clipId})`)
            )
            // @ts-ignore
            .attr('d', newLine);

          columnG
            .selectAll('text.y-line-labels')
            .data(column.label?.show ? [column] : [])
            .join('text')
            .attr('class', `y-line-labels ${column.label?.className || ''}`)
            .text(column.key)
            .attr(
              'x',
              width - (margin?.right ?? 0) - (padding?.right ?? 0) - 10
            )
            .attr('y', () =>
              // @ts-ignore
              yRightFn(seriesData[seriesData.length - 1][column.key])
            );

          if (duration && isNewPath) {
            // @ts-ignore
            const l = seriesPath.node().getTotalLength();

            seriesPath
              .attr('stroke-dasharray', `0,${l}`)
              .transition()
              .duration(duration)
              .attr('stroke-dasharray', `${l},${l}`)
              .on('end', () => {
                seriesPath
                  .attr('stroke-dasharray', null)
                  .attr('stroke-dashoffset', null);
              });
          } else if (!isNewPath) {
            seriesPath
              .interrupt()
              .attr('stroke-dasharray', null)
              .attr('stroke-dashoffset', null);
          }

          const rightMarker =
            column.symbol && column.symbol !== 'none' ? column.symbol : null;
          columnG
            .selectAll('path.right-circles')
            .data(rightMarker ? seriesData : [])
            .join('path')
            .attr(
              'd',
              symbol()
                .type(shapeMapping[rightMarker || 'circle'] || symbolCircle)
                .size(column.size || 16)
            )
            .attr('class', `right-circles ${column.className} fill-current`)
            .attr(
              'transform',
              (d: any) =>
                `translate(${
                  x.scalingFunction === 'time'
                    ? xFn(toDateTime(d))
                    : xFn(d[x.key])
                  // @ts-ignore
                },${yRightFn(
                  d[column.key] || (column.unknown === 'zero' && 0)
                )})`
            );
        });
    };

    const drawReferenceLines = () => {
      zooming && svg.selectAll('.reference-line').remove();
      referenceLines.map((object) => {
        object.x &&
          //@ts-ignore
          drawVLine({
            x:
              x.scalingFunction === 'time'
                ? xFn(toDateTime({ [x.key]: object.x }))
                : // @ts-ignore
                  xFn(object.x),
            y: margin?.top || 0,
            // @ts-ignore
            className: `${object.className || ''} reference-line`,
          });

        object.yLeft &&
          (function () {
            // @ts-ignore
            drawHLine({
              // @ts-ignore
              y: yLeftFn(object.yLeft),
              x: margin?.left ?? 0,
              className: `stroke-current ${object.className} reference-line`,
              direction: 'right',
            });

            object.showText &&
              g
                .append('text')
                .attr('class', `stroke-current ${object.className}`)
                .attr(
                  'x',
                  (margin?.left ?? 0) + (padding?.left ?? 0) + width - 10
                )
                // @ts-ignore
                .attr('y', yLeftFn(object.yLeft) - 5)
                .attr('font-size', '0.7em')
                .text(`y = ${object.yLeft}`);
          })();

        object.yRight &&
          // @ts-ignore
          drawHLine({
            // @ts-ignore
            y: yRightFn(object.yRight),
            x: margin?.left ?? 0,
            className: `${object.className || ''} reference-line`,
            direction: 'right',
          });
      });
    };

    drawLeftSeries();
    drawRightSeries();
    drawReferenceLines();

    const xValue = (d: any) =>
      x.scalingFunction === 'time' ? xFn(toDateTime(d)) : xFn(d[x.key]);
    // Tooltips

    const tooltipDiv = select('body')
      .append('div')
      .attr('id', `tooltip-${id}`)
      .style('position', 'absolute')
      .style('opacity', '0')
      .attr('class', `tooltip ${(tooltip && tooltip.className) || ''}`);

    tooltip &&
      tooltip.style &&
      Object.entries(tooltip.style).map(([key, value]) =>
        // @ts-ignore
        tooltipDiv.style(key, value)
      );

    function onMouseOverG() {
      tooltip && tooltipDiv.style('opacity', 1);
    }

    function onMouseLeave() {
      svg.selectAll('.axis-point-line').remove();

      tooltip && tooltipDiv.style('opacity', '0').style('-1000px');
    }

    function drawHLine({
      x,
      y,
      direction = 'left',
      className,
      dashed = false,
    }: {
      x: any;
      y: any;
      direction?: 'left' | 'right';
      className?: string;
      dashed: boolean;
    }) {
      const horizontalLine = g
        .append('line')
        .attr('class', className || 'axis-point-line')
        .attr('x1', direction === 'left' ? margin?.left ?? 0 : x)
        .attr('x2', direction === 'left' ? x : width + (margin?.left ?? 0))
        .attr('y1', y)
        .attr('y2', y)
        .attr('clip-path', `url(#${clipId})`)
        .attr('stroke', '#dddddd');
      dashed && horizontalLine.style('stroke-dasharray', '10,5');
    }
    function drawVLine({
      x,
      y,
      className,
      dashed,
    }: {
      x: any;
      y: any;
      className?: 'string';
      dashed: boolean;
    }) {
      const verticalLine = g
        .append('line')
        .attr('class', className || 'axis-point-line')
        .attr('x1', x)
        .attr('x2', x)
        .attr('y1', y)
        .attr('y2', height + (margin?.top ?? 0))
        .attr('stroke', 'currentColor')
        .attr('clip-path', `url(#${clipId})`)
        .style('stroke-width', 1);
      dashed && verticalLine.style('stroke-dasharray', '10,7');
    }

    function onMouseMove(event: MouseEvent) {
      svg.selectAll('.axis-point-line').remove();
      // @ts-ignore
      const [cX] = pointer(event, this);

      const xDistances = data.map((d) => Math.abs(xValue(d) - cX));
      const closestPoint = minIndex(xDistances);
      const dataClosest = data[closestPoint];
      // @ts-ignore
      const dataLeft = allLeftY.map((column) => dataClosest[column.key]);
      // @ts-ignore
      const dataRight = allRightY.map((column) => dataClosest[column.key]);

      if (showGuideLines) {
        drawVLine({
          x: xValue(dataClosest),
          y: min([
            (yLeftFn && yLeftFn(max(dataLeft))) ||
              height - (margin?.bottom || 0),
            (yRightFn && yRightFn(max(dataRight))) ||
              height - (margin?.bottom || 0),
          ]),
          // @ts-ignore
          className: 'axis-point-line text-gray-200 stroke-current',
          dashed: true,
        });

        dataLeft.map(
          (yValue) =>
            isFiniteNumber(yValue) &&
            drawHLine({
              x: xValue(dataClosest),
              // @ts-ignore
              y: yLeftFn(yValue),
              dashed: true,
            })
        );
        dataRight.map(
          (yValue) =>
            isFiniteNumber(yValue) &&
            drawHLine({
              x: xValue(dataClosest),
              // @ts-ignore
              y: yRightFn(yValue),
              direction: 'right',
              dashed: true,
            })
        );
      }

      tooltip && moveTooltip(event, dataClosest);
    }
    // @ts-ignore
    const moveTooltip = (event, row) => {
      const [bX, bY] = pointer(event, select('body'));

      tooltipDiv.style('left', `${bX + 10}px`).style('top', `${bY + 10}px`);
      tooltipDiv.html(
        // @ts-ignore
        tooltip.html
          ? // @ts-ignore
            tooltip.html(row)
          : // @ts-ignore
          tooltip.keys
          ? // @ts-ignore
            tooltipRows(tooltip.keys.map((key) => [key, row[key] || '']))
          : tooltipRows(Object.entries(row))
      );
    };

    tooltip &&
      svg
        .on('mouseover', onMouseOverG)
        .on('mousemove', onMouseMove)
        .on('mouseleave', onMouseLeave);
    //Todo Zoom

    const extent = [
      [margin?.left ?? 0, margin?.top ?? 0],
      [width, height],
    ];

    if (zooming) {
      const zoomFunc = zoom()
        .scaleExtent([1, 4])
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
        drawLeftSeries();
        drawRightSeries();
        drawReferenceLines();
      }
      svg.call(zoomFunc);
    }
  }, [
    width,
    height,
    id,
    data,
    x,
    y,
    tooltip,
    drawing,
    zooming,
    padding,
    margin,
    referenceLines,
    yLeftLabel,
    yRightLabel,
    reverse,
    showGuideLines,
    parseDate,
  ]);

  useEffect(() => {
    if (!measured) return;
    // A style/className size change reaches refreshChart through useChartSize.
    refreshChart();
    // Hold the node: on unmount the cleanup runs after the svg has left the
    // document, so a lookup by id would find nothing to interrupt.
    const svg = select(`#${id}`);
    return () => {
      svg.selectAll('*').interrupt();
      selectAll(`#tooltip-${id}`).remove();
    };
  }, [refreshChart, id, measured]);

  return (
    <svg
      ref={svgRef}
      id={id}
      style={style}
      className={chartClassName(className)}
    />
  );
};

export default LineChart;
