import { scaleLog } from 'd3-scale';
import { describe, expect, it, vi } from 'vitest';

import {
  pinnedExtent,
  clampToDomain,
  isFiniteNumber,
  niceDomain,
  pinnedEnd,
  pinnedStart,
  logTickValues,
  resolveBound,
  zeroSpread,
} from './domain';

const assertLogTicks = (domain: [number, number]) => {
  const ticks = logTickValues(domain[0], domain[1]);
  expect(ticks.length).toBeGreaterThan(0);
  ticks.forEach((t) => {
    expect(Number.isFinite(t)).toBe(true);
    expect(t).not.toBe(0);
  });
};

describe('domain bound helpers', () => {
  it('isFiniteNumber accepts finite numbers only', () => {
    expect(isFiniteNumber(0)).toBe(true);
    expect(isFiniteNumber(-3.5)).toBe(true);
    for (const v of [NaN, Infinity, -Infinity, undefined, null, '5']) {
      expect(isFiniteNumber(v)).toBe(false);
    }
  });

  it('resolveBound keeps 0 and falls back for non-finite values', () => {
    expect(resolveBound(0, 10)).toBe(0);
    expect(resolveBound(-2, 10)).toBe(-2);
    expect(resolveBound(undefined, 10)).toBe(10);
    expect(resolveBound(NaN, 10)).toBe(10);
    expect(resolveBound(Infinity, 10)).toBe(10);
    expect(resolveBound(null, undefined)).toBeUndefined();
  });

  it('pinnedStart / pinnedEnd ignore series without a finite bound', () => {
    expect(pinnedStart([undefined, 5, NaN, 2])).toBe(2);
    expect(pinnedEnd([undefined, 5, NaN, 2])).toBe(5);
    expect(pinnedStart([0, 3])).toBe(0);
    expect(pinnedEnd([0, -3])).toBe(0);
    expect(pinnedStart([undefined, NaN])).toBeUndefined();
    expect(pinnedEnd([])).toBeUndefined();
  });
});

describe('clampToDomain', () => {
  it('clamps into the domain in either order and keeps in-range values', () => {
    expect(clampToDomain(5, [10, 20])).toBe(10);
    expect(clampToDomain(25, [10, 20])).toBe(20);
    expect(clampToDomain(15, [10, 20])).toBe(15);
    expect(clampToDomain(25, [20, 10])).toBe(20);
    expect(clampToDomain(0, [-5, 5])).toBe(0);
  });

  it('returns a non-finite value unchanged', () => {
    expect(clampToDomain(NaN, [0, 1])).toBeNaN();
  });
});

