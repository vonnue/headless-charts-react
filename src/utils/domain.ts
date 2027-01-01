import { extent } from 'd3-array';
import { scaleLinear, scaleLog } from 'd3-scale';

/**
 * Shared rules for an axis's pinned `start` / `end` (F4):
 * - a finite number pins that end of the domain, narrowing or widening it,
 *   and 0 is a real bound;
 * - anything else (`undefined`, `null`, `NaN`, `±Infinity`) is unset, so that
 *   end falls back to the chart's default (usually the data extent).
 */

/** True for a finite number (rejects `NaN`, `±Infinity` and non-numbers). */
export const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** A finite number, or a non-blank numeric string such as d3.csv produces. */
export const toFiniteNumber = (value: unknown): number | undefined => {
  if (isFiniteNumber(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return isFiniteNumber(n) ? n : undefined;
  }
  return undefined;
};

/** A valid x: a readable date on a time axis, otherwise a finite number or numeric string. */
export const isValidX = (value: unknown, time = false): boolean =>
  time
    ? value instanceof Date && Number.isFinite(value.getTime())
    : toFiniteNumber(value) !== undefined;

/** `pinned` when it is a finite number, otherwise `fallback`. */
export const resolveBound = <T,>(pinned: unknown, fallback: T): number | T =>
  isFiniteNumber(pinned) ? pinned : fallback;

/**
 * Axis start shared by several series: the smallest finite `start` among
 * them, or `undefined` when none of them pins one.
 */
export const pinnedStart = (bounds: readonly unknown[]): number | undefined => {
  const finite = bounds.filter(isFiniteNumber);
  return finite.length > 0 ? Math.min(...finite) : undefined;
};

/**
 * Axis end shared by several series: the largest finite `end` among them,
 * or `undefined` when none of them pins one.
 */
export const pinnedEnd = (bounds: readonly unknown[]): number | undefined => {
  const finite = bounds.filter(isFiniteNumber);
  return finite.length > 0 ? Math.max(...finite) : undefined;
};

/**
 * `value` clamped into `domain` (either order), so a mark drawn from it stays
 * inside the plot when a pinned start/end narrows the axis (#32). A
 * non-finite value is returned unchanged.
 */
export const clampToDomain = (
  value: number,
  domain: readonly [number, number] | readonly number[]
): number => {
  const lo = Math.min(domain[0], domain[1]);
  const hi = Math.max(domain[0], domain[1]);
  return Number.isFinite(value) ? Math.min(hi, Math.max(lo, value)) : value;
};

/** Axis scale type for {@link niceDomain}. */
export type NiceScale = 'linear' | 'log';

/** Finite, and non-zero on a log scale (0 is not a valid log bound). */
const isUsableBound = (n: number, scale: NiceScale): boolean =>
  Number.isFinite(n) && (scale !== 'log' || n !== 0);

/**
 * Tick values for a log domain. `scaleLog().ticks()` throws
 * `RangeError: Invalid array length` on very small spans: d3 falls back to
 * linear `ticks(lo, hi, n)`, and `tickIncrement` overflows. The scale
 * domain itself is left unchanged (so pins and row filters stay exact);
 * on throw, or if ticks are empty, the endpoints are used instead.
 */
export const logTickValues = (lo: number, hi: number, count?: number): number[] => {
  try {
    const ticks = scaleLog().domain([lo, hi]).ticks(count);
    if (ticks.length > 0) return ticks;
  } catch {
    // linear tick fallback overflow
  }
  return lo === hi ? [lo] : [lo, hi];
};

/**
 * Domain around a single value `v`, so an axis is never zero-width:
 * linear `[v - 1, v + 1]`, log `[v / 10, v * 10]`.
 *
 * When `v ± 1` rounds back to `v` (large finite values such as `1e16`),
 * linear padding uses `0.1 * |v|` so both ends stay distinct. Normal
 * values, `0`, and typical negatives still get `[v - 1, v + 1]`.
 *
 * If a padded end is unusable — not finite (e.g. `±Number.MAX_VALUE`
 * overflowing to `±Infinity`) or, on a log scale, zero
 * (`Number.MIN_VALUE / 10` underflowing to `0`) — that end stays at
 * `v` (one-sided padding) so both bounds remain finite, `lo < hi`,
 * and a log domain stays non-zero.
 */
export const zeroSpread = (v: number, scale: NiceScale = 'linear'): [number, number] => {
  let rawLo: number;
  let rawHi: number;
  if (scale === 'log') {
    rawLo = v / 10;
    rawHi = v * 10;
  } else {
    const lo = v - 1;
    const hi = v + 1;
    if (lo !== hi) return [lo, hi];
    const pad = Math.abs(v) * 0.1;
    rawLo = v - pad;
    rawHi = v + pad;
  }
  let lo = isUsableBound(rawLo, scale) ? rawLo : v;
  let hi = isUsableBound(rawHi, scale) ? rawHi : v;
  if (lo > hi) [lo, hi] = [hi, lo];
  return [lo, hi];
};

/**
 * The "nice the data extent, then pin" domain.
 *
 * 1. `lo === hi` -> {@link zeroSpread}; otherwise the extent is niced on a
 *    linear or log scale. If a niced end is unusable (not finite, or zero
 *    on a log scale — e.g. `scaleLog().nice()` yielding `Infinity` or `0`
 *    at numeric extremes), that end falls back to the input extent.
 * 2. Finite `start` / `end` pins replace that end ({@link resolveBound}).
 * 3. If the pins leave `lo === hi`, the result gets {@link zeroSpread} too.
 *
 * Callers still decide what to do with conflicting pins (`start > end`); an
 * inverted result is returned as is.
 */
export const niceDomain = (
  lo: number,
  hi: number,
  options: { start?: unknown; end?: unknown; scale?: NiceScale } = {}
): [number, number] => {
  const { start, end, scale = 'linear' } = options;
  let niced: [number, number];
  if (lo === hi) {
    niced = zeroSpread(lo, scale);
  } else {
    const raw = (scale === 'log' ? scaleLog() : scaleLinear())
      .domain([lo, hi])
      .nice()
      .domain() as [number, number];
    niced = [
      isUsableBound(raw[0], scale) ? raw[0] : lo,
      isUsableBound(raw[1], scale) ? raw[1] : hi,
    ];
  }
  const dLo = resolveBound(start, niced[0]);
  const dHi = resolveBound(end, niced[1]);
  return dLo === dHi ? zeroSpread(dLo, scale) : [dLo, dHi];
};

/**
 * The continuous extent of `value` over one or more row lists, with finite
 * `start` / `end` pins winning (#148). Shared by every chart whose x domain
 * is "data extent, then pin" (LineChart and BarChart through `ChartFrame`, and AreaChart).
 *
 * - Sparse holes are skipped, as with `Array#map`.
 * - Rows are walked only when an end is unpinned, so an accessor such as
 *   `x.convert` never runs when both ends are pinned.
 * - Several lists (one per layer) give the union of their extents; a list
 *   passed twice (layers sharing the frame's data) is walked once.
 * - Generators yield values lazily and are consumed only when an end is unpinned.
 * - `null` / `undefined` values are ignored; an unpinned end with no values
 *   is `undefined`.
 */
export const pinnedExtent = <T, V extends number | string | Date>(
  lists: readonly (readonly T[] | Generator<T>)[],
  value: (d: T) => V | null | undefined,
  start?: unknown,
  end?: unknown
): [number | V | undefined, number | V | undefined] => {
  const startPinned = isFiniteNumber(start);
  const endPinned = isFiniteNumber(end);
  let lo: V | undefined;
  let hi: V | undefined;
  if (!startPinned || !endPinned) {
    const present = function* (): Generator<V | null | undefined> {
      for (const list of new Set(lists)) {
        if (Array.isArray(list)) {
          for (let i = 0; i < list.length; i++) if (i in list) yield value(list[i]);
        } else {
          for (const item of list as Generator<T>) yield value(item);
        }
      }
    };
    [lo, hi] = extent(present() as Iterable<number>) as unknown as [V | undefined, V | undefined];
  }
  return [startPinned ? start : lo, endPinned ? end : hi];
};

/**
 * `rows` without sparse holes and `null` / `undefined` slots, so charts can
 * read row fields without guarding each access. Returns `rows` itself when
 * every slot holds a row, keeping array identity for valid data.
 */
export const presentRows = <T>(rows: readonly T[]): readonly T[] => {
  for (let i = 0; i < rows.length; i++) {
    if (!(i in rows) || rows[i] == null) return rows.filter((d) => d != null);
  }
  return rows;
};
