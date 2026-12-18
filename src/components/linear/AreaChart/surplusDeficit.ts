import { isFiniteNumber } from '@/utils/domain';
import { warnOnceInDev } from '@/utils/devEnvironment';

/**
 * Surplus/deficit helpers for AreaChart (#104): baseline resolution, segment
 * splitting and the sign-split fill geometry.
 */

/** A fixed value, or another series in the same rows, picked by its data key. */
export type AreaSurplusDeficitBaseline = number | { key: string };

export interface AreaSurplusDeficitConfig {
  /**
   * The reference the sign is measured against.
   * - omitted: `0`.
   * - a finite number: that constant value, drawn as a dashed reference line.
   * - `{ key }`: the series stored under that data key in each row. Both
   *   lines are drawn, and the fill is positive where the `y` series is
   *   above the reference series.
   * Any other value (NaN, ±Infinity, a numeric string, an object without a
   * string `key`) falls back to `0` with a dev warning.
   */
  baseline?: AreaSurplusDeficitBaseline;
  /**
   * CSS class for the fill where the series is above the baseline.
   * Default `'text-green-600'`. Merged over
   * `'surplus fill-current stroke-none [fill-opacity:50%]'`.
   */
  positiveClassName?: string;
  /**
   * CSS class for the fill where the series is below the baseline.
   * Default `'text-red-600'`. Merged over
   * `'deficit fill-current stroke-none [fill-opacity:50%]'`.
   */
  negativeClassName?: string;
  /**
   * CSS class for the dashed reference line drawn at a numeric baseline.
   * Default `'text-gray-500'`. Merged over
   * `'baseline stroke-current fill-none'`; the dash pattern is
   * `stroke-dasharray="4 3"` and the width is 1px. Ignored when the
   * baseline is a series.
   */
  baselineClassName?: string;
  /**
   * Draw the dashed reference line for a numeric baseline. Default `true`.
   * Ignored when the baseline is a series, because the reference series is
   * always drawn.
   */
  showBaseline?: boolean;
}

/** Resolved reference: a constant, or a series key. */
export type SurplusReference =
  | { kind: 'number'; value: number }
  | { kind: 'series'; key: string };

/** One row of a fill segment, in data space (`x` is ms on a time axis). */
export interface SurplusPoint {
  x: number;
  /** Compared-series value. */
  v: number;
  /** Reference value at the same x. */
  r: number;
}

const describe = (value: unknown): string => {
  if (typeof value === 'object' && value !== null) {
    try {
      return JSON.stringify(value) ?? String(value);
    } catch {
      return String(value);
    }
  }
  return typeof value === 'string' ? JSON.stringify(value) : String(value);
};

/**
 * Resolves `surplusDeficit.baseline`. Omitted is 0; a finite number is
 * itself; `{ key }` with a non-empty string key is that series. Anything
 * else falls back to 0 with a dev warning.
 */
export const resolveSurplusBaseline = (
  baseline: unknown,
  chartId: string
): SurplusReference => {
  if (baseline === undefined) return { kind: 'number', value: 0 };
  if (isFiniteNumber(baseline)) return { kind: 'number', value: baseline };
  if (typeof baseline === 'object' && baseline !== null) {
    const key = (baseline as { key?: unknown }).key;
    if (typeof key === 'string' && key !== '') return { kind: 'series', key };
  }
  const shown = describe(baseline);
  warnOnceInDev(
    `AreaChart#${chartId}:surplus-baseline:${shown}`,
    `[headless-charts] AreaChart#${chartId}: surplusDeficit.baseline ${shown} is not a finite number or { key }; using 0.`
  );
  return { kind: 'number', value: 0 };
};

/**
 * Splits rows (data order, sparse holes already skipped) into maximal runs
 * of consecutive `valid` rows. Invalid rows break a run, and so do two
 * consecutive valid rows with equal `xOf` (no line can be drawn across zero
 * x distance).
 */
