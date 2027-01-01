import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { arc } from 'd3';
import { select } from 'd3-selection';

import PieChart from '.';
import { installResizeMocks } from '@/test-utils/resizeObserver';

type Row = {
  name: string;
  value: number;
  innerRadius?: number;
  outerRadius?: number;
};

type Bound = {
  data: Row;
  startAngle: number;
  endAngle: number;
  padAngle: number;
};

const rows: Row[] = [
  { name: 'a', value: 1 },
  { name: 'b', value: 1 },
];

const args = {
  id: 'pie-zero',
  data: rows,
  nameKey: 'name',
  valueKey: 'value',
  paddingAngle: 0,
  sort: false,
};

const path = (name = 'a') =>
  document.querySelector<SVGPathElement>(`#pie-zero path[id="${name}"]`)!;

const bound = (name = 'a') => select<SVGPathElement, Bound>(path(name)).datum();

// Full circle radius on 800×500: min(720, 420) / 2 = 210.
const fullSlice = (inner: number, outer: number, name: string) =>
  arc<Bound>()
    .innerRadius(inner * 210)
    .outerRadius(outer * 210)(bound(name));

// #181: zero is a valid angle and radius, not a missing value.
describe('PieChart zero values (#181)', () => {
  beforeEach(() => {
    installResizeMocks({ width: 800, height: 500 });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('draws a semicircle from -180 to endAngle 0', () => {
    render(<PieChart {...args} startAngle={-180} endAngle={0} />);

    expect(bound('a').startAngle).toBeCloseTo(-Math.PI);
    expect(bound('a').endAngle).toBeCloseTo(-Math.PI / 2);
    expect(bound('b').startAngle).toBeCloseTo(-Math.PI / 2);
    expect(bound('b').endAngle).toBeCloseTo(0);

    // Semicircle radius: min(720 / 2, 420) = 360.
    expect(path('a').getAttribute('d')).toBe(
      arc<{ startAngle: number; endAngle: number }>()
        .innerRadius(0)
        .outerRadius(360)({ startAngle: -Math.PI, endAngle: -Math.PI / 2 })
    );
  });

  it('draws a slice back from 90 to endAngle 0', () => {
    render(<PieChart {...args} data={[rows[0]]} startAngle={90} endAngle={0} />);
    expect(bound().startAngle).toBeCloseTo(Math.PI / 2);
    expect(bound().endAngle).toBeCloseTo(0);
  });

  it('defaults to a full circle when endAngle is omitted', () => {
    render(<PieChart {...args} startAngle={90} />);
    expect(bound('a').startAngle).toBeCloseTo(Math.PI / 2);
    expect(bound('b').endAngle).toBeCloseTo(Math.PI * 2.5);
  });

  it.each([NaN, null])('keeps the fallback for an invalid endAngle (%s)', (end) => {
    render(<PieChart {...args} startAngle={0} endAngle={end as number} />);
    expect(bound('b').endAngle).toBeCloseTo(2 * Math.PI);
    expect(document.getElementById('pie-zero')?.innerHTML).not.toContain('NaN');
  });

  it('honours per-slice innerRadius and outerRadius of 0', () => {
    render(
      <PieChart
        {...args}
        innerRadius={0.5}
        outerRadius={0.8}
        data={[
          { name: 'a', value: 1, innerRadius: 0 },
          { name: 'b', value: 1, outerRadius: 0 },
        ]}
      />
    );

    expect(path('a').getAttribute('d')).toBe(fullSlice(0, 0.8, 'a'));
    expect(path('b').getAttribute('d')).toBe(fullSlice(0.5, 0, 'b'));
  });

  it('uses the chart radii when a slice gives none', () => {
    render(
      <PieChart
        {...args}
        innerRadius={0.5}
        outerRadius={0.8}
        data={[rows[0], { name: 'b', value: 1, innerRadius: 0.2, outerRadius: 1 }]}
      />
    );
    expect(path('a').getAttribute('d')).toBe(fullSlice(0.5, 0.8, 'a'));
    expect(path('b').getAttribute('d')).toBe(fullSlice(0.2, 1, 'b'));
  });

  it('animates from previous slices that start or end at 0', () => {
    const { rerender } = render(
      <PieChart {...args} startAngle={-90} endAngle={90} />
    );
    rerender(
      <PieChart {...args} startAngle={180} endAngle={540} drawing={{ duration: 500 }} />
    );

    const initial = (name: string) => {
      const node = path(name) as SVGPathElement & {
        __transition: Record<
          string,
          {
            tween: {
              name: string;
              value: { _value: (d: Bound) => (t: number) => string };
            }[];
          }
        >;
      };
      const tween = Object.values(node.__transition)
        .flatMap((t) => t.tween)
        .find((t) => t.name === 'attr.d')!;
      return tween.value._value.call(node, bound(name))(0);
    };
    const draw = arc<{ startAngle: number; endAngle: number }>()
      .innerRadius(0)
      .outerRadius(210);

    // a previously ended at 0; b previously started at 0.
    expect(initial('a')).toBe(
      draw({ startAngle: -Math.PI / 2, endAngle: 0 })
    );
    expect(initial('b')).toBe(
      draw({ startAngle: 0, endAngle: Math.PI / 2 })
    );
  });

  it('places labels at the centre when labels.radius is 0', () => {
    render(<PieChart {...args} labels={{ radius: 0 }} />);
    const labels = Array.from(
      document.querySelectorAll('#pie-zero .labels text')
    );
    expect(labels.map((l) => l.textContent)).toEqual(['a', 'b']);
    expect(labels.map((l) => l.getAttribute('transform'))).toEqual([
      'translate(0,0)',
      'translate(0,0)',
    ]);
  });

  it('draws no labels when labels gives no radius', () => {
    render(<PieChart {...args} labels={{}} />);
    expect(document.querySelectorAll('#pie-zero .labels')).toHaveLength(0);
  });
});
