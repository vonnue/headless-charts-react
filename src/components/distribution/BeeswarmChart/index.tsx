import { format as d3format } from 'd3-format';
import { extent } from 'd3-array';
import { scaleBand, scaleLinear } from 'd3-scale';
import { select } from 'd3-selection';
import 'd3-transition';
import { useCallback, useEffect, useRef } from 'react';
import { twMerge } from 'tailwind-merge';

import { drawAxis } from '@/hooks/useAxis';
import useTooltip from '@/hooks/useTooltip';
import useChartSize from '@/hooks/useChartSize';
import useIsomorphicLayoutEffect from '@/hooks/useIsomorphicLayoutEffect';
import { ChartProps, TooltipConfig } from '@/types';
import { chartClassName } from '@/utils';
import { isFiniteNumber, niceDomain, resolveBound } from '@/utils/domain';
import { warnOnceInDev } from '@/utils/devEnvironment';
import { interruptTransitions } from '@/utils/interruptTransitions';
import { resolveDrawing } from '@/utils/drawing';
import { tooltipRows } from '@/utils/tooltipRows';
import {
  DEFAULT_GAP,
  DEFAULT_RADIUS,
  Observation,
  collectObservations,
  packBeeswarm,
} from './layout';

// `any` default matches ChartProps<TData = any> and the other charts' props.
export interface BeeswarmChartProps<TData = any> extends ChartProps<TData> { // eslint-disable-line @typescript-eslint/no-explicit-any
  /** Raw observations, one row per sample. */
  data: TData[];
  /** Grouping key. One swarm per distinct value. */
  category: {
    key: Extract<keyof TData, string> | string;
    /** Category-axis tick text class. */
    className?: string;
    /**
     * Explicit group order. Listed groups come first, in this order; unlisted
     * groups follow in first-appearance order; listed groups absent from the
     * data are dropped.
     */
    order?: string[];
    axis?: { label?: string; className?: string };
  };
  /** Quantitative key. Position along the value axis. */
  value: {
    key: Extract<keyof TData, string> | string;
    /** Default fill/stroke class for every group. */
    className?: string;
    /** Pin the lower end of the value domain (finite only; 0 is not forced). */
    start?: number;
    /** Pin the upper end of the value domain (finite only). */
    end?: number;
    /** Tooltip number formatter. Default `d3.format('~g')`. */
    format?: (v: number) => string;
    axis?: { label?: string; ticks?: number; className?: string };
  };
  /** Default `'vertical'`: categories along x, values along y (like ViolinChart). */
  orientation?: 'vertical' | 'horizontal';
  /** Optional label key, shown in the default tooltip when present. */
  label?: { key: Extract<keyof TData, string> | string };
  /** Circle radius in px. Default `4`. Non-finite or negative values fall back to 4. */
  radius?: number;
  /**
   * Extra space between circles, in px, on top of `2 * radius`. Default `1`.
   * Non-finite or negative values fall back to 1. This is not `padding`,
   * which is the plot inset used by every chart.
   */
  gap?: number;
  /** Per-group circle class, keyed by category string. Overrides `value.className`. */
  classNameMap?: Record<string, string>;
  tooltip?: TooltipConfig;
  /** Accessible name → SVG `<title>` + `aria-labelledby`. */
  title?: string;
  /** Longer accessible description → SVG `<desc>` + `aria-describedby`. */
  description?: string;
  /** Used only when `title` is omitted. Default `"Beeswarm chart"`. */
  ariaLabel?: string;
}

/** Datum given to tooltip handlers, `tooltip.html` and `tooltip.keys`. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface BeeswarmDatum<TData = any> {
  category: string;
  value: number;
  /** Present only when `label.key` was set and the cell is non-empty. */
  label?: string;
  /** The original row. */
  row: TData;
  /** Index of the row in the input `data` array. */
  index: number;
}

type TooltipHandlers = Pick<
  ReturnType<typeof useTooltip>,
  'onMouseOver' | 'onMouseMove' | 'onMouseLeave'
>;

const DEFAULT_STYLE = {};
const DEFAULT_DRAWING = { duration: 0 };
const DEFAULT_BAND_PADDING = 0.2;
const defaultNumberFormat = d3format('~g');

