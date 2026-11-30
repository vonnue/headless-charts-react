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
 * Safe log-tick magnitude. d3-scale's log `ticks()` often finds too few
 * decade ticks on a tiny domain and falls back to linear `ticks(lo, hi, n)`.
 * That step is about `(hi - lo) / n`; `tickIncrement` then computes
 * `10 ** -power`, which overflows to `Infinity` once the step is below about
 * `1e-308`, and `new Array(n)` throws `RangeError: Invalid array length`.
 * Lifting only to `Number`'s min normal (`2^-1022`) leaves a span around
 * `1e-308` and still throws (e.g. flat `1e-314`). `1e-300` leaves enough
 * headroom for D3's default tick count.
 */
const MIN_LOG_TICK = 1e-300;

/**
 * If both ends of a same-sign log domain are below {@link MIN_LOG_TICK},
 * extend the larger-magnitude end to `±MIN_LOG_TICK` so D3 can emit ticks,
 * while keeping the data end in the domain.
 */
const sanitizeLogDomain = (lo: number, hi: number): [number, number] => {
  if (!((lo > 0 && hi > 0) || (lo < 0 && hi < 0))) return [lo, hi];
  if (Math.max(Math.abs(lo), Math.abs(hi)) >= MIN_LOG_TICK) return [lo, hi];
  const lifted = (lo < 0 ? -1 : 1) * MIN_LOG_TICK;
  if (lo <= hi) return lo > 0 ? [lo, lifted] : [lifted, hi];
  return lo > 0 ? [lifted, hi] : [lo, lifted];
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
 *
 * A log domain whose larger-magnitude end is below {@link MIN_LOG_TICK}
 * (e.g. flat `Number.MIN_VALUE`, `1e-320`, or `1e-314`) is then extended
 * to reach `±1e-300` so `scaleLog().ticks()` does not throw.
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
  return scale === 'log' ? sanitizeLogDomain(lo, hi) : [lo, hi];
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
 * 4. A log domain whose larger-magnitude end is below {@link MIN_LOG_TICK}
 *    is extended to reach `±1e-300` so `scaleLog().ticks()` does not throw.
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
  const result: [number, number] = dLo === dHi ? zeroSpread(dLo, scale) : [dLo, dHi];
  return scale === 'log' ? sanitizeLogDomain(result[0], result[1]) : result;
};