describe('zeroSpread', () => {
  it('pads a single value: linear v ± 1, log v / 10 .. v * 10', () => {
    expect(zeroSpread(5)).toEqual([4, 6]);
    expect(zeroSpread(0)).toEqual([-1, 1]);
    expect(zeroSpread(-5)).toEqual([-6, -4]);
    expect(zeroSpread(100, 'log')).toEqual([10, 1000]);
  });

  it('uses magnitude-aware linear padding when v ± 1 rounds back to v', () => {
    const [lo, hi] = zeroSpread(1e16);
    expect(lo).toBeLessThan(hi);
    expect(lo).toBe(1e16 - Math.abs(1e16) * 0.1);
    expect(hi).toBe(1e16 + Math.abs(1e16) * 0.1);
    const [nLo, nHi] = zeroSpread(-1e16);
    expect(nLo).toBeLessThan(nHi);
    expect(nLo).toBe(-1e16 - Math.abs(-1e16) * 0.1);
    expect(nHi).toBe(-1e16 + Math.abs(-1e16) * 0.1);
  });

  it('keeps both bounds finite at ±Number.MAX_VALUE (one-sided padding)', () => {
    const assertFiniteSpan = ([lo, hi]: [number, number], v: number, inner: number) => {
      expect(Number.isFinite(lo)).toBe(true);
      expect(Number.isFinite(hi)).toBe(true);
      expect(lo).toBeLessThan(hi);
      expect([lo, hi]).toEqual(v < 0 ? [v, inner] : [inner, v]);
    };
    const pad = Number.MAX_VALUE * 0.1;
    assertFiniteSpan(zeroSpread(Number.MAX_VALUE), Number.MAX_VALUE, Number.MAX_VALUE - pad);
    assertFiniteSpan(zeroSpread(-Number.MAX_VALUE), -Number.MAX_VALUE, -Number.MAX_VALUE + pad);
  });

  it('uses one-sided log padding when v * 10 overflows', () => {
    const [lo, hi] = zeroSpread(Number.MAX_VALUE, 'log');
    expect(Number.isFinite(lo)).toBe(true);
    expect(Number.isFinite(hi)).toBe(true);
    expect(lo).toBeLessThan(hi);
    expect([lo, hi]).toEqual([Number.MAX_VALUE / 10, Number.MAX_VALUE]);
  });

  it('uses one-sided log padding when v / 10 underflows to 0', () => {
    const assertOneSided = (v: number) => {
      const domain = zeroSpread(v, 'log');
      expect(Number.isFinite(domain[0])).toBe(true);
      expect(Number.isFinite(domain[1])).toBe(true);
      expect(domain[0]).toBeGreaterThan(0);
      expect(domain[1]).toBeGreaterThan(0);
      expect(domain[0]).toBeLessThan(domain[1]);
      expect(domain).toEqual([v, v * 10]);
      expect(logTickValues(domain[0], domain[1])).toEqual(domain);
    };
    assertOneSided(Number.MIN_VALUE);
    assertOneSided(Number.MIN_VALUE * 2);
  });

  it('keeps two-sided log padding when v / 10 is still positive', () => {
    const v = Number.MIN_VALUE * 10;
    const [lo, hi] = zeroSpread(v, 'log');
    expect(lo).toBeGreaterThan(0);
    expect(hi).toBeGreaterThan(0);
    expect(lo).toBeLessThan(hi);
    expect([lo, hi]).toEqual([v / 10, v * 10]);
    assertLogTicks([lo, hi]);
  });

  it('keeps a 1e-320 log pad exact; logTickValues falls back to the endpoints', () => {
    const domain = zeroSpread(1e-320, 'log');
    expect(domain).toEqual([1e-321, 1e-319]);
    expect(logTickValues(domain[0], domain[1])).toEqual(domain);
  });

  it('pads a negative log value and stays finite and non-zero at negative extremes', () => {
    expect(zeroSpread(-10, 'log')).toEqual([-100, -1]);

    const [minLo, minHi] = zeroSpread(-Number.MIN_VALUE, 'log');
    expect(Number.isFinite(minLo)).toBe(true);
    expect(Number.isFinite(minHi)).toBe(true);
    expect(minLo).not.toBe(0);
    expect(minHi).not.toBe(0);
    expect(minLo).toBeLessThan(minHi);
    expect([minLo, minHi]).toEqual([-Number.MIN_VALUE * 10, -Number.MIN_VALUE]);
    expect(logTickValues(minLo, minHi)).toEqual([minLo, minHi]);

    const [maxLo, maxHi] = zeroSpread(-Number.MAX_VALUE, 'log');
    expect(Number.isFinite(maxLo)).toBe(true);
    expect(Number.isFinite(maxHi)).toBe(true);
    expect(maxLo).not.toBe(0);
    expect(maxHi).not.toBe(0);
    expect(maxLo).toBeLessThan(maxHi);
    expect([maxLo, maxHi]).toEqual([-Number.MAX_VALUE, -Number.MAX_VALUE / 10]);
  });
});

