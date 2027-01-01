import { ZoomTransform, zoom } from 'd3-zoom';
import { scaleBand, scaleLinear } from 'd3-scale';
import { select } from 'd3-selection';
import {
  symbol,
  symbolCircle,
  symbolCross,
  symbolDiamond,
  symbolSquare,
  symbolStar,
  symbolTriangle,
  symbolWye,
} from 'd3-shape';
import useTooltip from '@/hooks/useTooltip';
import useAxis from '@/hooks/useAxis';
import useChartSize from '@/hooks/useChartSize';

import {
  AxisConfig,
  ChartProps,
  TooltipConfig,
  ValueAxisConfig,
} from '@/types';
import { useCallback, useEffect, useRef } from 'react';
import { chartClassName } from '@/utils';
import { escapeHtml } from '@/utils/escapeHtml';
import { toFiniteNumber, presentRows, pinnedExtent, isFiniteNumber } from '@/utils/domain';
import { interruptTransitions } from '@/utils/interruptTransitions';
import { transition } from 'd3-transition';
import { twMerge } from 'tailwind-merge';

/** `key` is not read for the range axis — positions come from the range keys */
interface RangePlotXConfig<TData = any> extends ValueAxisConfig<TData> {
  fromKey: Extract<keyof TData, string> | string;
  toKey: Extract<keyof TData, string> | string;
  classNameTail?: string;
  classNameHead?: string;
}

export interface RangePlotProps<TData = any> extends ChartProps<TData> {
  data: TData[];
  y: AxisConfig<TData>;
  x: RangePlotXConfig<TData>;
  size?: number;
  shape?:
    | 'circle'
    | 'diamond'
    | 'triangle'
    | 'square'
    | 'cross'
    | 'star'
    | 'wye';
  tooltip?: TooltipConfig;
}

// Stable defaults: fresh literals each render would change refreshChart's
// identity and redraw the chart on every render.
const EMPTY_DATA: unknown[] = [];
const DEFAULT_Y = { key: 'label' };
const DEFAULT_MARGIN = { top: 40, bottom: 40, left: 40, right: 20 };
const DEFAULT_PADDING = { top: 0, bottom: 0, left: 0, right: 0 };
const DEFAULT_ZOOMING = { enabled: false };

/* catalog:start */
/**
 * A tapered mark per category running from one value to another, where the
 * widening head shows the direction of movement.
 *
 * @remarks
 *
 * **Use when**
 * - A value moved between two states and the direction of that move matters
 * - Comparing before-and-after across categories, e.g. score with and
 *   without a change
 * - The magnitude of change should read at a glance from the shape rather
 *   than from a computed delta
 *
 * **Avoid when**
 * - The two values are an unordered interval with no direction — use
 *   RangePlot
 * - The interval is a quartile summary — use BoxPlot
 * - More than two states are involved — use LineChart with one line per
 *   category
 *
 * Also called: comet chart, change plot, movement plot, slope chart.
 *
 * Answers: range, comparison. Required props: `id`, `data`, `x`, `y`.
 *
 * @example
 * ```tsx
 * <CometPlot
 *   id="score-change"
 *   className="w-full h-56"
 *   data={data}
 *   y={{ key: 'name' }}
 *   x={{ fromKey: 'before', toKey: 'after', className: 'fill-green-800 stroke-green-800' }}
 * />
 * ```
 *
 * @see RangePlot — the interval has no direction
 * @see LineChart — more than two points in the sequence
 * @see SpineChart — contrasting two independent measures rather than a
 *   movement
 * @see BoxPlot — the interval is a quartile summary
 */
