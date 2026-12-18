import { afterEach, describe, expect, it, vi } from 'vitest';

import { resetDevWarnings } from '@/utils/devEnvironment';

import {
  resolveSurplusBaseline,
  segmentLinePath,
  signRunPaths,
  splitSegments,
  splitSignRuns,
  type SurplusPoint,
} from './surplusDeficit';

const pt = (x: number, v: number, r = 0) => ({ x, v, r });

describe('splitSegments', () => {
  const rows = [
    { x: 1, v: 1 },
    { x: 2, v: null as number | null },
    { x: 3, v: 3 },
    { x: 4, v: 4 },
    { x: 4, v: 5 },
    { x: 5, v: 6 },
  ];
  it('breaks at invalid rows and between consecutive equal x', () => {
    const segments = splitSegments(rows, (d) => d.v !== null, (d) => d.x);
    expect(segments.map((s) => s.map((d) => d.v))).toEqual([[1], [3, 4], [5, 6]]);
  });
});

describe('splitSignRuns', () => {
  it('splits a sign change at t = d_i / (d_i - d_i+1)', () => {
    // +3 → −1: t = 3/4, x = 0 + 0.75 * 4 = 3.
    const { positive, negative } = splitSignRuns([pt(0, 3), pt(4, -1)]);
    expect(positive).toHaveLength(1);
    expect(negative).toHaveLength(1);
    expect(positive[0][1]).toMatchObject({ x: 3, v: 0, r: 0 });
    expect(negative[0][0]).toMatchObject({ x: 3, v: 0, r: 0 });
  });

  it('puts the crossing on the interpolated reference between two series', () => {
    // d: +2 → −2, t = 0.5; reference 0 → 4 so r(x_c) = 2.
    const { positive, negative } = splitSignRuns([pt(0, 2, 0), pt(2, 2, 4)]);
    expect(positive[0][1]).toMatchObject({ x: 1, v: 2, r: 2 });
    expect(negative[0][0]).toMatchObject({ x: 1, v: 2, r: 2 });
  });

  it('keeps a touch in one polygon that pinches to zero', () => {
    const { positive, negative } = splitSignRuns([pt(0, 2), pt(1, 0), pt(2, 3)]);
    expect(positive).toHaveLength(1);
    expect(positive[0]).toHaveLength(3);
    expect(negative).toHaveLength(0);
  });

  it('draws no fill over a run on the reference', () => {
    const { positive, negative } = splitSignRuns([
      pt(0, 2),
      pt(1, 0),
      pt(2, 0),
      pt(3, -2),
    ]);
    expect(positive).toHaveLength(1);
    expect(positive[0].map((p) => p.x)).toEqual([0, 1]);
    expect(negative).toHaveLength(1);
    expect(negative[0].map((p) => p.x)).toEqual([2, 3]);
  });

  it('draws nothing for a segment on the reference or a lone point', () => {
    expect(splitSignRuns([pt(0, 0), pt(1, 0)])).toEqual({ positive: [], negative: [] });
    expect(splitSignRuns([pt(0, 5)])).toEqual({ positive: [], negative: [] });
  });

  describe('extreme finite values', () => {
    const MAX = Number.MAX_VALUE;
    const allFinite = (runs: { positive: SurplusPoint[][]; negative: SurplusPoint[][] }) =>
      [...runs.positive, ...runs.negative]
        .flat()
        .every((p) => Number.isFinite(p.x) && Number.isFinite(p.v) && Number.isFinite(p.r));
    const pathsFinite = (runs: { positive: SurplusPoint[][]; negative: SurplusPoint[][] }) => {
      const d =
        signRunPaths(runs.positive, (x) => x, (v) => v) +
        signRunPaths(runs.negative, (x) => x, (v) => v);
      return !d.includes('NaN') && !d.includes('Infinity');
    };

    it.each([MAX, 1e308])(
      'splits two series crossing between ±%d at the midpoint without NaN',
      (m) => {
        const runs = splitSignRuns([
          { x: 0, v: m, r: -m },
          { x: 1, v: -m, r: m },
        ]);
        expect(runs.positive).toHaveLength(1);
        expect(runs.negative).toHaveLength(1);
        expect(runs.positive[0][1].x).toBeCloseTo(0.5, 12);
        expect(runs.positive[0][1].r).toBe(0);
        expect(allFinite(runs)).toBe(true);
        expect(pathsFinite(runs)).toBe(true);
      }
    );

    it('keeps the crossing finite when the reference swings from -MAX to +MAX', () => {
      const runs = splitSignRuns([
        { x: 0, v: 0, r: -MAX },
        { x: 1, v: -1, r: MAX },
      ]);
      // d: +MAX → -MAX − 1, crossing at the midpoint, reference 0.
      expect(runs.positive).toHaveLength(1);
      expect(runs.negative).toHaveLength(1);
      const cross = runs.positive[0][1];
      expect(cross.x).toBeCloseTo(0.5, 12);
      expect(cross.r).toBe(0);
      expect(allFinite(runs)).toBe(true);
      expect(pathsFinite(runs)).toBe(true);
    });

    it.each([MAX, 1e308])(
      'crosses baseline 0 from +%d to -%d at the midpoint, not at x = 0',
      (m) => {
        const runs = splitSignRuns([
          { x: 0, v: m, r: 0 },
          { x: 1, v: -m, r: 0 },
        ]);
        expect(runs.positive).toHaveLength(1);
        expect(runs.negative).toHaveLength(1);
        expect(runs.positive[0][1].x).toBeCloseTo(0.5, 12);
        expect(runs.negative[0][0].x).toBeCloseTo(0.5, 12);
        expect(pathsFinite(runs)).toBe(true);
      }
    );

    it('splits tiny ±1e-200 values instead of losing them to underflow', () => {
      const runs = splitSignRuns([
        { x: 0, v: 1e-200, r: 0 },
        { x: 1, v: -1e-200, r: 0 },
      ]);
      expect(runs.positive).toHaveLength(1);
      expect(runs.negative).toHaveLength(1);
      expect(runs.positive[0][1].x).toBeCloseTo(0.5, 12);

      const between = splitSignRuns([
        { x: 0, v: 1e-200, r: -1e-200 },
        { x: 1, v: -1e-200, r: 1e-200 },
      ]);
      expect(between.positive).toHaveLength(1);
      expect(between.negative).toHaveLength(1);
      expect(between.positive[0][1].x).toBeCloseTo(0.5, 12);
    });
  });

  it('handles several crossings', () => {
    const { positive, negative } = splitSignRuns([
      pt(0, 1),
      pt(1, -1),
      pt(2, 1),
      pt(3, -1),
    ]);
    expect(positive).toHaveLength(2);
    expect(negative).toHaveLength(2);
  });
});