describe('niceDomain', () => {
  it('nices a linear extent', () => {
    expect(niceDomain(0.3, 9.4)).toEqual([0, 10]);
    expect(niceDomain(0.3, 9.4, { scale: 'linear' })).toEqual([0, 10]);
  });

  it('nices a log extent on a log scale', () => {
    expect(niceDomain(2, 80, { scale: 'log' })).toEqual([1, 100]);
  });

  it('pads a flat data extent without niceing it (linear and log)', () => {
    expect(niceDomain(2.5, 2.5)).toEqual([1.5, 3.5]);
    expect(niceDomain(100, 100, { scale: 'log' })).toEqual([10, 1000]);
  });

  it('pins override the niced ends; 0 is a real pin', () => {
    expect(niceDomain(0.3, 9.4, { start: 2 })).toEqual([2, 10]);
    expect(niceDomain(0.3, 9.4, { end: 7 })).toEqual([0, 7]);
    expect(niceDomain(0.3, 9.4, { start: 0, end: 5 })).toEqual([0, 5]);
    expect(niceDomain(5, 9, { start: 0 })).toEqual([0, 9]);
  });

  it('ignores non-finite pins', () => {
    expect(
      niceDomain(0.3, 9.4, { start: NaN, end: Infinity })
    ).toEqual([0, 10]);
    expect(niceDomain(0.3, 9.4, { start: null, end: '5' })).toEqual([0, 10]);
  });

  it('pads a domain the pins collapse to one value (equal pins)', () => {
    expect(niceDomain(0.3, 9.4, { start: 5, end: 5 })).toEqual([4, 6]);
    expect(niceDomain(10, 1000, { start: 100, end: 100, scale: 'log' })).toEqual([
      10, 1000,
    ]);
  });

  it('pads a single pin that collides with the other niced end', () => {
    expect(niceDomain(0.3, 9.4, { start: 10 })).toEqual([9, 11]);
    expect(niceDomain(0.3, 9.4, { end: 0 })).toEqual([-1, 1]);
  });

  it('returns an inverted domain unchanged (callers decide what to do)', () => {
    expect(niceDomain(0.3, 9.4, { start: 20 })).toEqual([20, 10]);
  });

  it('pads a large equal pin so the linear domain is not zero-width', () => {
    const [lo, hi] = niceDomain(1, 2, { start: 1e16, end: 1e16 });
    expect(lo).toBeLessThan(hi);
    expect([lo, hi]).toEqual(zeroSpread(1e16));
  });

  it('pads a flat data extent at a large finite value the same way', () => {
    const [lo, hi] = niceDomain(1e16, 1e16);
    expect(lo).toBeLessThan(hi);
    expect([lo, hi]).toEqual(zeroSpread(1e16));
  });

  it('keeps both bounds finite for a flat extent or equal pins at ±Number.MAX_VALUE', () => {
    const assertFiniteSpan = ([lo, hi]: [number, number], expected: [number, number]) => {
      expect(Number.isFinite(lo)).toBe(true);
      expect(Number.isFinite(hi)).toBe(true);
      expect(lo).toBeLessThan(hi);
      expect([lo, hi]).toEqual(expected);
    };
    assertFiniteSpan(niceDomain(Number.MAX_VALUE, Number.MAX_VALUE), zeroSpread(Number.MAX_VALUE));
    assertFiniteSpan(
      niceDomain(-Number.MAX_VALUE, -Number.MAX_VALUE),
      zeroSpread(-Number.MAX_VALUE),
    );
    assertFiniteSpan(
      niceDomain(1, 2, { start: Number.MAX_VALUE, end: Number.MAX_VALUE }),
      zeroSpread(Number.MAX_VALUE),
    );
    assertFiniteSpan(
      niceDomain(1, 2, { start: -Number.MAX_VALUE, end: -Number.MAX_VALUE }),
      zeroSpread(-Number.MAX_VALUE),
    );
  });

  it('keeps log bounds finite and positive for a flat extent or equal pins at Number.MIN_VALUE', () => {
    const expected = zeroSpread(Number.MIN_VALUE, 'log');
    const assertMatch = (actual: [number, number]) => {
      expect(Number.isFinite(actual[0])).toBe(true);
      expect(Number.isFinite(actual[1])).toBe(true);
      expect(actual[0]).toBeGreaterThan(0);
      expect(actual[1]).toBeGreaterThan(0);
      expect(actual[0]).toBeLessThan(actual[1]);
      expect(actual).toEqual(expected);
    };
    assertMatch(niceDomain(Number.MIN_VALUE, Number.MIN_VALUE, { scale: 'log' }));
    assertMatch(
      niceDomain(1, 2, { start: Number.MIN_VALUE, end: Number.MIN_VALUE, scale: 'log' }),
    );
  });

  it('keeps a niced log domain finite, positive, and distinct at numeric extremes', () => {
    const assertUsable = (lo: number, hi: number, expected: [number, number]) => {
      const domain = niceDomain(lo, hi, { scale: 'log' });
      expect(Number.isFinite(domain[0])).toBe(true);
      expect(Number.isFinite(domain[1])).toBe(true);
      expect(domain[0]).toBeGreaterThan(0);
      expect(domain[1]).toBeGreaterThan(0);
      expect(domain[0]).toBeLessThan(domain[1]);
      expect(domain).toEqual(expected);
      const y = scaleLog().domain(domain).range([0, 100]);
      const a = y(lo);
      const b = y(hi);
      expect(Number.isFinite(a)).toBe(true);
      expect(Number.isFinite(b)).toBe(true);
      expect(a).not.toBe(b);
      assertLogTicks(domain);
    };

    // .nice() would otherwise expand the upper end to Infinity.
    assertUsable(1e308, Number.MAX_VALUE, [1e308, Number.MAX_VALUE]);
    assertUsable(1e307, Number.MAX_VALUE, [1e307, Number.MAX_VALUE]);
    assertUsable(Number.MAX_VALUE / 10, Number.MAX_VALUE, [1e307, Number.MAX_VALUE]);
    // Nearby span that .nice() can complete without overflowing stays niced.
    assertUsable(1e307, 1e308, [1e307, 1e308]);
    // .nice() would otherwise expand the lower end to 0.
    assertUsable(Number.MIN_VALUE, Number.MIN_VALUE * 10, [Number.MIN_VALUE, 1e-322]);
    assertUsable(Number.MIN_VALUE, 1e-300, [Number.MIN_VALUE, 1e-300]);
    const flatTiny = niceDomain(1e-320, 1e-320, { scale: 'log' });
    expect(flatTiny).toEqual(zeroSpread(1e-320, 'log'));
    assertLogTicks(flatTiny);
  });

  it('nices and pads strictly-negative log domains, including numeric extremes', () => {
    expect(niceDomain(-10, -10, { scale: 'log' })).toEqual([-100, -1]);
    expect(niceDomain(-80, -2, { scale: 'log' })).toEqual([-100, -1]);

    const flatMin = niceDomain(-Number.MIN_VALUE, -Number.MIN_VALUE, { scale: 'log' });
    expect(flatMin).toEqual(zeroSpread(-Number.MIN_VALUE, 'log'));
    expect(Number.isFinite(flatMin[0])).toBe(true);
    expect(Number.isFinite(flatMin[1])).toBe(true);
    expect(flatMin[0]).not.toBe(0);
    expect(flatMin[1]).not.toBe(0);
    expect(flatMin[0]).toBeLessThan(flatMin[1]);

    const domain = niceDomain(-Number.MAX_VALUE, -1e308, { scale: 'log' });
    expect(Number.isFinite(domain[0])).toBe(true);
    expect(Number.isFinite(domain[1])).toBe(true);
    expect(domain[0]).not.toBe(0);
    expect(domain[1]).not.toBe(0);
    expect(domain[0]).toBeLessThan(domain[1]);
    expect(domain).toEqual([-Number.MAX_VALUE, -1e308]);
    const y = scaleLog().domain(domain).range([0, 100]);
    const a = y(-Number.MAX_VALUE);
    const b = y(-1e308);
    expect(Number.isFinite(a)).toBe(true);
    expect(Number.isFinite(b)).toBe(true);
    expect(a).not.toBe(b);
  });

  it('logTickValues does not throw, and does not widen the domain, from 1e-323 through 1e-300', () => {
    for (let e = -323; e <= -300; e++) {
      const v = 10 ** e;
      const flat = zeroSpread(v, 'log');
      expect(flat[0]).not.toBe(0);
      expect(flat[1]).not.toBe(0);
      expect(flat[0]).toBeLessThan(flat[1]);
      expect(Math.max(Math.abs(flat[0]), Math.abs(flat[1]))).toBe(v * 10);
      assertLogTicks(flat);
      if (Number.isFinite(3 * v)) {
        const niced = niceDomain(v, 3 * v, { scale: 'log' });
        expect(niced[0]).toBeLessThan(niced[1]);
        assertLogTicks(niced);
      }

      const nFlat = zeroSpread(-v, 'log');
      expect(nFlat[0]).not.toBe(0);
      expect(nFlat[1]).not.toBe(0);
      expect(nFlat[0]).toBeLessThan(nFlat[1]);
      assertLogTicks(nFlat);
      if (Number.isFinite(3 * v)) {
        const nNiced = niceDomain(-3 * v, -v, { scale: 'log' });
        expect(nNiced[0]).toBeLessThan(nNiced[1]);
        assertLogTicks(nNiced);
      }
    }
  });

  it('logTickValues falls back to the endpoints when scaleLog().ticks() would throw', () => {
    const lo = 1e-320;
    const hi = 2e-320;
    expect(() => scaleLog().domain([lo, hi]).ticks()).toThrow(RangeError);
    expect(logTickValues(lo, hi)).toEqual([lo, hi]);
    expect(logTickValues(1, 100)).toEqual(scaleLog().domain([1, 100]).ticks());
  });
});

