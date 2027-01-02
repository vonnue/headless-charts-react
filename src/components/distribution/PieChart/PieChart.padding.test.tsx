import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { arc } from 'd3';
import { select } from 'd3-selection';

import PieChart from '.';
import { installResizeMocks } from '@/test-utils/resizeObserver';

type Slice = { startAngle: number; endAngle: number; padAngle: number };

const data = [
  { name: 'a', value: 1 },
  { name: 'b', value: 1 },
  { name: 'c', value: 1 },
];

const degrees = (radians: number) => (radians * 180) / Math.PI;

const draw = (props: Partial<Parameters<typeof PieChart>[0]> = {}) => {
  render(
    <PieChart
      id='pie-padding'
      data={data}
      nameKey='name'
      valueKey='value'
      sort={false}
      {...props}
    />
  );
  return Array.from(
    document.querySelectorAll<SVGPathElement>('#pie-padding path')
  ).map((path) => ({
    slice: select<SVGPathElement, Slice>(path).datum(),
    d: path.getAttribute('d') ?? '',
  }));
};

// Outer-arc endpoints of a rendered pie or donut path.
const outerAngles = (d: string) => {
  const m = /M([^A]+)A([^LZA]+)/.exec(d);
  const n = (s: string) =>
    (s.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number);
  if (!m) throw new Error(`Unexpected path: ${d}`);
  const start = n(m[1]);
  const end = n(m[2]);
  return [
    degrees(Math.atan2(start[0], -start[1])),
    degrees(Math.atan2(end[5], -end[6])),
  ];
};

const difference = (a: number, b: number) => {
  const d = (((a - b) % 360) + 360) % 360;
  return d > 180 ? d - 360 : d;
};

describe('PieChart paddingAngle (#180)', () => {
  beforeEach(() => {
    installResizeMocks({ width: 800, height: 500 });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    { label: '10 degrees', paddingAngle: 10, expected: 10, startAngle: 0, endAngle: 360 },
    { label: 'default 2 degrees', paddingAngle: undefined, expected: 2, startAngle: 0, endAngle: 360 },
    { label: '1 degree', paddingAngle: 1, expected: 1, startAngle: 0, endAngle: 360 },
    { label: 'zero', paddingAngle: 0, expected: 0, startAngle: 0, endAngle: 360 },
    { label: 'upward semicircle', paddingAngle: 10, expected: 10, startAngle: -90, endAngle: 90 },
    { label: 'left-facing semicircle', paddingAngle: 10, expected: 10, startAngle: -180, endAngle: 0 },
    { label: 'reversed semicircle', paddingAngle: 10, expected: 10, startAngle: 90, endAngle: -90 },
    { label: 'NaN fallback', paddingAngle: NaN, expected: 2, startAngle: 0, endAngle: 360 },
    { label: 'Infinity fallback', paddingAngle: Infinity, expected: 2, startAngle: 0, endAngle: 360 },
  ])('gives each slice padding in degrees: $label', ({ paddingAngle, expected, startAngle, endAngle }) => {
    const slices = draw({ paddingAngle, startAngle, endAngle });
    expect(slices).toHaveLength(3);
    const direction = endAngle < startAngle ? -1 : 1;
    const span = Math.abs(endAngle - startAngle) / 3;

    slices.forEach(({ slice, d }, i) => {
      expect(degrees(slice.padAngle)).toBeCloseTo(expected);
      const start = startAngle + direction * i * span;
      expect(degrees(slice.startAngle)).toBeCloseTo(start);
      expect(degrees(slice.endAngle)).toBeCloseTo(start + direction * span);

      // The pie's outer arc is inset by half the padding on each side.
      const [renderedStart, renderedEnd] = outerAngles(d);
      expect(
        difference(renderedStart, start + direction * (expected / 2))
      ).toBeCloseTo(0);
      expect(
        difference(renderedEnd, start + direction * (span - expected / 2))
      ).toBeCloseTo(0);
    });

    if (startAngle === -90 && endAngle === 90) {
      expect(
        document.querySelector('#pie-padding g[transform]')?.getAttribute('transform')
      ).toBe('translate(400,460)');
    } else if (startAngle === -180 && endAngle === 0) {
      expect(
        document.querySelector('#pie-padding g[transform]')?.getAttribute('transform')
      ).toBe('translate(505,250)');
    } else if (endAngle - startAngle === 360) {
      expect(
        document.querySelector('#pie-padding g[transform]')?.getAttribute('transform')
      ).toBe('translate(400,250)');
    }
  }, 2000);

  it.each([
    { paddingAngle: 45, startAngle: 0, endAngle: 360, innerRadius: 0 },
    { paddingAngle: 360, startAngle: 0, endAngle: 360, innerRadius: 0 },
    { paddingAngle: 350, startAngle: 0, endAngle: 360, innerRadius: 0.5 },
    { paddingAngle: 360, startAngle: 90, endAngle: -90, innerRadius: 0 },
  ])('draws large padding $paddingAngle consistently across many slices ($startAngle to $endAngle, inner $innerRadius)', ({ paddingAngle, startAngle, endAngle, innerRadius }) => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      name: 's' + i,
      value: i === 0 ? 50 : i + 1,
    }));
    const slices = draw({ data: many, paddingAngle, startAngle, endAngle, innerRadius });
    expect(slices).toHaveLength(many.length);

    const radius = Math.abs(endAngle - startAngle) >= 360 ? 210 : 360;
    const expectedArc = arc<Slice & { data: object }>()
      .innerRadius(innerRadius * radius)
      .outerRadius(radius);
    const share = Math.abs(endAngle - startAngle) / many.length;
    const direction = endAngle < startAngle ? -1 : 1;

    slices.forEach(({ slice, d }, i) => {
      expect(degrees(slice.padAngle)).toBeCloseTo(share);
      expect(degrees(slice.startAngle)).toBeCloseTo(startAngle + direction * i * share);
      expect(degrees(slice.endAngle)).toBeCloseTo(startAngle + direction * (i + 1) * share);
      expect(d).not.toMatch(/NaN|Infinity/);
      expect(d).toBe(expectedArc({ ...slice, data: many[i] }));

      // Padding consumes the sweep, so each slice collapses evenly to its midpoint.
      const midpoint = ((startAngle + direction * (i + 0.5) * share) * Math.PI) / 180;
      const [x, y] = (d.match(/^M([^LAZ]+)/)?.[1] ?? '').split(',').map(Number);
      expect(x).toBeCloseTo(radius * Math.sin(midpoint), 2);
      expect(y).toBeCloseTo(-radius * Math.cos(midpoint), 2);
      expect(d).not.toContain('A');
    });
  }, 2000);

  it.each([-5, -360])('treats negative paddingAngle %s as zero', (paddingAngle) => {
    const zero = draw({ paddingAngle: 0 });
    cleanup();
    const negative = draw({ paddingAngle });
    expect(negative).toEqual(zero);
    for (const { slice } of negative) expect(slice.padAngle).toBe(0);
  }, 2000);
});
