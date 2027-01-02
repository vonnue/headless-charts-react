/* eslint-disable @typescript-eslint/ban-ts-comment */
import { arc, pie } from 'd3';
import { select } from 'd3-selection';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import useTooltip, { UseTooltipResult } from '@/hooks/useTooltip';
import useChartSize from '@/hooks/useChartSize';

import { ChartProps, TooltipConfig } from '@/types';
import { deepValue } from '@/utils';
import { chartClassName } from '@/utils';
import { toFiniteNumber } from '@/utils/domain';
import { resolveDrawing } from '@/utils/drawing';
import { tooltipRows } from '@/utils/tooltipRows';
import { interpolate } from 'd3-interpolate';
import { min } from 'd3-array';
import { twMerge } from 'tailwind-merge';

interface DataItem {
  name: string;
  [key: string]: any;
  innerRadius?: number;
  outerRadius?: number;
}

interface ClassNameMap {
  [key: string]: string;
}

interface DrawingOptions {
  duration: number;
}

interface LabelOptions<TData = any> {
  radius?: number;
  text?: (data: TData) => string;
  className?: string;
  classNameMap?: { [key: string]: string };
}

export interface PieChartProps<TData = any> extends ChartProps<TData> {
  data: TData[];
  id: string;
  className?: string;
  classNameMap?: ClassNameMap;
  paddingAngle?: number;
  cornerRadius?: number;
  startAngle?: number;
  endAngle?: number;
  innerRadius?: number;
  outerRadius?: number;
  nameKey: Extract<keyof TData, string> | string;
  valueKey: Extract<keyof TData, string> | string;
  drawing?: DrawingOptions;
  tooltip?: TooltipConfig;
  labels?: LabelOptions<TData>;
  title?: {
    text?: string | null;
    className?: string;
  };
  subtitle?: {
    text?: string | null;
    className?: string;
  };
  sort?: boolean;
}

type TooltipHandlers = Pick<
  UseTooltipResult,
  'onMouseOver' | 'onMouseMove' | 'onMouseLeave'
>;

// Unit-circle bounds of the arc between two d3 angles (0 at 12 o'clock,
// clockwise), including the centre so that pies and donuts both fit.
const arcBounds = (start: number, end: number) => {
  const turn = 2 * Math.PI;
  const span = Math.max(-turn, Math.min(turn, end - start));
  const normalize = (angle: number) => ((angle % turn) + turn) % turn;
  const from = normalize(start);
  const to = from + span;
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  let left = 0;
  let right = 0;
  let top = 0;
  let bottom = 0;
  const include = (angle: number) => {
    // Snap floating-point noise at the axes to zero.
    const sx = Math.sin(angle);
    const sy = -Math.cos(angle);
    const x = Math.abs(sx) < 1e-12 ? 0 : sx;
    const y = Math.abs(sy) < 1e-12 ? 0 : sy;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  };
  include(lo);
  include(hi);
  // A normalized arc is at most one turn: check each cardinal direction once.
  for (let k = 0; k < 4; k++) {
    const cardinal = k * (Math.PI / 2);
    if (normalize(cardinal - lo) <= hi - lo) include(cardinal);
  }
  return { left, right, top, bottom };
};

// Module-level defaults, so a render without these props passes the same
// objects each time and does not recreate refreshChart (a full redraw).
const DEFAULT_CLASS_NAME_MAP: ClassNameMap = {};
const DEFAULT_PADDING = { left: 0, top: 0, right: 0, bottom: 0 };
const DEFAULT_MARGIN = { left: 40, right: 40, top: 40, bottom: 40 };
const DEFAULT_STYLE = {};
const DEFAULT_TITLE = {
  text: null,
  className: 'text-center text-base font-bold',
};
const DEFAULT_SUBTITLE = {
  text: null,
  className: 'text-center text-sm font-normal',
};