describe('pinnedExtent (#148)', () => {
  const rows = [{ x: 3 }, { x: 1 }, { x: 7 }];

  it('unions the extents of several lists and skips holes and nulls', () => {
    // eslint-disable-next-line no-sparse-arrays
    const sparse = [{ x: 9 }, , { x: null }] as Array<{ x: number | null }>;
    expect(pinnedExtent([rows, sparse], (d) => d.x)).toEqual([1, 9]);
  });

  it('lets finite pins win and ignores non-finite ones', () => {
    expect(pinnedExtent([rows], (d) => d.x, 0, Number.NaN)).toEqual([0, 7]);
    expect(pinnedExtent([rows], (d) => d.x, undefined, 10)).toEqual([1, 10]);
  });

  it('does not walk the rows when both ends are pinned', () => {
    const value = () => {
      throw new Error('should not run');
    };
    expect(pinnedExtent([rows], value, 2, 5)).toEqual([2, 5]);
  });

  it('walks a list passed twice once', () => {
    const value = vi.fn((d: { x: number }) => d.x);
    expect(pinnedExtent([rows, rows], value)).toEqual([1, 7]);
    expect(value).toHaveBeenCalledTimes(rows.length);
  });

  it('returns undefined ends for no values', () => {
    expect(pinnedExtent([[]], (d: { x: number }) => d.x)).toEqual([undefined, undefined]);
  });

  it('returns Date extents for time accessors and lets a pinned end win', () => {
    const rows = [{ t: '2020-03-01' }, { t: '2020-01-01' }, { t: '2020-02-01' }];
    const toDate = (d: { t: string }) => new Date(d.t);
    expect(pinnedExtent([rows], toDate)).toEqual([
      new Date('2020-01-01'),
      new Date('2020-03-01'),
    ]);
    const end = new Date('2020-12-31').getTime();
    expect(pinnedExtent([rows], toDate, undefined, end)).toEqual([
      new Date('2020-01-01'),
      end,
    ]);
  });

  it('ignores invalid dates in a time extent', () => {
    const rows = [{ t: 'bad' }, { t: '2020-01-01' }, { t: '2020-02-01' }];
    expect(pinnedExtent([rows], (d) => new Date(d.t))).toEqual([
      new Date('2020-01-01'),
      new Date('2020-02-01'),
    ]);
  });

  it('coerces numeric strings and ignores rows the accessor drops', () => {
    const rows = [{ x: '4' }, { x: '' }, { x: '2' }, { x: 'abc' }];
    const value = (d: { x: string }) =>
      d.x.trim() !== '' && Number.isFinite(Number(d.x)) ? Number(d.x) : undefined;
    expect(pinnedExtent([rows], value)).toEqual([2, 4]);
  });

  it('walks the rows when only one end is pinned', () => {
    const value = vi.fn((d: { x: number }) => d.x);
    expect(pinnedExtent([rows], value, 0)).toEqual([0, 7]);
    expect(value).toHaveBeenCalledTimes(rows.length);
  });
});
