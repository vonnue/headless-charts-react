import { describe, expect, it } from 'vitest';

import { niceDomain, zeroSpread } from '@/utils/domain';

import { numericAxisDomain } from './numericAxisDomain';

describe('numericAxisDomain (#137)', () => {
  it('uses the niced data extent for a normal numeric array', () => {
    expect(numericAxisDomain([3, 8, 5])).toEqual({
      domain: niceDomain(3, 8),
      empty: false,
      pinIgnored: false,
    });
  });

  it('does not overflow the call stack on a large finite array', () => {
    const n = 200_000;
    const values = Array.from({ length: n }, (_, i) => i + 1);
    expect(numericAxisDomain(values)).toEqual({
      domain: niceDomain(1, n),
      empty: false,
      pinIgnored: false,
    });
  });

  it('treats an empty list as the default empty domain', () => {
    expect(numericAxisDomain([])).toEqual({
      domain: [0, 1],
      empty: true,
      pinIgnored: false,
    });
    expect(numericAxisDomain([], { scale: 'log' })).toEqual({
      domain: [1, 10],
      empty: true,
      pinIgnored: false,
    });
  });

  it('treats an all-NaN list like empty, and skips NaN among finite values', () => {
    expect(numericAxisDomain([NaN, NaN])).toEqual({
      domain: [0, 1],
      empty: true,
      pinIgnored: false,
    });
    expect(numericAxisDomain([NaN], { scale: 'log' })).toEqual({
      domain: [1, 10],
      empty: true,
      pinIgnored: false,
    });
    expect(numericAxisDomain([1, NaN, 5])).toEqual({
      domain: niceDomain(1, 5),
      empty: false,
      pinIgnored: false,
    });
  });

  it('uses both pins when there is no data, including equal pins; a single pin is ignored', () => {
    expect(numericAxisDomain([], { start: 0, end: 10 })).toEqual({
      domain: [0, 10],
      empty: false,
      pinIgnored: false,
    });
    expect(numericAxisDomain([], { start: 4, end: 4 })).toEqual({
      domain: zeroSpread(4),
      empty: false,
      pinIgnored: false,
    });
    expect(numericAxisDomain([], { start: 0 })).toEqual({
      domain: [0, 1],
      empty: true,
      pinIgnored: false,
    });
    expect(numericAxisDomain([NaN], { start: 2, end: 8, scale: 'log' })).toEqual({
      domain: [2, 8],
      empty: false,
      pinIgnored: false,
    });
  });

  it('applies start/end pins over the niced extent, and ignores a pin beyond the data', () => {
    expect(numericAxisDomain([2, 8], { start: 0, end: 10 })).toEqual({
      domain: niceDomain(2, 8, { start: 0, end: 10 }),
      empty: false,
      pinIgnored: false,
    });
    expect(numericAxisDomain([10, 100], { start: 1000 })).toEqual({
      domain: niceDomain(10, 100),
      empty: false,
      pinIgnored: true,
    });
  });

  it('pads a zero-spread dimension', () => {
    expect(numericAxisDomain([5, 5])).toEqual({
      domain: zeroSpread(5),
      empty: false,
      pinIgnored: false,
    });
    expect(numericAxisDomain([100], { scale: 'log' })).toEqual({
      domain: zeroSpread(100, 'log'),
      empty: false,
      pinIgnored: false,
    });
  });
});
