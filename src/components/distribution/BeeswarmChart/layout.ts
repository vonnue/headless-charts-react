/**
 * Pure grouping and deterministic beeswarm dodge for BeeswarmChart.
 * No d3-selection or React, so the packing rule can be unit-tested and
 * changed in one place. There is no force simulation and no randomness.
 */
import { deepValue } from '@/utils';
import { isFiniteNumber } from '@/utils/domain';

export const DEFAULT_RADIUS = 4;
export const DEFAULT_GAP = 1;

export interface Observation<TRow = unknown> {
  /** Index in the input array (sparse holes are not represented). */
  index: number;
  category: string;
  value: number;
  /** Present only when a label key was given and the cell is non-empty. */
  label?: string;
  row: TRow;
}

export interface GroupedObservations<TRow = unknown> {
  /** Ordered group labels (first appearance, then `order` override). */
  order: string[];
  /** Observations per group (finite values only). Empty groups are kept. */
  groups: Map<string, Observation<TRow>[]>;
  /** Count of rows whose value was not finite (excluded). */
  invalidValues: number;
  /** Count of rows skipped for a null/undefined category. */
  missingCategory: number;
}

/**
 * Groups rows by `String(deepValue(row, categoryKey))`. Groups appear in
 * first-appearance order; `order` moves listed groups first (absent ones
 * dropped). Sparse array holes are skipped. A group whose rows all have
 * non-finite values still exists, with zero observations.
 */
export const collectObservations = <TRow,>(
  data: readonly TRow[],
  categoryKey: string,
  valueKey: string,
  labelKey?: string,
  order?: readonly string[]
): GroupedObservations<TRow> => {
  const groups = new Map<string, Observation<TRow>[]>();
  let invalidValues = 0;
  let missingCategory = 0;
  for (let i = 0; i < data.length; i++) {
    if (!(i in data)) continue;
    const row = data[i];
    const c = deepValue(row, categoryKey);
    if (c === null || c === undefined) {
      missingCategory++;
      continue;
    }
    const key = String(c);
    if (!groups.has(key)) groups.set(key, []);
    const raw = deepValue(row, valueKey);
    if (!isFiniteNumber(raw)) {
      invalidValues++;
      continue;
    }
    const labelRaw =
      labelKey !== undefined ? deepValue(row, labelKey) : undefined;
    const label =
      labelRaw === null || labelRaw === undefined || labelRaw === ''
        ? undefined
        : String(labelRaw);
    groups.get(key)!.push({
      index: i,
      category: key,
      value: raw,
      ...(label !== undefined ? { label } : {}),
      row,
    });
  }
  const seen = [...groups.keys()];
  const listed = (order ?? []).filter(
    (k, i, a) => groups.has(k) && a.indexOf(k) === i
  );
  const ordered = [...listed, ...seen.filter((k) => !listed.includes(k))];
  return { order: ordered, groups, invalidValues, missingCategory };
};

/**
 * Deterministic beeswarm dodge: place each point, in ascending `valuePx`
 * order (input index for ties), at the offset from the group centre that is
 * closest to 0 and keeps centre-to-centre distance ≥ `2 * radius + gap`
 * from already-placed points in the same group.
 *
 * Placement itself is unconstrained. Afterwards, each cluster of points
 * that interact along the value axis (adjacent centres closer than
 * `minDist`) is recentred so it sits inside `[-maxDodge, maxDodge]`,
 * when the cluster's extent fits in the band. Already in-band clusters
 * are left alone, so unconstrained packing is unchanged. That way two
 * dots that can sit at the band edges are not collapsed onto each
 * other by a late clamp. Only when a cluster is taller than the band
 * are offsets then clamped, which may allow overlap.
 *
 * Returns one dodge offset per input index (not in sorted order). There is
 * no jitter and no simulation; the same inputs always produce the same
 * offsets.
 */
export const packBeeswarm = (
  valuePx: readonly number[],
  radius: number,
  gap: number,
  maxDodge: number
): number[] => {
  const n = valuePx.length;
  const dodge = new Array<number>(n).fill(0);
  if (n === 0) return dodge;

  const r = isFiniteNumber(radius) && radius >= 0 ? radius : DEFAULT_RADIUS;
  const pad = isFiniteNumber(gap) && gap >= 0 ? gap : DEFAULT_GAP;
  const minDist = 2 * r + pad;
  const minDist2 = minDist * minDist;
  const cap = isFiniteNumber(maxDodge) && maxDodge >= 0 ? maxDodge : Infinity;
  const eps = 1e-6;

  const order = valuePx
    .map((_, i) => i)
    .sort((a, b) => {
      const d = valuePx[a] - valuePx[b];
      return d !== 0 ? d : a - b;
    });

  const placed: { i: number; x: number; y: number }[] = [];
  let windowStart = 0;

  const intersects = (x: number, y: number): boolean => {
    for (let k = windowStart; k < placed.length; k++) {
      const a = placed[k];
      const dx = a.x - x;
      const dy = a.y - y;
      if (minDist2 - eps > dx * dx + dy * dy) return true;
    }
    return false;
  };

  for (const i of order) {
    const x = valuePx[i];
    while (windowStart < placed.length && placed[windowStart].x < x - minDist) {
      windowStart++;
    }

    let y = 0;
    if (intersects(x, 0)) {
      y = Infinity;
      for (let k = windowStart; k < placed.length; k++) {
        const a = placed[k];
        const dx = a.x - x;
        const dx2 = dx * dx;
        if (dx2 < minDist2) {
          const dy = Math.sqrt(Math.max(0, minDist2 - dx2));
          for (const cand of [a.y + dy, a.y - dy]) {
            if (
              !intersects(x, cand) &&
              Math.abs(cand) < Math.abs(y) - eps
            ) {
              y = cand;
            }
          }
        }
      }
      if (!Number.isFinite(y)) y = 0;
    }

    // Keep the unconstrained offset for now; in-band fitting happens
    // per cluster below, so two dots that still fit are not clamped
    // onto each other.
    dodge[i] = y;
    placed.push({ i, x, y });
  }

  if (Number.isFinite(cap) && placed.length > 0) {
    const idx = placed
      .map((_, k) => k)
      .sort((a, b) => placed[a].x - placed[b].x);

    const fitCluster = (from: number, to: number) => {
      let yMin = Infinity;
      let yMax = -Infinity;
      for (let t = from; t < to; t++) {
        const y = placed[idx[t]].y;
        if (y < yMin) yMin = y;
        if (y > yMax) yMax = y;
      }
      // Already in-band: keep the unconstrained packing (first dot
      // stays on the centre line). Otherwise centre the cluster; if
      // it is still taller than the band, clamp and allow overlap.
      const s =
        yMin >= -cap - eps && yMax <= cap + eps
          ? 0
          : -(yMin + yMax) / 2;
      for (let t = from; t < to; t++) {
        let y = placed[idx[t]].y + s;
        if (y > cap) y = cap;
        else if (y < -cap) y = -cap;
        dodge[placed[idx[t]].i] = y;
      }
    };

    let start = 0;
    for (let t = 1; t <= idx.length; t++) {
      const split =
        t === idx.length ||
        minDist2 - eps <=
          (placed[idx[t]].x - placed[idx[t - 1]].x) ** 2;
      if (split) {
        fitCluster(start, t);
        start = t;
      }
    }
  }

  return dodge;
};
