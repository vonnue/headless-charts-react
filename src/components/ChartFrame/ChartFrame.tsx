import { useEffect, useRef, useState } from 'react';
import { format as d3format } from 'd3-format';
import { bisector } from 'd3-array';
import type { ScaleBand, ScaleContinuousNumeric } from 'd3-scale';
import { pointer, select } from 'd3-selection';
import 'd3-transition';

import useIsomorphicLayoutEffect from '@/hooks/useIsomorphicLayoutEffect';
import useChartSize, { type ChartSize } from '@/hooks/useChartSize';
import useTooltip, { type UseTooltipResult } from '@/hooks/useTooltip';
import { chartClassName } from '@/utils';
import { bindChartZoom, resetChartZoom } from '@/utils/chartZoom';
import { warnOnceInDev } from '@/utils/devEnvironment';
import { resolveDrawing } from '@/utils/drawing';
import { escapeHtml } from '@/utils/escapeHtml';
import { interruptTransitions } from '@/utils/interruptTransitions';
import { makeDateFormatter } from '@/utils/timeScale';
import { tooltipRows } from '@/utils/tooltipRows';
import { FrameContext, FrameRegistry, type FrameEntry, sanitizeId, valueKey } from './context';
import { buildScale, type Measured } from './scales';
import type {
  Box,
  ChartFrameProps,
  ChartFrameTooltipDatum,
  ChartScale,
  DrawContext,
  FrameScale,
  FrameScales,
  PointerMode,
} from './types';

/* eslint-disable @typescript-eslint/no-explicit-any -- tooltip payloads are caller rows */

const DEFAULT_MARGIN: Box = { top: 40, right: 40, bottom: 40, left: 40 };
const NO_PADDING: Box = { top: 0, right: 0, bottom: 0, left: 0 };
const LINEAR: ChartScale = { type: 'linear' };
const PERCENT = d3format('.0%');

/** @internal Options the standalone wrappers set; not public props. */
export interface FrameInternals {
  /** `marks`: Bar's per-bar handlers. `nearest`: Line's closest row, only with `tooltip`. Default `shared`. */
  pointer?: PointerMode;
  tooltipOffset?: { x?: number; y?: number };
}


const merge = (base: Box, sides?: Partial<Box>): Box => ({
  top: sides?.top ?? base.top,
  right: sides?.right ?? base.right,
  bottom: sides?.bottom ?? base.bottom,
  left: sides?.left ?? base.left,
});

const sharedHtml = (latest: () => ChartFrameProps, x: FrameScale) => (d: ChartFrameTooltipDatum) => {
  const tooltip = latest().tooltip || undefined;
  if (tooltip?.html) return tooltip.html(d);
  const rows = tooltip?.keys ? d.rows.filter((r) => tooltip.keys?.includes(r.key)) : d.rows;
  const label =
    d.x instanceof Date && x.config.type === 'time'
      ? makeDateFormatter(x.config)(d.x)
      : String(d.x ?? '');
  return `${escapeHtml(label)} <br/> ${tooltipRows(
    rows.map((r) => [r.label, `${r.value}${r.share === undefined ? '' : ` (${PERCENT(r.share)})`}`] as const),
  )}`;
};

/** Rows grouped by x for one paint (see `build`). `keys` ascend; `centres` are band centres. */
interface HoverIndex {
  keys: unknown[];
  centres?: number[];
  targets: Map<unknown, unknown>;
  by: Map<unknown, unknown[]>[];
}
const centre = bisector((n: number) => n).center;
const NONE: unknown[] = [];

interface FrameState {
  props: ChartFrameProps & { internal?: FrameInternals };
  size: ChartSize | null;
  svg: SVGSVGElement | null;
  clip: SVGRectElement | null;
  tip: UseTooltipResult;
  hover: { html?: (d: any) => string; active?: boolean };
  /** The latest props, for handlers that run after a re-render without a repaint */
  latest: () => ChartFrameProps;
}