/* catalog:start */
/**
 * Divides a circle into slices sized by value, showing how much each category
 * contributes to one whole.
 *
 * @remarks
 *
 * **Use when**
 * - The values are parts of a single whole and sum to something meaningful
 * - There are roughly six or fewer categories
 * - The rough share of one or two dominant slices is the message, not
 *   precise comparison
 * - A seating or parliament metaphor fits — set `startAngle`/`endAngle` for
 *   a semicircle
 *
 * **Avoid when**
 * - Slices need precise comparison — angles are read far less accurately
 *   than lengths; use BarChart
 * - The values do not sum to a meaningful whole, e.g. independent metrics or
 *   averages
 * - Composition must be compared across categories or over time — use
 *   BarChart with `stacking` or AreaChart
 * - Any value is negative — a slice cannot represent it
 *
 * **Specialised types**
 * - Donut chart — Set `innerRadius` above 0. Values are a fraction of
 *   `outerRadius`, so `innerRadius={0.5}` hollows half the radius.
 * - Semicircle chart — Set `startAngle={-90}` and `endAngle={90}`. Combine
 *   with `innerRadius` for a half donut.
 *
 * Also called: circle chart, part-to-whole chart.
 *
 * Answers: composition. Required props: `id`, `data`, `nameKey`, `valueKey`.
 *
 * @example
 * ```tsx
 * <PieChart
 *   id="revenue-share"
 *   className="w-full h-64"
 *   data={data}
 *   nameKey="product"
 *   valueKey="revenue"
 *   classNameMap={{ macbook: 'fill-purple-300', iphone: 'fill-purple-800' }}
 * />
 * ```
 *
 * @example Donut chart
 * ```tsx
 * <PieChart
 *   id="revenue-donut"
 *   className="w-full h-64"
 *   data={data}
 *   nameKey="product"
 *   valueKey="revenue"
 *   innerRadius={0.5}
 *   cornerRadius={4}
 *   paddingAngle={2}
 * />
 * ```
 *
 * @example Semicircle chart
 * ```tsx
 * <PieChart
 *   id="seat-share"
 *   className="w-full h-64"
 *   data={data}
 *   nameKey="party"
 *   valueKey="seats"
 *   startAngle={-90}
 *   endAngle={90}
 * />
 * ```
 *
 * @see BarChart — composition compared across several categories or
 *   periods (`stacking`)
 * @see BarChart — slices need precise comparison
 * @see WaffleChart — part-to-whole shown as countable cells rather than
 *   angles
 * @see AreaChart — composition compared over time
 */