const defaultTooltipHtml =
  (fmt: (v: number) => string) =>
  (datum: unknown): string => {
    const d = datum as BeeswarmDatum;
    return tooltipRows([
      d.category,
      ['value', fmt(d.value)],
      d.label ? ['label', d.label] : false,
    ]);
  };

/* catalog:start */
/**
 * One non-overlapping dot per raw value in each group, packed along the
 * category band so every observation stays visible.
 *
 * @remarks
 *
 * **Use when**
 * - Every raw observation should stay visible as a non-overlapping dot,
 *   packed by group
 * - The audience should see clustering, gaps and outliers in the raw values,
 *   not only a summary
 * - Sample sizes are modest enough that individual dots can be told apart
 * - Group labels are long or groups should run top → bottom — set
 *   `orientation="horizontal"`
 *
 * **Avoid when**
 * - Only the median and quartiles matter — use BoxPlot
 * - The full density shape (peaks, skew, multimodality) matters more than
 *   individual points, and each group has enough samples — use ViolinChart
 * - Both axes are continuous measures — use ScatterPlot
 * - There are so many points that a packed swarm would overflow the band or
 *   become unreadable — use ViolinChart, or BarChart with `x.bin`
 * - A barcode / strip plot (dots or ticks on the value axis with no packing)
 *   is what is needed — not this component
 *
 * Also called: beeswarm, dot strip, swarm plot.
 *
 * Answers: distribution. Required props: `id`, `data`, `category`, `value`.
 *
 * @example
 * ```tsx
 * <BeeswarmChart
 *   id="salaries"
 *   className="w-full h-80"
 *   data={data}
 *   category={{ key: 'dept', axis: { label: 'Department' } }}
 *   value={{ key: 'salary', className: 'fill-slate-400 stroke-slate-600', axis: { label: 'Salary' } }}
 *   classNameMap={{ Eng: 'fill-sky-400', Sales: 'fill-amber-400', Ops: 'fill-emerald-400' }}
 *   label={{ key: 'name' }}
 *   tooltip={{}}
 *   title="Salary by department"
 * />
 * ```
 *
 * @see ViolinChart — the full density shape matters more than individual
 *   points
 * @see BoxPlot — only the five-number summary matters, with
 *   orientation="horizontal" for long labels
 * @see ScatterPlot — both axes are continuous, or a second numeric
 *   dimension should stay visible
 */
