import { max, min } from 'd3-array';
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
import { useCallback, useEffect, useRef } from 'react';
import useTooltip from '@/hooks/useTooltip';
import useAxis from '@/hooks/useAxis';
import useChartSize from '@/hooks/useChartSize';

import {
  AxisConfig,
  ChartProps,
  TooltipConfig,
  ValueAxisConfig,
} from '@/types';
import { chartClassName } from '@/utils';
import { escapeHtml } from '@/utils/escapeHtml';
import { toFiniteNumber, presentRows, resolveBound } from '@/utils/domain';
import { interruptTransitions } from '@/utils/interruptTransitions';
import { transition } from 'd3-transition';
import { zoom } from 'd3-zoom';

/** `key` is not read for the range axis — positions come from the range keys */
interface RangePlotXConfig<TData = any> extends ValueAxisConfig<TData> {
  minKey: Extract<keyof TData, string> | string;
  maxKey: Extract<keyof TData, string> | string;
}

export interface RangePlotProps<TData = any> extends ChartProps<TData> {
  data: TData[];
  classNameData?: string;
  shape: 'circle';
  y: AxisConfig<TData>;
  x: RangePlotXConfig<TData>;
  tooltip?: TooltipConfig;
}

// Stable defaults: fresh literals each render would change refreshChart's
// identity and redraw the chart on every render.
const EMPTY_DATA: unknown[] = [];
const DEFAULT_Y = { key: 'label', axis: { location: 'left' as const } };
const DEFAULT_MARGIN = { top: 40, bottom: 40, left: 40, right: 20 };
const DEFAULT_PADDING = { top: 0, bottom: 0, left: 0, right: 0 };

/* catalog:start */
/**
 * A dumbbell per category: two endpoints joined by a bar, showing the interval
 * between a low and a high value.
 *
 * @remarks
 *
 * **Use when**
 * - Each category has a low and a high value and the gap between them is the
 *   message
 * - Comparing spans across categories, e.g. min and max temperature per city
 * - Showing a before-and-after pair where direction does not need emphasis
 * - A box plot would overstate the statistical rigour of the data
 *
 * **Avoid when**
 * - Direction of movement matters — use CometPlot, whose tapered tail shows
 *   which way the value moved
 * - The interval is a statistical summary with quartiles — use BoxPlot
 * - Only one value per category exists — use LollipopChart
 * - The endpoints are times rather than numbers — use TimeLineChart
 *
 * Also called: dumbbell chart, dumbbell plot, barbell chart, dot plot, DNA chart, range chart.
 *
 * Answers: range, comparison. Required props: `id`, `data`, `x`, `y`, `shape`.
 *
 * @example
 * ```tsx
 * <RangePlot
 *   id="temp-range"
 *   className="w-full h-64"
 *   data={data}
 *   shape="circle"
 *   y={{ key: 'label', axis: { location: 'left' } }}
 *   x={{ minKey: 'minTemp', maxKey: 'maxTemp', start: 0, end: 100 }}
 * />
 * ```
 *
 * @see CometPlot — the direction of movement between the two values
 *   matters
 * @see BoxPlot — the interval is a quartile summary
 * @see LollipopChart — there is a single value per category
 * @see TimeLineChart — the endpoints are times rather than numbers
 */
