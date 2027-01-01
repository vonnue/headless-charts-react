import { axisBottom, scaleBand, scaleLinear, scaleTime } from 'd3';
import { select, selectAll } from 'd3-selection';
import { useCallback, useEffect, useRef } from 'react';
import useChartSize from '@/hooks/useChartSize';

import { AxisConfig, ChartProps } from '@/types';
import { chartClassName } from '@/utils';
import { pinnedExtent, presentRows, toFiniteNumber } from '@/utils/domain';

export interface TimeLineChartProps<TData = any> extends ChartProps<TData> {
  y?: AxisConfig<TData>;
  events: {
    isTime?: boolean;

    shapeKey?: Extract<keyof TData, string> | string;
    shapeMapping?: {
      [key: string]: 'circle' | 'rect' | 'line';
    };
    // Only for rects
    startKey: Extract<keyof TData, string> | string;
    endKey?: Extract<keyof TData, string> | string;

    classNameKey?: Extract<keyof TData, string> | string;
    classNameMapping?: object;
    // only for circles
    sizeKey?: Extract<keyof TData, string> | string;
  };
}

// Stable defaults: fresh literals each render would change refreshChart's
// identity and redraw the chart on every render.
const DEFAULT_EVENTS: TimeLineChartProps['events'] = { startKey: 'start' };
const DEFAULT_PADDING = { top: 0, right: 0, bottom: 0, left: 0, bar: 0.1 };
const DEFAULT_MARGIN = { top: 20, right: 20, bottom: 20, left: 20 };

/* catalog:start */
/**
 * Places discrete events and durations on a shared time axis, one lane per
 * category.
 *
 * @remarks
 *
 * **Use when**
 * - The data is events with timestamps rather than a measured value sampled
 *   over time
 * - Durations need to be visible as spans — pass both `startKey` and
 *   `endKey`
 * - Activity should be compared across lanes, e.g. calls per line, jobs per
 *   worker
 * - Building a Gantt-style view of overlapping work
 *
 * **Avoid when**
 * - A continuous quantity is being tracked over time — use LineChart or
 *   AreaChart
 * - Only counts per period matter, not individual events — aggregate and use
 *   BarChart
 * - There is no time dimension at all — this chart has no meaning without
 *   one
 *
 * **Specialised types**
 * - Gantt chart — Pass both `events.startKey` and `events.endKey` with
 *   `events.isTime: true`, and set `y` to the lane key. Spans render as
 *   rects; overlapping work in a lane is visible as stacked bars.
 *
 * Also called: timeline, event plot, activity timeline.
 *
 * Answers: schedule, trend. Required props: `id`, `data`, `events`.
 *
 * @example
 * ```tsx
 * <TimeLineChart
 *   id="call-timeline"
 *   className="w-full h-64"
 *   data={data}
 *   y={{ key: 'agent' }}
 *   events={{
 *     startKey: 'callStartTime',
 *     endKey: 'callEndTime',
 *     isTime: true,
 *   }}
 * />
 * ```
 *
 * @example Gantt chart
 * ```tsx
 * <TimeLineChart
 *   id="project-gantt"
 *   className="w-full h-64"
 *   data={tasks}
 *   y={{ key: 'owner' }}
 *   events={{
 *     startKey: 'start',
 *     endKey: 'end',
 *     isTime: true,
 *     classNameKey: 'status',
 *     classNameMapping: { done: 'fill-green-500', active: 'fill-blue-500' },
 *   }}
 * />
 * ```
 *
 * @see LineChart — tracking a measured value over time rather than
 *   discrete events
 * @see BarChart — event counts per period are enough
 * @see RangePlot — intervals are numeric ranges rather than moments in
 *   time
 * @see AreaChart — a continuous quantity is being tracked over time
 */