describe('paths', () => {
  it('closes each sign polygon along the series and back along the reference', () => {
    const d = signRunPaths([[pt(0, 2, 1), pt(1, 3, 1)]], (x) => x * 10, (v) => -v);
    expect(d).toBe('M0,-2L10,-3L10,-1L0,-1Z');
  });

  it('draws one subpath per segment and skips lone points', () => {
    const d = segmentLinePath(
      [[pt(0, 1), pt(1, 2)], [pt(2, 3)], [pt(3, 4), pt(4, 5)]],
      (p) => p.x,
      (p) => p.v
    );
    expect(d).toBe('M0,1L1,2M3,4L4,5');
  });
});

describe('resolveSurplusBaseline', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetDevWarnings();
  });

  it('accepts omitted, finite numbers and { key }', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(resolveSurplusBaseline(undefined, 'a')).toEqual({ kind: 'number', value: 0 });
    expect(resolveSurplusBaseline(-5, 'a')).toEqual({ kind: 'number', value: -5 });
    expect(resolveSurplusBaseline({ key: 'plan' }, 'a')).toEqual({ kind: 'series', key: 'plan' });
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([NaN, Infinity, '5', { key: '' }, { key: 3 }, null, {}])(
    'falls back to 0 with a warning for %j',
    (bad) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      expect(resolveSurplusBaseline(bad, 'bad')).toEqual({ kind: 'number', value: 0 });
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toMatch(
        /^\[headless-charts\] AreaChart#bad: surplusDeficit\.baseline .* is not a finite number or \{ key \}; using 0\.$/
      );
    }
  );
});
