import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

import CometPlot from '.';
import { installResizeMocks } from '@/test-utils/resizeObserver';

type Row = { name: string; a: unknown; b: unknown };

// 800px wide, default left margin 40 and right margin 20.
const left = 40;
const right = 780;
const headX = (el: Element) => {
  const match = el.getAttribute('transform')?.match(/^translate\(([^,]+),/);
  return match ? Number(match[1]) : NaN;
};
const tailX = (el: Element) =>
  (el.getAttribute('points') ?? '').split(',').map((p) => Number(p.trim().split(/\s+/)[0]));

describe('CometPlot domain (#172)', () => {
  beforeEach(() => {
    installResizeMocks({ width: 800, height: 500 });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const draw = (data: Row[], pins: { start?: number; end?: number } = {}) =>
    render(
      <CometPlot
        id='comet-domain'
        data={data}
        y={{ key: 'name' }}
        x={{ fromKey: 'a', toKey: 'b', ...pins }}
      />
    ).container;

  const positions = (container: HTMLElement) => {
    const tails = Array.from(container.querySelectorAll('.comet-tail'));
    const heads = Array.from(container.querySelectorAll('.end-dots'));
    expect(tails.length).toBeGreaterThan(0);
    expect(heads.length).toBe(tails.length);
    return tails.map((tail, i) => ({
      tail: tailX(tail)[0],
      tailEnd: tailX(tail)[1],
      head: headX(heads[i]),
      all: [...tailX(tail), headX(heads[i])],
    }));
  };

  const cases: { name: string; data: Row[] }[] = [
    {
      name: 'mixed increasing and decreasing rows',
      data: [
        { name: 'up', a: 20, b: 60 },
        { name: 'down', a: 100, b: 0 },
      ],
    },
    {
      name: 'only decreasing rows',
      data: [
        { name: 'first', a: 100, b: 40 },
        { name: 'second', a: 60, b: 0 },
      ],
    },
    {
      name: 'numeric strings and invalid endpoints',
      data: [
        { name: 'up', a: '20', b: '60' },
        { name: 'down', a: '100', b: '0' },
        { name: 'bad', a: null, b: NaN },
        { name: 'infinite', a: Infinity, b: '' },
      ],
    },
  ];

  it.each(cases)('keeps every mark inside the plot for $name', async ({ data }) => {
    const container = draw(data);
    const expected = data.filter((d) => Number.isFinite(Number(d.a ?? NaN)) && d.a !== Infinity).length;
    const checkInside = () => {
      const marks = positions(container);
      expect(marks).toHaveLength(expected);
      for (const mark of marks) {
        for (const x of mark.all) {
          expect(Number.isFinite(x)).toBe(true);
          expect(x).toBeGreaterThanOrEqual(left - 1e-6);
          expect(x).toBeLessThanOrEqual(right + 1e-6);
        }
      }
    };
    checkInside();
    await vi.waitFor(
      () => {
        checkInside();
        const marks = positions(container);
        marks.forEach((mark, i) => {
          expect(mark.head).toBeCloseTo(left + (Number(data[i].b) / 100) * (right - left), 4);
          expect(mark.tail).toBeCloseTo(left + (Number(data[i].a) / 100) * (right - left), 4);
        });
      },
      { timeout: 4000, interval: 100 }
    );
  });

  it.each([
    { name: 'both ends', pins: { start: 0, end: 50 }, lo: 0, hi: 50 },
    { name: 'start only', pins: { start: 10, end: undefined }, lo: 10, hi: 100 },
    { name: 'end only', pins: { start: undefined, end: 200 }, lo: -20, hi: 200 },
  ])('lets explicit pins win: $name', async ({ pins, lo, hi }) => {
    const container = draw(
      [
        { name: 'up', a: 20, b: 40 },
        { name: 'down', a: 100, b: -20 },
      ],
      pins
    );
    const x = (v: number) => left + ((v - lo) / (hi - lo)) * (right - left);
    await vi.waitFor(
      () => {
        const marks = positions(container);
        expect(marks[0].tail).toBeCloseTo(x(20), 4);
        expect(marks[0].head).toBeCloseTo(x(40), 4);
        expect(marks[1].tail).toBeCloseTo(x(100), 4);
        expect(marks[1].head).toBeCloseTo(x(-20), 4);
      },
      { timeout: 4000, interval: 100 }
    );
  });
});
