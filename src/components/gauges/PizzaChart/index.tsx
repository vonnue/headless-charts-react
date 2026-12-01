/* eslint-disable @typescript-eslint/ban-ts-comment */

import { arc, interpolateNumber, pie, scaleLinear, transition } from 'd3';
import { select } from 'd3-selection';
import { useCallback, useEffect, useRef } from 'react';
import useTooltip from '@/hooks/useTooltip';
import useChartSize from '@/hooks/useChartSize';

import { GaugeProps } from '@/types';
import { chartClassName } from '@/utils';
import { escapeHtml } from '@/utils/escapeHtml';
import { interruptTransitions } from '@/utils/interruptTransitions';
import { resolveDrawing } from '@/utils/drawing';
import { twMerge } from 'tailwind-merge';

export interface PizzaChartProps<TData = any> extends Omit<GaugeProps<TData>, 'data'> {
  data: TData;
  max?: number;
  min?: number;
  paddingAngle?: number;
  cornerRadius?: number;
  metrics: {
    key: Extract<keyof TData, string> | string;
    className?: string;
    classNameBackground?: string;
  }[];
}

// Stable defaults: fresh literals each render would change refreshChart's
// identity and redraw the chart on every render.
const DEFAULT_DATA = {};
const DEFAULT_MARGIN = { top: 20, bottom: 20, left: 20, right: 20 };
const DEFAULT_METRICS: PizzaChartProps['metrics'] = [];

/* catalog:start */
/**
 * Equal-angle radial slices, one per metric, each extending from the centre in
 * proportion to its value.
 *
 * @remarks
 *
 * **Use when**
 * - One entity is being profiled across several metrics that share a scale
 * - The overall silhouette matters more than reading individual values
 * - Slices have a natural order, so the shape is comparable between renders
 *
 * **Avoid when**
 * - Several entities need comparing — a pizza shows one; use RadarChart,
 *   which overlays many
 * - The metrics are parts of one whole — use PieChart, where angle encodes
 *   share
 * - A true hierarchical sunburst is needed — PizzaChart is a flat profile;
 *   use SunburstChart
 * - Precise values matter — radius is read poorly; use BarChart
 * - Each metric has its own target rather than a shared max — use RingGauge
 *
 * Also called: radial bar chart, polar bar chart, sunburst-style profile.
 *
 * Answers: profile, progress. Required props: `id`, `data`, `metrics`.
 *
 * @example
 * ```tsx
 * <PizzaChart
 *   id="quality-profile"
 *   className="w-full h-64"
 *   data={record}
 *   max={100}
 *   metrics={[
 *     { key: 'metric1', className: 'fill-purple-900' },
 *     { key: 'metric2', className: 'fill-purple-700' },
 *     { key: 'metric3', className: 'fill-purple-500' },
 *   ]}
 * />
 * ```
 *
 * @see RadarChart — several entities must be compared across the same
 *   metrics
 * @see RingGauge — each metric has its own target
 * @see PieChart — the values are parts of one whole
 * @see SunburstChart — a hierarchical part-to-whole, not a single-entity
 *   profile
 * @see BarChart — values must be read precisely
 */
/* catalog:end */
const PizzaChart = <TData = any,>({
  data = DEFAULT_DATA as TData,
  className,
  id,
  margin = DEFAULT_MARGIN,
  max = 1,
  min = 0,
  drawing = undefined,
  paddingAngle = 2,
  cornerRadius = 0,
  metrics = DEFAULT_METRICS,
  tooltip,
  style = {},
}: PizzaChartProps<TData>) => {
  const { onMouseOver, onMouseMove, onMouseLeave } = useTooltip({
    id,
    tooltip,
    defaultHtml: (d: any) =>
      `<div class="text-gray-800">${escapeHtml(`${metrics[d.index].key}`)} = ${escapeHtml(
        `${(data as any)[metrics[d.index].key]}`
      )}</div>`,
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

    svg.selectAll('*').remove();


    const chartArea = [
      width - (margin.left ?? 0) - (margin.right ?? 0),
      height - (margin.top ?? 0) - (margin.bottom ?? 0),
    ];

    const maxRadius =
      Math.min(
        width - (margin.left ?? 0) - (margin.right ?? 0),
        height - (margin.top ?? 0) - (margin.bottom ?? 0)
      ) / 2;

    const g = svg
      .append('g')
      .attr(
        'transform',
        `translate(${(margin.left ?? 0) + chartArea[0] / 2},${
          (margin.top ?? 0) + chartArea[1] / 2
        })`
      );

    const radiusScale = scaleLinear().domain([min, max]).range([0, maxRadius]);
    const { duration, delay } = resolveDrawing(drawing);

    const pieFn = pie();

    // console.log(pieFn(metrics.map((d: any) => 1)));

    const outsideCircles = g.append('g');

    outsideCircles
      .selectAll('path')
      .data(pieFn(metrics.map(() => 1)))
      .enter()
      .append('path')
      .attr('d', (d: any) =>
        arc()
          .innerRadius(0)
          .outerRadius(maxRadius)
          .padAngle((paddingAngle / 360) * (2 * Math.PI))
          .cornerRadius(cornerRadius)(d)
      )
      .attr('class', (d: any) =>
        twMerge('fill-gray-200', metrics[d.index].classNameBackground)
      )
      .on('mouseenter', onMouseOver)
      .on('mousemove', onMouseMove)
      .on('mouseleave', onMouseLeave);

    const pathG = g.append('g');
    const arcs = pathG
      .selectAll('path')
      .data(pieFn(metrics.map(() => 1)))
      .join('path')
      .attr('d', (d: any) =>
        arc()
          .innerRadius(0)
          .outerRadius((metric: any) =>
            duration
              ? 0
              : radiusScale((data as any)[metrics[metric.index].key])
          )
          .padAngle((paddingAngle / 360) * (2 * Math.PI))
          .cornerRadius(cornerRadius)(d)
      )
      .attr('class', (metric: any) =>
        twMerge('fill-gray-800', metrics[metric.index].className)
      )
      .on('mouseenter', onMouseOver)
      .on('mousemove', onMouseMove)
      .on('mouseleave', onMouseLeave);

    transition();

    if (duration) {
      arcs
        .transition()
        .duration(duration)
        .delay((_, i: number) => i * delay)
        // @ts-ignore
        .attrTween('d', (d: any) => {
          const interpolationFn = interpolateNumber(
            0,
            radiusScale((data as any)[metrics[d.index].key])
          );

          return (t: any) =>
            arc()
              .innerRadius(0)
              .outerRadius(() => interpolationFn(t))
              .padAngle((paddingAngle / 360) * (2 * Math.PI))
              .cornerRadius(cornerRadius)(d);
        });
    }
  }, [
    width,
    height,
    cornerRadius,
    data,
    id,
    margin,
    max,
    metrics,
    min,
    onMouseLeave,
    onMouseMove,
    onMouseOver,
    paddingAngle,
    drawing,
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

export default PizzaChart;