/* catalog:end */
const BeeswarmChart = <TData = any,>({ // eslint-disable-line @typescript-eslint/no-explicit-any -- matches ChartProps<TData = any>
  data,
  id,
  className,
  category,
  value,
  orientation = 'vertical',
  label,
  radius: radiusProp,
  gap: gapProp,
  classNameMap,
  padding,
  margin,
  drawing = DEFAULT_DRAWING,
  tooltip,
  title,
  description,
  ariaLabel,
  style = DEFAULT_STYLE,
}: BeeswarmChartProps<TData>) => {
  const plotRef = useRef<SVGGElement>(null);
  const { onMouseOver, onMouseMove, onMouseLeave } = useTooltip({
    id,
    tooltip,
    defaultHtml: defaultTooltipHtml(value.format ?? defaultNumberFormat),
  });

  // The hook handlers are new each render but read the latest config, so the
  // d3 listeners call them through a ref instead of making them redraw deps.
  const tooltipHandlers = useRef<TooltipHandlers | null>(null);
  useIsomorphicLayoutEffect(() => {
    tooltipHandlers.current = { onMouseOver, onMouseMove, onMouseLeave };
  });

  // Redraws when the svg's rendered size changes, including container-driven
  // resizes (#53). null until measured, so the first draw is at the real size.
  const svgRef = useRef<SVGSVGElement>(null);
  const size = useChartSize(svgRef);
  const measured = size !== null;
  const width = size?.width ?? 0;
  const height = size?.height ?? 0;

  const refreshChart = useCallback(() => {
    if (!plotRef.current) return;
    const root = select(plotRef.current);
    root.selectAll('*').interrupt();
    root.selectAll('*').remove();

    const rowsIn = (data ?? []) as TData[];
    const grouped = collectObservations(
      rowsIn,
      category.key,
      value.key,
      label?.key,
      category.order
    );
    if (grouped.invalidValues > 0)
      warnOnceInDev(
        `BeeswarmChart#${id}:value`,
        `BeeswarmChart#${id}: ${grouped.invalidValues} non-finite value(s) for value.key "${value.key}" were excluded (not drawn as 0).`
      );
    if (grouped.missingCategory > 0)
      warnOnceInDev(
        `BeeswarmChart#${id}:category`,
        `BeeswarmChart#${id}: ${grouped.missingCategory} row(s) with a null/undefined category.key "${category.key}" were skipped.`
      );
    if (grouped.order.length === 0) return;

    const radius =
      isFiniteNumber(radiusProp) && radiusProp >= 0
        ? radiusProp
        : DEFAULT_RADIUS;
    const gap = isFiniteNumber(gapProp) && gapProp >= 0 ? gapProp : DEFAULT_GAP;
    if (radiusProp !== undefined && radius === DEFAULT_RADIUS && radiusProp !== DEFAULT_RADIUS)
      warnOnceInDev(
        `BeeswarmChart#${id}:radius`,
        `BeeswarmChart#${id}: radius must be finite and ≥ 0; falling back to ${DEFAULT_RADIUS}.`
      );
    if (gapProp !== undefined && gap === DEFAULT_GAP && gapProp !== DEFAULT_GAP)
      warnOnceInDev(
        `BeeswarmChart#${id}:gap`,
        `BeeswarmChart#${id}: gap must be finite and ≥ 0; falling back to ${DEFAULT_GAP}.`
      );

    let start = resolveBound(value.start, undefined);
    let end = resolveBound(value.end, undefined);
    if (start !== undefined && end !== undefined && start > end) {
      warnOnceInDev(
        `BeeswarmChart#${id}:domain`,
        `BeeswarmChart#${id}: value.start (${start}) > value.end (${end}); both pins are ignored.`
      );
      start = end = undefined;
    }
    // Skip the data walk when both pins are valid; otherwise take a lazy
    // extent over the grouped observations (no intermediate values array).
    let rawLo = 0;
    let rawHi = 0;
    if (start === undefined || end === undefined) {
      const [lo, hi] = extent(function* () {
        for (const key of grouped.order) {
          const obs = grouped.groups.get(key);
          if (!obs) continue;
          for (const o of obs) yield o.value;
        }
      }());
      rawLo = lo ?? 0;
      rawHi = hi ?? 0;
    }
    const domain = niceDomain(rawLo, rawHi, { start, end });

    const vertical = orientation === 'vertical';
    const m = { top: 20, right: 20, bottom: 40, left: 50, ...margin };
    const p = { top: 0, right: 0, bottom: 0, left: 0, ...padding };
    const plotLeft = m.left + p.left,
      plotRight = Math.max(plotLeft, width - m.right - p.right),
      plotTop = m.top + p.top,
      plotBottom = Math.max(plotTop, height - m.bottom - p.bottom);

    const bandFn = scaleBand<string>()
      .domain(grouped.order)
      .range(vertical ? [plotLeft, plotRight] : [plotTop, plotBottom])
      .padding(p.bar ?? DEFAULT_BAND_PADDING);
    const valueFn = scaleLinear()
      .domain(domain)
      .range(vertical ? [plotBottom, plotTop] : [plotLeft, plotRight]);
    const band = bandFn.bandwidth();
    const halfBand = Math.max(0, band / 2);
    const mid = (key: string) => (bandFn(key) ?? 0) + band / 2;
    // Keep the circle inside the band when there is room; otherwise sit on
    // the centre line (dots may then extend into the padding or overlap).
    const maxDodge = Math.max(0, halfBand - radius);

    const axesG = root.append('g').attr('class', 'axes');
    const bandAxis = drawAxis({
      g: axesG,
      scale: bandFn,
      config: { axis: { label: category.axis?.label } },
      dimensions: { width, height },
      margin: m,
      padding: p,
      orientation: vertical ? 'horizontal' : 'vertical',
      className: twMerge(
        `axis axis--${vertical ? 'x' : 'y'} axis--category`,
        category.axis?.className
      ),
    });
    if (category.className)
      bandAxis.axisG.selectAll('.tick text').attr('class', category.className);
    drawAxis({
      g: axesG,
      scale: valueFn,
      config: { axis: { label: value.axis?.label, ticks: value.axis?.ticks ?? 5 } },
      dimensions: { width, height },
      margin: m,
      padding: p,
      orientation: vertical ? 'vertical' : 'horizontal',
      className: twMerge(
        `axis axis--${vertical ? 'y' : 'x'} axis--value`,
        value.axis?.className
      ),
    });

    // Value-axis ends sit flush on the plot edge, so pad the clip by
    // radius + 1 along that axis: dots at the exact min/max stay intact,
    // while a narrowed pin still clips out-of-domain dots.
    const clipPad = radius + 1;
    const clipX = vertical ? plotLeft : plotLeft - clipPad;
    const clipY = vertical ? plotTop - clipPad : plotTop;
    const clipW = (plotRight - plotLeft) + (vertical ? 0 : 2 * clipPad);
    const clipH = (plotBottom - plotTop) + (vertical ? 2 * clipPad : 0);
    const clipId = `${id}-plot-clip`;
    root
      .append('clipPath')
      .attr('id', clipId)
      .append('rect')
      .attr('x', clipX)
      .attr('y', clipY)
      .attr('width', clipW)
      .attr('height', clipH);
    const marksG = root
      .append('g')
      .attr('class', 'marks')
      .attr('clip-path', `url(#${clipId})`);

    const { duration, delay } = resolveDrawing(drawing);

    grouped.order.forEach((key, gi) => {
      const obs = grouped.groups.get(key) ?? [];
      const valuePx = obs.map((o) => valueFn(o.value));
      const dodge = packBeeswarm(valuePx, radius, gap, maxDodge);
      const groupClass = twMerge(
        'fill-current',
        (classNameMap && Object.prototype.hasOwnProperty.call(classNameMap, key)
          ? classNameMap[key]
          : value.className) || ''
      );
      const gG = marksG
        .append('g')
        .attr('class', 'beeswarm-group')
        .attr('data-category', key)
        .attr('data-index', gi);

      const c = mid(key);
      type Placed = Observation<TData> & { cx: number; cy: number };
      const placed: Placed[] = obs.map((o, i) => {
        const along = valuePx[i];
        const across = c + dodge[i];
        const cx = vertical ? across : along;
        const cy = vertical ? along : across;
        return { ...o, cx, cy };
      });

      const circles = gG
        .selectAll<SVGCircleElement, Placed>('circle')
        .data(placed)
        .enter()
        .append('circle')
        .attr('data-testid', 'beeswarm-dot')
        .attr('data-category', key)
        .attr('data-index', (d) => d.index)
        .attr('class', groupClass)
        .attr('cx', (d) => d.cx)
        .attr('cy', (d) => d.cy)
        .attr('r', duration ? 0 : radius)
        .attr('pointer-events', 'all')
        .on('mouseenter', (event, d) =>
          tooltipHandlers.current?.onMouseOver(event, d as BeeswarmDatum<TData>)
        )
        .on('mousemove', (event) => tooltipHandlers.current?.onMouseMove(event))
        .on('mouseleave', () => tooltipHandlers.current?.onMouseLeave());

      if (duration) {
        circles
          .transition()
          .duration(duration)
          .delay((_, i) => i * delay)
          .attr('r', radius);
      }
    });
  }, [
    width,
    height,
    data,
    id,
    category,
    value,
    orientation,
    label,
    radiusProp,
    gapProp,
    classNameMap,
    padding,
    margin,
    drawing,
  ]);

  useEffect(() => {
    if (!measured) return;
    refreshChart();
    // Hold the node: on unmount the cleanup runs after the svg has left the
    // document, so a lookup by id would find nothing to interrupt.
    const svg = svgRef.current;
    return () => {
      interruptTransitions(svg);
    };
    // A style/className size change reaches refreshChart through useChartSize.
  }, [refreshChart, measured]);

  const titleId = title ? `${id}-title` : undefined;
  const descId = description ? `${id}-desc` : undefined;

  return (
    <svg
      ref={svgRef}
      id={id}
      style={style}
      className={chartClassName(className)}
      role='img'
      aria-labelledby={titleId}
      aria-describedby={descId}
      aria-label={title ? undefined : ariaLabel ?? 'Beeswarm chart'}
      data-testid='beeswarm-chart'
    >
      {title ? <title id={titleId}>{title}</title> : null}
      {description ? <desc id={descId}>{description}</desc> : null}
      <g ref={plotRef} className='beeswarm-plot' />
    </svg>
  );
};

export default BeeswarmChart;