const keyOf = (v: unknown) => (v instanceof Date ? v.getTime() : v);

/** Empties every layer's `<g>`, builds the scales and paints each child in JSX order. */
const paintFrame = (registry: FrameRegistry, state: FrameState) => {
  const { props, size, svg: node, clip, tip, hover, latest } = state;
  if (!node || !size) return;
  const { id, internal } = props;
  const mode = internal?.pointer ?? 'shared';
  const svg = select(node);
  interruptTransitions(node);
  const hideTooltip = () => {
    hover.active = false;
    tip.onMouseLeave();
  };
  // A repaint discards the old hover target and may not attach new pointer handlers.
  if (hover.active) hideTooltip();
  svg.on('.zoom', null).on('mouseover mousemove mouseleave', null);
  const entries = registry.ordered();
  entries.forEach((e) => select(e.node).selectAll('*').remove());

  resetChartZoom(node);
  const { width, height } = size;
  const margin = merge(DEFAULT_MARGIN, props.margin);
  const padding = merge(NO_PADDING, props.padding);
  const plot = {
    left: margin.left + padding.left,
    right: width - margin.right - padding.right,
    top: margin.top + padding.top,
    bottom: height - margin.bottom - padding.bottom,
  };
  select(clip)
    .attr('x', plot.left)
    .attr('y', plot.top)
    .attr('width', Math.max(0, plot.right - plot.left))
    .attr('height', Math.max(0, plot.bottom - plot.top));

  const data = (props.data ?? []) as unknown[];
  const yConfig = (side: 'left' | 'right') => props.y?.[side] ?? LINEAR;
  const measured = new Map<FrameEntry, Measured>();
  entries.forEach((e) => {
    const { layer } = e;
    e.setPaint(undefined);
    if (!layer.measure) return;
    const side = layer.yAxis ?? 'left';
    const pair = [props.x.type, yConfig(side).type] as const;
    if (layer.supportedScales && !layer.supportedScales.some(([a, b]) => a === pair[0] && b === pair[1])) {
      warnOnceInDev(
        `ChartFrame#${id}:unsupported:${layer.name}:${pair.join('/')}`,
        `[headless-charts] ChartFrame#${id}: ${layer.name} cannot draw on an x of type "${pair[0]}" with a y of type "${pair[1]}"; it draws nothing.`,
      );
      e.setPaint(undefined, true);
      return;
    }
    const orientation = pair[1] === 'band' ? 'horizontal' : 'vertical';
    const layerData = layer.data ?? data;
    const measure = layer.measure({ id, data: layerData, x: props.x, y: yConfig(side), orientation });
    measured.set(e, { name: layer.name, side, orientation, data: layerData, measure });
  });

  const all = [...measured.values()];
  const onSide = (side: 'left' | 'right') => all.filter((m) => m.side === side);
  const yRange: [number, number] = [plot.bottom, plot.top];
  const ySide = (side: 'left' | 'right') => {
    const config = yConfig(side);
    // A band runs top to bottom, a value axis bottom to top.
    const range: [number, number] = config.type === 'band' ? [plot.top, plot.bottom] : yRange;
    return buildScale(id, side, config, range, onSide(side));
  };
  const scales: FrameScales = {
    x: buildScale(id, 'x', props.x, [plot.left, plot.right], all),
    left: props.y?.left || onSide('left').length ? ySide('left') : undefined,
    right: props.y?.right || onSide('right').length ? ySide('right') : undefined,
  };

  const tooltip = {
    show: (event: unknown, datum: unknown, fn?: (d: any) => string) => {
      hover.html = fn;
      tip.onMouseOver(event, datum);
      hover.active = true;
    },
    move: (event: unknown) => tip.onMouseMove(event),
    hide: hideTooltip,
  };
  const drawing = resolveDrawing(props.drawing);
  const ctxOf = (e: FrameEntry): DrawContext => {
    const m = measured.get(e);
    return {
      id,
      clipId: `${sanitizeId(id)}-plot-clip`,
      svg,
      g: select(e.node as SVGGElement),
      width,
      height,
      margin,
      padding,
      plot,
      scales,
      y: m ? scales[m.side] : undefined,
      orientation: m?.orientation ?? 'vertical',
      data: m?.data ?? data,
      measure: m?.measure,
      drawing,
      pointer: mode,
      tooltip,
    };
  };
  const draw = (e: FrameEntry) => {
    if (e.skip) return;
    e.setPaint(e.layer.draw(ctxOf(e)) || undefined);
  };
  entries.forEach(draw);

  // P4: the frame owns the pointer; layers only react to the hover state.
  const pointerOn = mode === 'shared' ? props.tooltip !== false : mode === 'nearest' && !!props.tooltip;
  if (pointerOn) {
    const layers = entries.filter((e) => measured.has(e) && e.paint);
    // The category axis: y for horizontal bars, otherwise x.
    const horizontal = layers
      .map((e) => measured.get(e) as Measured)
      .find((m) => m.orientation === 'horizontal');
    const category =
      horizontal && scales.x.type !== 'band' ? scales[horizontal.side] : undefined;
    const x = category ?? scales.x;
    const html = sharedHtml(latest, x);
    // Built on the first hover: rows grouped by category once per paint, so a move is a bisect and a lookup.
    let index: HoverIndex | undefined;
    const build = (): HoverIndex => {
      const band = x.type === 'band' ? (x.scale as ScaleBand<string>) : undefined;
      const targets = new Map<unknown, unknown>();
      const groups = new Map<unknown[], Map<unknown, unknown[]>>();
      const by = layers.map((e) => {
        const m = measured.get(e) as Measured;
        const rows = (m.measure.rows ?? m.data) as unknown[];
        let g = groups.get(rows); // layers sharing one rows array share its groups
        if (!g) {
          groups.set(rows, (g = new Map()));
          for (let i = 0; i < rows.length; i++) {
            // Sparse holes and null / undefined rows are not hover targets.
            if (!(i in rows) || rows[i] == null) continue;
            const v = x.value(rows[i]);
            const k = band ? String(v ?? '') : Number(keyOf(v));
            if (!band && !Number.isFinite(k)) continue;
            const list = g.get(k);
            if (list) list.push(rows[i]);
            else g.set(k, [rows[i]]);
            if (!targets.has(k)) targets.set(k, v);
          }
        }
        return g;
      });
      const keys = band ? band.domain() : [...targets.keys()].sort((a, b) => (a as number) - (b as number));
      const centres = band ? keys.map((c) => (band(c as string) ?? 0) + band.bandwidth() / 2) : undefined;
      return { keys, centres, targets, by };
    };
    const move = (event: MouseEvent) => {
      const px = pointer(event, node)[category ? 1 : 0];
      const { keys, centres, targets, by } = (index ??= build());
      if (!keys.length) return;
      // A continuous x is compared in data space, so the index survives zoom.
      const i = centres
        ? centre(centres, px)
        : centre(keys as number[], (x.scale as ScaleContinuousNumeric<number, number>).invert(px));
      const key = keys[i];
      const hit = { target: centres ? key : targets.get(key), datums: by.map((g) => g.get(key) ?? NONE) };
      const pos = centres
        ? centres[i]
        : (x.scale as unknown as (v: unknown) => number)(hit.target);
      layers.forEach((e, i) => e.paint?.hover?.({ x: hit.target, px: pos, datums: hit.datums[i] }));
      if (mode === 'nearest') {
        const datum = hit.datums.find((list) => list.length)?.[0];
        if (datum !== undefined) tooltip.show(event, datum);
        return;
      }
      const payload: ChartFrameTooltipDatum = {
        x: hit.target as ChartFrameTooltipDatum['x'],
        rows: layers.flatMap((e, layer) =>
          (e.paint?.tooltipRows?.(hit.datums[layer]) ?? []).map((r) => ({ ...r, layer })),
        ),
      };
      tooltip.show(event, payload, html);
    };
    svg
      .on('mouseover', move)
      .on('mousemove', move)
      .on('mouseleave', () => {
        layers.forEach((e) => e.paint?.hover?.(null));
        tooltip.hide();
      });
  }

  const { zooming } = props;
  if (zooming && zooming.enabled !== false) {
    if (scales.x.type === 'band') {
      warnOnceInDev(`ChartFrame#${id}:band-zoom`, `[headless-charts] ChartFrame#${id}: zooming needs a linear or time x; it is ignored on a band x.`);
    } else {
      const range = scales.x.scale.range();
      const { min = 1, max = 4 } = zooming;
      bindChartZoom(
        node,
        [[margin.left, margin.top], [width, height]],
        [Number.isFinite(min) ? min : 1, Number.isFinite(max) ? max : 4],
        (transform) => {
          scales.x.scale.range(range.map((v) => transform.applyX(v)));
          entries.forEach((e) => {
            if (e.skip) return;
            if (e.paint?.zoom) e.paint.zoom();
            else {
              select(e.node).selectAll('*').remove();
              draw(e);
            }
          });
        },
      );
    }
  }
};