/* catalog:end */
const PieChart = <TData = any,>({
  data,
  id,
  className = '',
  classNameMap = DEFAULT_CLASS_NAME_MAP,
  padding = DEFAULT_PADDING,
  paddingAngle = 2,
  startAngle = 0,
  endAngle = 360 + startAngle,
  cornerRadius = 0,
  margin = DEFAULT_MARGIN,
  innerRadius = 0,
  outerRadius = 1,
  nameKey = 'name',
  valueKey,
  drawing,
  tooltip,
  labels,
  style = DEFAULT_STYLE,
  title = DEFAULT_TITLE,
  subtitle = DEFAULT_SUBTITLE,
  sort = true,
}: PieChartProps<TData>) => {
  const { onMouseOver, onMouseMove, onMouseLeave } = useTooltip({
    id,
    tooltip,
    defaultHtml: (d: any) =>
      tooltipRows([[`${d.data[nameKey]}`, d.value]], { sep: ' = ' }),
  });

  // The hook handlers are new each render but read the latest config, so the
  // d3 listeners call them through a ref instead of making them redraw deps.
  const tooltipHandlers = useRef<TooltipHandlers | null>(null);
  useLayoutEffect(() => {
    tooltipHandlers.current = { onMouseOver, onMouseMove, onMouseLeave };
  });

  const previousArcs = useRef<any[]>([]);

  // Redraws when the svg's rendered size changes, including container-driven
  // resizes (#53). null until measured, so the first draw is at the real size.
  const svgRef = useRef<SVGSVGElement>(null);
  const size = useChartSize(svgRef);
  const measured = size !== null;
  const width = size?.width ?? 0;
  const height = size?.height ?? 0;

  const refreshChart = useCallback(() => {
    const svg = select<SVGSVGElement, unknown>(`#${id}`);
    svg.selectAll('*').interrupt();
    svg.selectAll('*').remove();

    const g = svg.append('g');

    const startDegrees = toFiniteNumber(startAngle) ?? 0;
    const endDegrees = toFiniteNumber(endAngle) ?? 360;
    const sweepStart = (startDegrees / 180) * Math.PI;
    const sweepEnd = (endDegrees / 180) * Math.PI;

    // paddingAngle is in degrees; use the same radians for the pie and its arcs.
    const padAngle = ((toFiniteNumber(paddingAngle) ?? 2) / 180) * Math.PI;
    const pieFn = pie<DataItem>()
      .startAngle(sweepStart)
      .endAngle(sweepEnd)
      .padAngle(padAngle)
      .value((d) => d[valueKey]);

    if (!sort) {
      pieFn.sort(null);
    }

    // Classify in degrees so rounding cannot send a full turn through partial layout.
    // A full circle keeps its previous layout, where padding only shifts it.
    const fullCircle = Math.abs(endDegrees - startDegrees) >= 360;
    const bounds = fullCircle
      ? { left: -1, right: 1, top: -1, bottom: 1 }
      : arcBounds(sweepStart, sweepEnd);
    const boxWidth = bounds.right - bounds.left;
    const boxHeight = bounds.bottom - bounds.top;
    const chartArea = [
      width -
        (margin.left ?? 0) -
        (margin.right ?? 0) -
        (fullCircle ? 0 : (padding.left ?? 0) + (padding.right ?? 0)),
      height -
        (margin.top ?? 0) -
        (margin.bottom ?? 0) -
        (fullCircle ? 0 : (padding.top ?? 0) + (padding.bottom ?? 0)),
    ];

    const radius =
      min(
        [boxWidth, boxHeight].flatMap((size, i) =>
          size > 0 ? [chartArea[i] / size] : []
        )
      ) || 0;

    const arcFn = arc<DataItem>()
      .innerRadius((d) => (toFiniteNumber(d.data.innerRadius) ?? innerRadius) * radius)
      .outerRadius((d) => (toFiniteNumber(d.data.outerRadius) ?? outerRadius) * radius)
      .padAngle(padAngle)
      .cornerRadius(cornerRadius);

    const labelArc =
      labels?.radius != null &&
      arc<DataItem>()
        .innerRadius(radius * labels.radius)
        .outerRadius(radius * labels.radius);

    const arcs = pieFn(data as any);
    // Each draw animates from the arcs the previous draw ended on. Saved now,
    // not after the animation, so no timer is needed and a redraw mid-way
    // still starts from the last drawn data.
    const prev = previousArcs.current;
    previousArcs.current = arcs;

    const { duration } = resolveDrawing(drawing);

    const pathsG = g
      .append('g')
      .attr(
        'transform',
        `translate(${
          (padding.left ?? 0) +
          (margin.left ?? 0) +
          chartArea[0] / 2 -
          (radius * (bounds.left + bounds.right)) / 2
        },${
          // Arcs above their centre (e.g. an upward semicircle) sit on the bottom edge.
          !fullCircle && bounds.bottom === 0
            ? height - (margin.bottom ?? 0) - (padding.bottom ?? 0)
            : (margin.top ?? 0) +
              (padding.top || 0) +
              chartArea[1] / 2 -
              (radius * (bounds.top + bounds.bottom)) / 2
        })`
      );

    pathsG
      .selectAll('path')
      .data(arcs)
      .join('path')
      // @ts-ignore
      .attr('id', (d) => deepValue(d.data, nameKey))
      // @ts-ignore
      .attr('data-testid', (d) => deepValue(d.data, nameKey))
      .attr('class', (d: any) =>
        twMerge('fill-black', classNameMap[d.data[nameKey]])
      )
      // @ts-ignore
      .attr('d', (d) => arcFn(d))
      .on('mouseenter', (e, d) => tooltipHandlers.current?.onMouseOver(e, d))
      .on('mousemove', (e, d) => tooltipHandlers.current?.onMouseMove(e, d))
      .on('mouseleave', () => tooltipHandlers.current?.onMouseLeave())
      .transition()
      .duration(duration)
      .attrTween('d', function (d) {
        const previousArc = prev.find(
          (a) => a.data[nameKey] === d.data[nameKey]
        );

        const i = interpolate(
          {
            startAngle: previousArc?.startAngle ?? sweepStart,
            endAngle: previousArc?.endAngle ?? sweepStart,
          },
          d
        );

        // @ts-ignore
        return (t) => arcFn(i(t));
      });

    const labelsG = labelArc && pathsG.append('g').attr('class', 'labels');

    labelArc &&
      labelsG &&
      labelsG
        .selectAll('g')
        .data(arcs)
        .enter()
        .append('text')
        .attr(
          'transform',
          // @ts-ignore
          (d: { data: DataItem }) => `translate(${labelArc.centroid(d)})`
        )
        .attr('text-anchor', 'middle')
        .attr('class', (d: any) =>
          twMerge(
            labels?.className,
            labels?.classNameMap && labels.classNameMap[d.data[nameKey]],
            `fill-current`
          )
        )
        // @ts-ignore
        .text((d: { data: DataItem }) =>
          labels.text ? labels.text(d.data as any) : deepValue(d.data, nameKey)
        );

    title &&
      title.text &&
      g
        .append('text')
        .attr('class', title.className || 'text-center text-base font-bold')
        .attr('x', width / 2)
        .attr('y', height / 2 - 10)
        .attr('text-anchor', 'middle')
        .attr('opacity', 0)
        .transition()
        .duration(duration)
        .attr('opacity', 1)
        .text(title.text);

    subtitle &&
      subtitle.text &&
      g
        .append('text')
        .attr('class', subtitle.className || 'text-center text-sm font-normal ')
        .attr('x', width / 2)
        .attr('y', height / 2 + 10)
        .attr('text-anchor', 'middle')
        .attr('font-weight', 'normal')
        .attr('font-size', '12px')
        .attr('opacity', 0)
        .transition()
        .duration(duration)
        .attr('opacity', 1)
        .text(subtitle.text);
  }, [
    id,
    width,
    height,
    startAngle,
    endAngle,
    paddingAngle,
    margin,
    innerRadius,
    cornerRadius,
    outerRadius,
    sort,
    title,
    subtitle,
    labels,
    data,
    padding,
    drawing,
    valueKey,
    nameKey,
    classNameMap,
  ]);

  useEffect(() => {
    if (!measured) return;
    refreshChart();
    // Hold the node: on unmount the cleanup runs after the svg has left the
    // document, so a lookup by id would find nothing to interrupt.
    const svg = select(`#${id}`);
    return () => {
      svg.selectAll('*').interrupt();
    };
    // A style/className size change reaches refreshChart through useChartSize.
  }, [refreshChart, id, measured]);

  return (
    <svg
      ref={svgRef}
      data-testid={id}
      style={style}
      id={id}
      className={chartClassName(className)}
    />
  );
};

export default PieChart;
