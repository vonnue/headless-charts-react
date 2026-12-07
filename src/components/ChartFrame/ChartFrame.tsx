import { useEffect, useRef, useState } from 'react';
import { format as d3format } from 'd3-format';
import type { ScaleBand } from 'd3-scale';
import { pointer, select } from 'd3-selection';
import { zoom, type ZoomTransform } from 'd3-zoom';
import 'd3-transition';

import useIsomorphicLayoutEffect from '@/hooks/useIsomorphicLayoutEffect';
import useChartSize, { type ChartSize } from '@/hooks/useChartSize';
import useTooltip, { type UseTooltipResult } from '@/hooks/useTooltip';
import type { TooltipConfig } from '@/types';
import { chartClassName } from '@/utils';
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

const sharedHtml = (tooltip: TooltipConfig | undefined, x: FrameScale) => (d: ChartFrameTooltipDatum) => {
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

interface FrameState {
  props: ChartFrameProps & { internal?: FrameInternals };
  size: ChartSize | null;
  svg: SVGSVGElement | null;
  clip: SVGRectElement | null;
  tip: UseTooltipResult;
  html: { current?: (d: any) => string };
  /** The latest props, for handlers that run after a re-render without a repaint */
  latest: () => ChartFrameProps;
}

const keyOf = (v: unknown) => (v instanceof Date ? v.getTime() : v);

/** Empties every layer's `<g>`, builds the scales and paints each child in JSX order. */
const paintFrame = (registry: FrameRegistry, state: FrameState) => {
  const { props, size, svg: node, clip, tip, html, latest } = state;
  if (!node || !size) return;
  const { id, internal } = props;
  const mode = internal?.pointer ?? 'shared';
  const svg = select(node);
  interruptTransitions(node);
  svg.on('.zoom', null).on('mouseover mousemove mouseleave', null);
  const entries = registry.ordered();
  entries.forEach((e) => select(e.node).selectAll('*').remove());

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
      html.current = fn;
      tip.onMouseOver(event, datum);
    },
    move: (event: unknown) => tip.onMouseMove(event),
    hide: () => tip.onMouseLeave(),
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
    const rowsOf = (e: FrameEntry) => {
      const m = measured.get(e) as Measured;
      return (m.measure.rows ?? m.data) as unknown[];
    };
    const { x } = scales;
    const hovered = (px: number) => {
      let target: unknown;
      let best = Infinity;
      if (x.type === 'band') {
        const band = x.scale as ScaleBand<string>;
        band.domain().forEach((c) => {
          const dist = Math.abs((band(c) ?? 0) + band.bandwidth() / 2 - px);
          if (dist < best) [best, target] = [dist, c];
        });
      } else {
        layers.forEach((e) => {
          const rows = rowsOf(e);
          for (let i = 0; i < rows.length; i++) {
            if (!(i in rows)) continue;
            const dist = Math.abs(x.position(rows[i]) - px);
            if (dist < best) [best, target] = [dist, x.value(rows[i])];
          }
        });
      }
      if (best === Infinity) return null;
      const same = (d: unknown) =>
        x.type === 'band'
          ? String(x.value(d) ?? '') === target
          : keyOf(x.value(d)) === keyOf(target);
      return { target, datums: layers.map((e) => rowsOf(e).filter(same)) };
    };
    const move = (event: MouseEvent) => {
      const [px] = pointer(event, node);
      const hit = hovered(px);
      if (!hit) return;
      const pos =
        x.type === 'band'
          ? ((x.scale as ScaleBand<string>)(String(hit.target)) ?? Number.NaN) + x.bandwidth / 2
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
      tooltip.show(event, payload, sharedHtml(latest().tooltip || undefined, x));
    };
    svg
      .on('mouseover', move)
      .on('mousemove', move)
      .on('mouseleave', () => {
        layers.forEach((e) => e.paint?.hover?.(null));
        tooltip.hide();
      });
  }

  if (props.zooming) {
    if (scales.x.type === 'band') {
      warnOnceInDev(`ChartFrame#${id}:band-zoom`, `[headless-charts] ChartFrame#${id}: zooming needs a linear or time x; it is ignored on a band x.`);
    } else {
      const range = scales.x.scale.range();
      const extent: [[number, number], [number, number]] = [[margin.left, margin.top], [width, height]];
      const behaviour = zoom<SVGSVGElement, unknown>()
        .scaleExtent([1, 4])
        .extent(extent)
        .translateExtent(extent)
        .on('zoom', (event: { transform: ZoomTransform }) => {
          scales.x.scale.range(range.map((v) => event.transform.applyX(v)));
          entries.forEach((e) => {
            if (e.skip) return;
            if (e.paint?.zoom) e.paint.zoom();
            else {
              select(e.node).selectAll('*').remove();
              draw(e);
            }
          });
        });
      svg.call(behaviour);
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
  const [html] = useState<FrameState['html']>(() => ({}));
  const [defaultHtml] = useState(() => (d: any) => (html.current ? html.current(d) : tooltipRows(Object.entries(d ?? {}))));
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
      html,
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
        tooltip: tooltip === false ? false : !!tooltip,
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