/* catalog:end */
const TimeLineChart = <TData = any,>({
  id,
  data,
  className,
  events = DEFAULT_EVENTS,
  padding = DEFAULT_PADDING,
  margin = DEFAULT_MARGIN,
  y,
  style = {},
}: TimeLineChartProps<TData>) => {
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

    if (!data || data.length === 0) return;

    const xFn = events?.isTime ? scaleTime() : scaleLinear();

    const domainValue = (v: unknown): number | undefined => {
      if (!events?.isTime) return toFiniteNumber(v);
      if (
        (typeof v !== 'string' && typeof v !== 'number' && !(v instanceof Date)) ||
        (typeof v === 'string' && v.trim() === '')
      )
        return undefined;
      const time = new Date(v).getTime();
      return Number.isFinite(time) ? time : undefined;
    };
    const endpoints = function* (): Generator<unknown> {
      for (const d of presentRows(data)) {
        const row = d as Record<string, unknown>;
        yield row[String(events.startKey)];
        if (events?.endKey) yield row[String(events.endKey)];
      }
    };
    const [minVal, maxVal] = pinnedExtent([endpoints()], domainValue);

    xFn
      .domain([
        // @ts-ignore
        events?.isTime
          ? // @ts-ignore
            new Date(minVal)
          : // @ts-ignore
            minVal ?? 0,
        // @ts-ignore
        events?.isTime
          ? // @ts-ignore
            new Date(maxVal)
          : // @ts-ignore
            maxVal ?? 0,
      ])
      // @ts-ignore
      .range([
        (padding.left || 0) + (margin.left ?? 0),
        width - (padding.right || 0) - (margin.right ?? 0),
      ]);

    const g = svg.append('g');

    const laneFor = (d: TData) =>
      y?.key ? (d as Record<string, string | number>)[y.key] : 1;
    const listOfYValues = [...new Set(data.map(laneFor))];

    const yFn = scaleBand<string | number>()
      .domain(listOfYValues)
      .range([
        (padding.top || 0) + (margin.top ?? 0),
        height - (padding.bottom || 0) - (margin.bottom ?? 0),
      ])
      .padding(padding.bar || 0.1);
    const eventLaneTop = (d: TData) => yFn(laneFor(d)) ?? 0;

    g.append('g')
      .selectAll('rect')
      .data(listOfYValues)
      .enter()
      .append('rect')
      .attr('class', `track ${y?.className || ''}`)
      .attr('x', (padding.left || 0) + (margin.left ?? 0))
      .attr('y', (d) => yFn(d) || 0)
      .attr(
        'width',
        width -
          (padding.right || 0) -
          (margin.right ?? 0) -
          (padding.left || 0) -
          (margin.left ?? 0)
      )
      .attr('height', yFn.bandwidth());

    const augmentedDataWithShapeClassNameAndSize = (data || []).map((d) => {
      const selectedShape = events?.shapeMapping
        ? // @ts-ignore
          events?.shapeMapping[d[events?.shapeKey]]
        : events?.endKey
        ? 'rect'
        : 'circle';
      // Start-only events are point markers when they have no valid end.
      const shape =
        selectedShape === 'rect' &&
        events?.endKey &&
        domainValue((d as Record<string, unknown>)[String(events.endKey)]) === undefined
          ? 'circle'
          : selectedShape;

      // @ts-ignore
      const eventWidth =
        shape === 'rect' && events?.endKey
          ? // @ts-ignore
            xFn(
              events.isTime
                ? new Date((d as any)[events.endKey])
                : (d as any)[events.endKey]
            ) -
            xFn(
              events.isTime
                ? new Date((d as any)[events.startKey])
                : (d as any)[events.startKey]
            )
          : 0;

      const className = events?.classNameMapping
        ? // @ts-ignore
          events?.classNameMapping[d[events?.classNameKey]]
        : '';
      // @ts-ignore
      const size = events?.sizeKey ? d[events?.sizeKey] : 5;

      return {
        ...d,
        shape,
        className,
        size,
        eventWidth,
      };
    });

    // Render events (circles, rects or lines)
    g.selectAll('.event')
      .data(augmentedDataWithShapeClassNameAndSize)
      .enter()
      .append((d: any) => {
        if (d.shape === 'line') {
          const x = String(
            xFn(
              events.isTime ? new Date(d[events.startKey]) : d[events.startKey]
            )
          );
          const top = eventLaneTop(d);
          const line = document.createElementNS(
            'http://www.w3.org/2000/svg',
            'line'
          );
          select(line)
            .attr('x1', x)
            .attr('x2', x)
            .attr('y1', top)
            .attr('y2', top + yFn.bandwidth())
            .attr('stroke', 'currentColor');
          return line;
        }
        return document.createElementNS(
          'http://www.w3.org/2000/svg',
          d.shape === 'rect' ? 'rect' : 'circle'
        );
      })
      .attr('class', (d: any) => `event fill-current ${d.className}`)
      .attr('x', (d: any) =>
        d.shape === 'rect'
          ? xFn(
              events.isTime ? new Date(d[events.startKey]) : d[events.startKey]
            )
          : null
      )
      .attr('cx', (d: any) =>
        d.shape === 'circle'
          ? xFn(
              events.isTime ? new Date(d[events.startKey]) : d[events.startKey]
            )
          : null
      )
      .attr('cy', (d: any) =>
        d.shape === 'circle'
          ? eventLaneTop(d) + yFn.bandwidth() / 2
          : null
      )
      .attr('y', (d: any) =>
        d.shape === 'rect'
          ? eventLaneTop(d) + yFn.bandwidth() / 4
          : null
      )
      .attr('r', (d: any) => (d.shape === 'circle' ? d.size : null))
      .attr('width', (d: any) => (d.shape === 'rect' ? d.eventWidth : null))
      .attr('height', (d: any) =>
        d.shape === 'rect' ? yFn.bandwidth() / 2 : null
      );

    const xAxis = axisBottom(xFn);

    g.append('g')
      .attr('transform', `translate(0, ${height - (margin.bottom ?? 0)})`)
      .call(xAxis);
  }, [
    width,
    height,
    data,
    id,
    events,
    padding,
    margin,
    y,
  ]);

  useEffect(() => {
    if (!measured) return;
    // A style/className size change reaches refreshChart through useChartSize.
    refreshChart();
    return () => {
      selectAll(`#tooltip-${id}`).remove();
    };
  }, [data, id, className, measured, refreshChart]);

  return (
    <svg
      ref={svgRef}
      id={id}
      style={style}
      className={chartClassName(className)}></svg>
  );
};

export default TimeLineChart;