/** The frame with the wrappers' internal options. @internal */
export const ChartFrameBase = <T,>(props: ChartFrameProps<T> & { internal?: FrameInternals }) => {
  const { id, className, style, children, internal } = props;
  const svgRef = useRef<SVGSVGElement>(null);
  const clipRef = useRef<SVGRectElement>(null);
  const size = useChartSize(svgRef);
  const [registry] = useState(() => new FrameRegistry());
  const [hover] = useState<FrameState['hover']>(() => ({}));
  const [defaultHtml] = useState(() => (d: any) => (hover.html ? hover.html(d) : tooltipRows(Object.entries(d ?? {}))));
  const mode = internal?.pointer ?? 'shared';
  const config = props.tooltip || undefined;
  const tip = useTooltip({
    id,
    // In a composition the frame renders html and keys itself (sharedHtml).
    tooltip: mode === 'shared' ? (config ? { className: config.className, style: config.style } : props.tooltip === false ? undefined : {}) : config,
    defaultHtml,
    offset: internal?.tooltipOffset,
    applyStyle: mode !== 'marks',
  });
  const state = useRef<FrameState | null>(null);
  const painted = useRef('');

  useIsomorphicLayoutEffect(() => {
    state.current = {
      props: props as FrameState['props'],
      size,
      svg: svgRef.current,
      clip: clipRef.current,
      tip,
      hover,
      latest: () => (state.current as FrameState).props,
    };
    const paintIfNeeded = () => {
      const current = state.current;
      if (!current?.size) return;
      // The tooltip config is read when shown; only whether it is on repaints.
      const { tooltip } = current.props;
      const sig = valueKey({
        ...current.props,
        className: undefined,
        style: undefined,
        children: undefined,
        tooltip: mode === 'shared' ? tooltip !== false : !!tooltip,
        size: current.size,
      });
      if (!registry.takeDirty() && sig === painted.current) return;
      painted.current = sig;
      paintFrame(registry, current);
    };
    registry.setPainter(paintIfNeeded);
  });
  // Paints after children have registered and the svg is measured.
  useEffect(() => {
    registry.flush();
  });
  useEffect(() => {
    const node = svgRef.current;
    return () => {
      registry.setPainter(() => {});
      interruptTransitions(node);
      resetChartZoom(node);
    };
  }, [registry]);

  return (
    <svg
      ref={svgRef}
      id={id}
      style={style}
      className={chartClassName(className)}
      data-testid={props['data-testid']}
      aria-label={props['aria-label']}
      role={props.role}
    >
      <g>
        <FrameContext.Provider value={registry}>{children}</FrameContext.Provider>
      </g>
      <clipPath id={`${sanitizeId(id)}-plot-clip`}>
        <rect ref={clipRef} />
      </clipPath>
    </svg>
  );
};