/* catalog:end */
const RangePlot = <TData = any,>({
  id,
  className,
  data = EMPTY_DATA as TData[],
  classNameData,
  y = DEFAULT_Y,
  x,
  margin = DEFAULT_MARGIN,
  padding = DEFAULT_PADDING,
  shape = 'circle',
  tooltip = {},
  zooming,
  style = {},
}: RangePlotProps<TData>) => {
  const { onMouseOver, onMouseMove, onMouseLeave } = useTooltip({
    id,
    tooltip,
    defaultHtml: (d: any) =>
      `${escapeHtml(`${d[y.key]}`)}: ${escapeHtml(`${d[x.minKey]}`)} to ${escapeHtml(`${d[x.maxKey]}`)}`,
  });
  const { drawAxis } = useAxis();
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
    };
    const svg = select(`#${id}`);
    // Clear svg

    svg.selectAll('*').remove();


    const g = svg.append('g');

    const rows = presentRows(data);
    const endpoint = (d: TData, key: string): number | undefined =>
      toFiniteNumber((d as Record<string, unknown>)[key]);

    const xFn = scaleLinear()
      /* eslint-disable */
      .domain([
        resolveBound(
          x.start,
          min(Array.from(rows, (d) => endpoint(d, String(x.minKey))), (v) => v ?? null) as number
        ),
        resolveBound(
          x.end,
          max(Array.from(rows, (d) => endpoint(d, String(x.maxKey))), (v) => v ?? null) as number
        ),
      ])
      // @ts-ignore
      .range([(margin.left ?? 0), width - (padding.right ?? 0) - (margin.right ?? 0)]);

    const yFn = scaleBand()
      // @ts-ignore
      .domain(rows.map((d) => d[y.key]))
      .range([
        // @ts-ignore
        (margin.top ?? 0) + (padding.top ?? 0),
        // @ts-ignore
        height - (margin.bottom ?? 0) - (padding.bottom ?? 0),
      ]);

    const clipId = `${id}-plot-clip`;
    svg
      .append('clipPath')
      .attr('id', clipId)
      .append('rect')
      .attr('x', margin.left ?? 0)
      // @ts-ignore
      .attr('y', (margin.top ?? 0) - (padding.top ?? 0) - 10)
      .attr('width', width)
      // @ts-ignore
      .attr('height', height + (padding.bottom ?? 0) + 8);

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
        endpoint(d, String(x.minKey)) !== undefined &&
        endpoint(d, String(x.maxKey)) !== undefined
    );

    completeRowsG
      .append('line')
      .attr('clip-path', `url(#${clipId})`)
      // @ts-ignore
      .attr('x1', (d) => xPosition(d, x.minKey))
      // @ts-ignore
      .attr('x2', (d) => xPosition(d, x.minKey))
      // @ts-ignore
      .attr('y1', (d) => yFn(d[y.key]) + yFn.bandwidth() / 2)
      // @ts-ignore
      .attr('y2', (d) => yFn(d[y.key]) + yFn.bandwidth() / 2)
      .attr('class', `dot-plot-line stroke-current ${classNameData || ``}`)
      .transition()
      .duration(1000)
      // @ts-ignore
      .attr('x2', (d) => xPosition(d, x.maxKey));

    completeRowsG
      .append('path')
      .attr('class', `start-dots fill-current ${classNameData || ''} `)
      .attr('d', () => symbol(shapeMapping[shape], 100)())
      .attr(
        'transform',
        (d) =>
          // @ts-ignore
          `translate(${xPosition(d, x.minKey)},${
            // @ts-ignore
            yFn(d[y.key]) + yFn.bandwidth() / 2
          })`
      );

    completeRowsG
      .append('path')
      .attr('class', `end-dots fill-current ${classNameData || ''} `)
      .attr('d', () => symbol(shapeMapping[shape], 100)())
      .attr(
        'transform',
        (d) =>
          // @ts-ignore
          `translate(${xPosition(d, x.minKey)},${
            // @ts-ignore
            yFn(d[y.key]) + yFn.bandwidth() / 2
          })`
      )
      .transition()
      .duration(1000)
      .attr(
        'transform',
        (d) =>
          // @ts-ignore
          `translate(${xPosition(d, x.maxKey)},${
            // @ts-ignore
            yFn(d[y.key]) + yFn.bandwidth() / 2
          })`
      );

    const redraw = () => {
      svg.selectAll('.dot-plot-line')
        // @ts-ignore
        .attr('x1', (d) => xPosition(d, x.minKey))
        // @ts-ignore
        .attr('x2', (d) => xPosition(d, x.maxKey));

      svg.selectAll('.start-dots').attr(
        'transform',
        (d) =>
          // @ts-ignore
          `translate(${xPosition(d, x.minKey)},${
            // @ts-ignore
            yFn(d[y.key]) + yFn.bandwidth() / 2
          })`
      );
      svg.selectAll('.end-dots').attr(
        'transform',
        (d) =>
          // @ts-ignore
          `translate(${xPosition(d, x.maxKey)},${
            // @ts-ignore
            yFn(d[y.key]) + yFn.bandwidth() / 2
          })`
      );
    };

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

    if (zooming) {
      const extent = [
        [margin.left, margin.top ?? 0],
        [width, height],
      ];

      const zoomFunc = zoom()
        .scaleExtent([1, 4])
        // @ts-ignore
        .extent(extent)
        // @ts-ignore
        .translateExtent(extent)
        .on('zoom', zoomed);

      // @ts-ignore
      function zoomed(event) {
        xFn.range(
          // @ts-ignore
          [margin.left, width - (padding.right ?? 0) - (margin.right ?? 0)].map(
            (d) => event.transform.applyX(d)
          )
        );
        xAxisG.call(xAxis);
        redraw();
      }
      /* eslint-enable */
      svg.call(zoomFunc);
    }
  }, [
    width,
    height,
    classNameData,
    data,
    id,
    margin,
    padding,
    shape,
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
