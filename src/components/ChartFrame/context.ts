import { createContext, useContext, useRef, useState, type RefObject } from 'react';

import useIsomorphicLayoutEffect from '@/hooks/useIsomorphicLayoutEffect';
import type { ChartFrameLayer, LayerPaint } from './types';

/**
 * A DOM-safe id for `clipPath` references. Legal ids are unchanged; others
 * get a hash suffix so `"a b"` and `"a_b"` do not share a clip.
 */
export const sanitizeId = (id: string) => {
  const safe = String(id).replace(/[^A-Za-z0-9_-]+/g, '_');
  return safe === id ? safe : `${safe}-${[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36)}`;
};

const ids = new WeakMap<object, number>();
let nextId = 0;
const idOf = (o: object): number => {
  let id = ids.get(o);
  if (id === undefined) {
    id = ++nextId;
    ids.set(o, id);
  }
  return id;
};

/**
 * A string that changes when `value` changes by value (P6), so inline
 * literal props do not repaint. Functions, and any `data` array, are compared
 * by reference.
 */
export const valueKey = (value: unknown): string =>
  JSON.stringify(value, (key, v: unknown) => {
    if (typeof v === 'function') return `ƒ${idOf(v)}`;
    if (key === 'data' && v !== null && typeof v === 'object') return `@${idOf(v)}`;
    if (typeof v === 'number' && !Number.isFinite(v)) return `n${v}`;
    return v === undefined ? '∅' : v;
  }) ?? '';

/** One registered child: its `<g>`, latest layer and props signature. */
export class FrameEntry {
  node: SVGGElement | null = null;
  sig = '';
  paint: LayerPaint | undefined;
  skip = false;
  constructor(public layer: ChartFrameLayer) {}

  /** True when the props signature changed. */
  update(layer: ChartFrameLayer, sig: string): boolean {
    this.layer = layer;
    if (sig === this.sig) return false;
    this.sig = sig;
    return true;
  }

  attach(node: SVGGElement | null) {
    this.node = node;
  }

  setPaint(paint: LayerPaint | undefined, skip = false) {
    this.paint = paint;
    this.skip = skip;
  }
}

/** The frame's child registry. Registration is idempotent (StrictMode). */
export class FrameRegistry {
  private entries = new Set<FrameEntry>();
  private dirty = true;
  private scheduled = false;
  private paint: () => void = () => {};

  setPainter(paint: () => void) {
    this.paint = paint;
  }

  register(entry: FrameEntry) {
    this.entries.add(entry);
    this.invalidate();
  }

  unregister(entry: FrameEntry) {
    this.entries.delete(entry);
    this.invalidate();
  }

  /** Marks the frame dirty and paints in a microtask unless the frame's own effect paints first. */
  invalidate() {
    this.dirty = true;
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      if (this.dirty) this.paint();
    });
  }

  /** Paints now if anything changed (the frame's own effect). */
  flush() {
    this.paint();
  }

  /** Returns and clears the dirty flag. */
  takeDirty(): boolean {
    const was = this.dirty;
    this.dirty = false;
    return was;
  }

  /** Mounted entries in document (JSX) order. */
  ordered(): FrameEntry[] {
    return [...this.entries]
      .filter((e) => e.node?.isConnected)
      .sort((a, b) =>
        (a.node as Node).compareDocumentPosition(b.node as Node) & Node.DOCUMENT_POSITION_FOLLOWING
          ? -1
          : 1,
      );
  }
}

export const FrameContext = createContext<FrameRegistry | null>(null);

/**
 * Registers a frame child (`BarChart.Marks`, `LineChart.Marks`, `Axis`,
 * `ReferenceLine` or a custom mark) and returns the ref for its `<g>`.
 *
 * - Must be called inside `<ChartFrame>`; throws otherwise.
 * - `layer` is read at paint time, so it may close over the latest props.
 * - The frame repaints only when `props` change by value (functions and
 *   `data` by reference), so inline literal props do not loop.
 * - The child renders `<g ref={ref} />`; the frame empties it before each
 *   paint and passes it to `layer.draw` as `ctx.g`. Children paint in JSX
 *   order.
 *
 * @example
 * ```tsx
 * const Dots = ({ y }: { y: string }) => {
 *   const ref = useChartFrame({
 *     name: 'Dots',
 *     supportedScales: [['linear', 'linear']],
 *     measure: ({ data }) => ({ value: { lo: Math.min(...data.map((d) => d[y])), hi: Math.max(...data.map((d) => d[y])) } }),
 *     draw: ({ g, data, scales, y: ys }) => {
 *       g.selectAll('circle').data(data).join('circle')
 *         .attr('cx', scales.x.position).attr('cy', (d) => ys!.scale(d[y])).attr('r', 3);
 *     },
 *   }, { y });
 *   return <g ref={ref} />;
 * };
 * ```
 */
export const useChartFrame = (layer: ChartFrameLayer, props: unknown): RefObject<SVGGElement | null> => {
  const registry = useContext(FrameContext);
  if (!registry) {
    throw new Error(`[headless-charts] ${layer.name} must be rendered inside <ChartFrame>.`);
  }
  const ref = useRef<SVGGElement>(null);
  const [entry] = useState(() => new FrameEntry(layer));
  useIsomorphicLayoutEffect(() => {
    entry.attach(ref.current);
    registry.register(entry);
    return () => registry.unregister(entry);
  }, [registry, entry]);
  useIsomorphicLayoutEffect(() => {
    if (entry.update(layer, valueKey(props))) registry.invalidate();
  });
  return ref;
};
