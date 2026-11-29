import { describe, expect, it } from 'vitest';

import {
  DEFAULT_GAP,
  DEFAULT_RADIUS,
  collectObservations,
  packBeeswarm,
} from './layout';

const dist = (
  a: { x: number; y: number },
  b: { x: number; y: number }
) => Math.hypot(a.x - b.x, a.y - b.y);

const packed = (
  valuePx: number[],
  radius = DEFAULT_RADIUS,
  gap = DEFAULT_GAP,
  maxDodge = Infinity
) => {
  const dodge = packBeeswarm(valuePx, radius, gap, maxDodge);
  return valuePx.map((x, i) => ({ x, y: dodge[i] }));
};

const minPairwise = (pts: { x: number; y: number }[]) => {
  let min = Infinity;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      min = Math.min(min, dist(pts[i], pts[j]));
    }
  }
  return min;
};

describe('collectObservations', () => {
  it('groups finite values in first-appearance order and keeps empty groups', () => {
    const data = [
      { cat: 'B', v: 2 },
      { cat: 'A', v: 1 },
      { cat: 'B', v: 3 },
      { cat: 'C', v: NaN },
    ];
    const g = collectObservations(data, 'cat', 'v');
    expect(g.order).toEqual(['B', 'A', 'C']);
    expect(g.groups.get('B')?.map((o) => o.value)).toEqual([2, 3]);
    expect(g.groups.get('A')?.map((o) => o.value)).toEqual([1]);
    expect(g.groups.get('C')).toEqual([]);
    expect(g.invalidValues).toBe(1);
    expect(g.missingCategory).toBe(0);
  });

  it('skips sparse holes, missing categories, and non-finite values; supports nested keys and labels', () => {
    const data: ({ g?: { k: string }; val?: unknown; name?: string } | undefined)[] =
      [];
    data[0] = { g: { k: 'A' }, val: 4, name: ' ann ' };
    data[2] = { g: { k: 'A' }, val: Infinity, name: 'bad' };
    data[3] = { g: { k: 'A' }, val: 5, name: '' };
    data[4] = { val: 6 };
    data[5] = { g: { k: 'B' }, val: null };
    // hole at 1
    const g = collectObservations(data as object[], 'g.k', 'val', 'name');
    expect(g.order).toEqual(['A', 'B']);
    expect(g.groups.get('A')?.map((o) => ({ v: o.value, i: o.index, l: o.label }))).toEqual([
      { v: 4, i: 0, l: ' ann ' },
      { v: 5, i: 3, l: undefined },
    ]);
    expect(g.groups.get('B')).toEqual([]);
    expect(g.invalidValues).toBe(2); // Infinity and null
    expect(g.missingCategory).toBe(1);
  });

  it('category.order lists first, drops absent, and appends unlisted in first-appearance order', () => {
    const data = [
      { cat: 'C', v: 1 },
      { cat: 'A', v: 2 },
      { cat: 'B', v: 3 },
    ];
    const g = collectObservations(data, 'cat', 'v', undefined, ['B', 'Z', 'A', 'B']);
    expect(g.order).toEqual(['B', 'A', 'C']);
  });
});

describe('packBeeswarm', () => {
  const r = 4;
  const gap = 1;
  const minDist = 2 * r + gap;
  const eps = 1e-6;

  it('places a single point (and an empty list) at dodge 0', () => {
    expect(packBeeswarm([], r, gap, 100)).toEqual([]);
    expect(packBeeswarm([10], r, gap, 100)).toEqual([0]);
  });

  it('keeps far-apart points on the centre line', () => {
    expect(packBeeswarm([0, 100], r, gap, 100)).toEqual([0, 0]);
  });

  it('packs identical and close values without overlap, symmetrically around 0', () => {
    const pts = packed([5, 5, 5, 5, 5], r, gap, 200);
    expect(minPairwise(pts)).toBeGreaterThanOrEqual(minDist - eps);
    // First stays on the centre; later ones fan out to both sides.
    expect(pts[0].y).toBe(0);
    const ys = pts.map((p) => p.y);
    expect(ys.some((y) => y > 0)).toBe(true);
    expect(ys.some((y) => y < 0)).toBe(true);
    expect(Math.max(...ys.map(Math.abs))).toBeLessThanOrEqual(200);
  });

  it('is deterministic and preserves input-index alignment (ties keep input order)', () => {
    const values = [3, 1, 3, 2, 3];
    const a = packBeeswarm(values, r, gap, 200);
    const b = packBeeswarm(values, r, gap, 200);
    expect(a).toEqual(b);
    expect(a).toHaveLength(5);
    // The two later 3s must not sit on top of the first 3.
    const pts = values.map((x, i) => ({ x, y: a[i] }));
    expect(minPairwise(pts)).toBeGreaterThanOrEqual(minDist - eps);
    // Lowest value is placed first, on the centre line; later ties dodge.
    expect(a[1]).toBe(0);
    expect(a[0]).not.toBe(a[2]);
    expect(new Set(a).size).toBeGreaterThan(1);
  });

  it('clamps offsets to ±maxDodge, even if that allows overlap when the band is tight', () => {
    const dodge = packBeeswarm([0, 0, 0, 0, 0, 0, 0, 0], r, gap, 0);
    expect(dodge.every((y) => y === 0)).toBe(true);
    const capped = packBeeswarm([0, 0, 0, 0, 0, 0], r, gap, 6);
    expect(Math.max(...capped.map(Math.abs))).toBeLessThanOrEqual(6 + eps);
  });

  it('falls back to the default radius/gap for invalid inputs and never returns NaN', () => {
    const dodge = packBeeswarm([1, 1, 1], Number.NaN, -4, 50);
    expect(dodge.every((y) => Number.isFinite(y))).toBe(true);
    const pts = [1, 1, 1].map((x, i) => ({ x, y: dodge[i] }));
    expect(minPairwise(pts)).toBeGreaterThanOrEqual(
      2 * DEFAULT_RADIUS + DEFAULT_GAP - eps
    );
  });
});