/* catalog:end */
const RangePlot = <TData = any,>({
  id,
  className,
  data = EMPTY_DATA as TData[],
  y = DEFAULT_Y,
  x,
  margin = DEFAULT_MARGIN,
  padding = DEFAULT_PADDING,
  size,
  shape = 'circle',
  tooltip = {},
  zooming = DEFAULT_ZOOMING,
  style = {},
}: RangePlotProps<TData>) => {
  const { onMouseLeave, onMouseMove, onMouseOver } = useTooltip({
    id,
    tooltip,
    defaultHtml: (d: any) =>
      `${escapeHtml(`${d[y.key]}`)}: ${escapeHtml(`${d[x.fromKey]}`)} to ${escapeHtml(`${d[x.toKey]}`)}`,
  });
  const { drawAxis } = useAxis();
  // Redraws when the svg's rendered size changes, including container-driven
  // resizes (#53). null until measured, so the first draw is at the real size.
  const svgRef = useRef<SVGSVGElement>(null);
  const chartSize = useChartSize(svgRef);
  const measured = chartSize !== null;
  const width = chartSize?.width ?? 0;
  const height = chartSize?.height ?? 0;

  const refreshChart = useCallback(() => {
    const shapeMapping = {
      circle: symbolCircle,
      diamond: symbolDiamond,
      triangle: symbolTriangle,
      square: symbolSquare,
      cross: symbolCross,
      star: symbolStar,
      wye: symbolWye,
    };
    const svg = select<SVGSVGElement, unknown>(`#${id}`);
    // Clear svg

    svg.selectAll('*').remove();


    const g = svg.append('g');

    const rows = presentRows(data);
    const endpoint = (d: TData, key: string): number | undefined =>
      toFiniteNumber((d as Record<string, unknown>)[key]);

    const bothPinned = isFiniteNumber(x.start) && isFiniteNumber(x.end);
    const xFn = scaleLinear()
      .domain(
        pinnedExtent(
          bothPinned
            ? []
            : [
                rows.map((d) => endpoint(d, String(x.fromKey))),
                rows.map((d) => endpoint(d, String(x.toKey))),
              ],
          (v) => v,
          x.start,
          x.end
        ) as [number, number]
      )
      .range([(margin.left ?? 0), width - (padding.right || 0) - (margin.right ?? 0)]);

    const yFn = scaleBand()
      .domain(rows.map((d: any) => d[y.key]))
      .range([
        (margin.top ?? 0) + (padding.top || 0),
        height - (margin.bottom ?? 0) - (padding.bottom || 0),
      ]);

    drawAxis({
      g,
      scale: yFn,
      config: y,
      dimensions: { width, height },
      margin,
      padding,
      orientation: 'vertical',
      className: 'yAxis axis',
    });

    const { axisG: xAxisG, axis: xAxis } = drawAxis({
      g,
      scale: xFn,
      config: x,
      dimensions: { width, height },
      margin,
      padding,
      orientation: 'horizontal',
      className: 'axis--x axis',
    });

    const clipId = `${id}-plot-clip`;
    svg
      .append('clipPath')
      .attr('id', clipId)
      .append('rect')
      .attr('x', margin.left ?? 0)
      .attr('y', (margin.top ?? 0) - (padding.top || 0) - 10)
      .attr('width', width - (margin.left ?? 0))
      .attr('height', height + (padding.bottom || 0) + 8);

    const dataG = g
      .append('g')
      .attr('class', 'data')
      .attr('clip-path', `url(#${clipId})`);

    const dotRowsG = dataG
      .selectAll('g')
      .data(rows)
      .enter()
      .append('g')
      .on('mouseenter', onMouseOver)
      .on('mousemove', onMouseMove)
      .on('mouseleave', onMouseLeave);

    transition();

    // Only rows with two finite endpoints are drawn.
    const xPosition = (d: TData, key: unknown) =>
      xFn(endpoint(d, String(key)) as number);

    // Both charts describe a pair of values: draw a row only when both
    // endpoints are finite. Keep its group so the row's tooltip still works.
    const completeRowsG = dotRowsG.filter(
      (d) =>
        endpoint(d, String(x.fromKey)) !== undefined &&
        endpoint(d, String(x.toKey)) !== undefined
    );

    // Draw the tails
    completeRowsG
      .append('polyline')
      .attr('clip-path', `url(#${clipId})`)
      .attr('class', (d: any) =>
        twMerge(
          `comet-tail fill-current stroke-0`,
          ((endpoint(d, String(x.fromKey)) as number) >
            (endpoint(d, String(x.toKey)) as number)
            ? x.classNameNegative
            : x.className) || '',
          d.className || '',
          x.classNameTail
        )
      )
      .attr(
        'points',
        (d: any) =>
          `${xPosition(d, x.fromKey)} ${
            (yFn(d[y.key]) || 0) + yFn.bandwidth() / 2
          }, ${xPosition(d, x.fromKey)} ${
            (yFn(d[y.key]) || 0) +
            yFn.bandwidth() / 2 -
            Math.sqrt((size || 100) / 4)
          }, ${xPosition(d, x.fromKey)} ${
            (yFn(d[y.key]) || 0) +
            Math.sqrt((size || 100) / 4) +
            yFn.bandwidth() / 2
          }, ${xPosition(d, x.fromKey)} ${(yFn(d[y.key]) || 0) + yFn.bandwidth() / 2}`
      )
      .transition()
      .duration(1000)
      .attr(
        'points',
        (d: any) =>
          // Draw a triangle From (minX midY) to (maxX midY-Sqrt(size)) to (maxX midY+Sqrt(size) to minX midY) and then close it
          `${xPosition(d, x.fromKey)} ${
            (yFn(d[y.key]) || 0) + yFn.bandwidth() / 2
          }, ${xPosition(d, x.toKey)} ${
            (yFn(d[y.key]) || 0) -
            Math.sqrt((size || 100) / 4) +
            yFn.bandwidth() / 2
          }, ${xPosition(d, x.toKey)} ${
            (yFn(d[y.key]) || 0) +
            Math.sqrt((size || 100) / 4) +
            yFn.bandwidth() / 2
          }, ${xPosition(d, x.fromKey)} ${(yFn(d[y.key]) || 0) + yFn.bandwidth() / 2}`
      );

    // Draw the head
    completeRowsG
      .append('path')
      .attr('class', (d: any) =>
        twMerge(
          `fill-current end-dots stroke-current stroke-0`,
          ((endpoint(d, String(x.fromKey)) as number) >
            (endpoint(d, String(x.toKey)) as number)
            ? x.classNameNegative
            : x.className) || '',
          d.className || '',
          x.classNameHead || ''
        )
      )
      .attr('d', () => symbol(shapeMapping[shape], size || 100)())
      .attr(
        'transform',
        (d: any) =>
          `translate(${xPosition(d, x.fromKey)},${
            (yFn(d[y.key]) || 0) + yFn.bandwidth() / 2
          })`
      )
      .transition()
      .duration(1000)
      .attr(
        'transform',
        (d: any) =>
          `translate(${xPosition(d, x.toKey)},${
            (yFn(d[y.key]) || 0) + yFn.bandwidth() / 2
          })`
      );

    if (zooming?.enabled) {
      const zoomed = ({ transform }: { transform: ZoomTransform }) => {
        // transform g across only x axis
        dotRowsG.attr(
          'transform',
          `translate(${transform.x},0)scale(${transform.k},1)`
        );
        xAxisG.call(xAxis.scale(transform.rescaleX(xFn)));
      };

      const zoomFn = zoom<SVGSVGElement, unknown>()
        .scaleExtent([zooming.min || 0.9, zooming.max || 2])
        .translateExtent([
          [0, 0],
          [width, height],
        ])
        .on('zoom', zoomed);

      svg.call(zoomFn);
    }
  }, [
    width,
    height,
    data,
    id,
    margin,
    padding,
    shape,
    size,
    x,
    y,
    zooming,
    onMouseLeave,
    onMouseMove,
    onMouseOver,
    drawAxis,
  ]);

  useEffect(() => {
    if (!measured) return;
    // A style/className size change reaches refreshChart through useChartSize.
    refreshChart();
    // Hold the node: on unmount the cleanup runs after the svg has left the
    // document, so a lookup by id would find nothing to interrupt.
    const svg = select(`#${id}`).node();
    return () => {
      interruptTransitions(svg);
    };
  }, [data, refreshChart, id, measured]);

  return (
    <svg
      ref={svgRef}
      id={id}
      style={style}
      className={chartClassName(className)}
    />
  );
};

export default RangePlot;