export const splitSegments = <T>(
  rows: readonly T[],
  valid: (d: T) => boolean,
  xOf: (d: T) => number
): T[][] => {
  const segments: T[][] = [];
  let current: T[] = [];
  const flush = () => {
    if (current.length > 0) segments.push(current);
    current = [];
  };
  for (const d of rows) {
    if (!valid(d)) {
      flush();
      continue;
    }
    if (current.length > 0 && xOf(current[current.length - 1]) === xOf(d)) {
      flush();
    }
    current.push(d);
  }
  flush();
  return segments;
};

/** Straight-line path through segments, one subpath each; lone points draw nothing. */
export const segmentLinePath = <P>(
  segments: readonly (readonly P[])[],
  px: (p: P) => number,
  py: (p: P) => number
): string =>
  segments
    .filter((segment) => segment.length >= 2)
    .map((segment) =>
      segment
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${px(p)},${py(p)}`)
        .join('')
    )
    .join('');

/**
 * Splits one fill segment into positive (surplus) and negative (deficit)
 * polygons, as runs of points along the series/reference pair.
 *
 * Between consecutive points whose sign (`v` vs `r`) changes, the crossing
 * `t = d_i / (d_i − d_{i+1})` is inserted, on the reference. After that every
 * piece has one sign: + (both ends ≥ 0), − (both ends ≤ 0) or 0 (both ends
 * on the reference: no fill). Consecutive pieces of the same sign form one
 * polygon; a touch (reaching the reference and staying on the same side)
 * stays in one polygon, which pinches to zero there.
 */
export const splitSignRuns = (
  points: readonly SurplusPoint[]
): { positive: SurplusPoint[][]; negative: SurplusPoint[][] } => {
  const positive: SurplusPoint[][] = [];
  const negative: SurplusPoint[][] = [];
  if (points.length < 2) return { positive, negative };

  // Signs compare `v` with `r` directly: `v − r` can overflow to ±Infinity
  // for extreme finite values (±MAX_VALUE) or underflow for tiny ones (±1e-200).
  const above = (p: SurplusPoint) => p.v > p.r;
  const below = (p: SurplusPoint) => p.v < p.r;

  const augmented: SurplusPoint[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if ((above(a) && below(b)) || (below(a) && above(b))) {
      // Scale by the largest magnitude so no intermediate overflows:
      // |da|, |db| <= 2. Same ratio as t = d_i / (d_i − d_{i+1}).
      const scale =
        Math.max(Math.abs(a.v), Math.abs(a.r), Math.abs(b.v), Math.abs(b.r)) ||
        1;
      const da = a.v / scale - a.r / scale;
      const db = b.v / scale - b.r / scale;
      const t = da / (da - db);
      // Reference value at the crossing (the series meets it there).
      const rc = (a.r / scale + t * (b.r / scale - a.r / scale)) * scale;
      augmented.push({ x: a.x + t * (b.x - a.x), v: rc, r: rc });
    }
    augmented.push(b);
  }

  let run: SurplusPoint[] = [];
  let runSign = 0;
  const flush = () => {
    if (run.length >= 2 && runSign !== 0) {
      (runSign > 0 ? positive : negative).push(run);
    }
    run = [];
    runSign = 0;
  };
  for (let i = 1; i < augmented.length; i++) {
    const a = augmented[i - 1];
    const b = augmented[i];
    const sign =
      a.v === a.r && b.v === b.r
        ? 0
        : !below(a) && !below(b)
          ? 1
          : !above(a) && !above(b)
            ? -1
            : 0;
    if (sign === 0 || sign !== runSign) flush();
    if (sign !== 0) {
      if (run.length === 0) run.push(a);
      run.push(b);
      runSign = sign;
    }
  }
  flush();
  return { positive, negative };
};

/**
 * Closed polygon paths for sign runs: along the series, back along the
 * reference. `px` / `py` map data space to pixels.
 */
export const signRunPaths = (
  runs: readonly (readonly SurplusPoint[])[],
  px: (x: number) => number,
  py: (v: number) => number
): string =>
  runs
    .map(
      (run) =>
        run
          .map((p, i) => `${i === 0 ? 'M' : 'L'}${px(p.x)},${py(p.v)}`)
          .join('') +
        [...run]
          .reverse()
          .map((p) => `L${px(p.x)},${py(p.r)}`)
          .join('') +
        'Z'
    )
    .join('');
