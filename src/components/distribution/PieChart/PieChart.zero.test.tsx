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

// Points of the rendered slice paths, moved by every enclosing group transform.
// Arcs contribute their endpoints and the axis extremes between them.
const translatedPoints = () =>
  Array.from(document.querySelectorAll<SVGPathElement>('#pie-zero path')).flatMap(
    (slice) => {
      let tx = 0;
      let ty = 0;
      for (
        let node = slice.parentElement;
        node && node.id !== 'pie-zero';
        node = node.parentElement
      ) {
        const transform = node.getAttribute('transform');
        if (!transform) continue;
        const m = /^translate\(([^,]+),([^)]+)\)$/.exec(transform);
        if (!m) throw new Error(`Unexpected transform: ${transform}`);
        tx += Number(m[1]);
        ty += Number(m[2]);
      }

      const points: [number, number][] = [];
      let current: [number, number] = [0, 0];
      let start = current;
      const tau = 2 * Math.PI;
      const turn = (a: number) => ((a % tau) + tau) % tau;
      for (const [, command, rest] of (slice.getAttribute('d') ?? '').matchAll(
        /([A-Za-z])([^A-Za-z]*)/g
      )) {
        const n = (rest.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(
          Number
        );
        if (command === 'M' || command === 'L') {
          current = [n[0], n[1]];
          if (command === 'M') start = current;
        } else if (command === 'A') {
          const end: [number, number] = [n[5], n[6]];
          const a0 = Math.atan2(current[1], current[0]);
          const a1 = Math.atan2(end[1], end[0]);
          const clockwise = n[4] === 1;
          const span = clockwise ? turn(a1 - a0) : turn(a0 - a1);
          for (let k = 0; k <= 16; k++) {
            const a = a0 + ((clockwise ? 1 : -1) * span * k) / 16;
            points.push([n[0] * Math.cos(a) + tx, n[1] * Math.sin(a) + ty]);
          }
          for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) / 2;
            const offset = clockwise ? turn(a - a0) : turn(a0 - a);
            if (offset <= span + 1e-9) {
              points.push([n[0] * Math.cos(a) + tx, n[1] * Math.sin(a) + ty]);
            }
          }
          current = end;
        } else if (command === 'Z') {
          current = start;
        } else {
          throw new Error(`Unexpected path command: ${command}`);
        }
        points.push([current[0] + tx, current[1] + ty]);
      }
      return points;
    }
  );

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

    // Left half: unit bounds 1 wide and 2 tall; available area 720×420.
    expect(document.querySelector('#pie-zero g[transform]')?.getAttribute('transform')).toBe(
      'translate(505,250)'
    );
    expect(path('a').getAttribute('d')).toBe(
      arc<{ startAngle: number; endAngle: number }>()
        .innerRadius(0)
        .outerRadius(210)({ startAngle: -Math.PI, endAngle: -Math.PI / 2 })
    );

    const points = translatedPoints();
    expect(points.length).toBeGreaterThan(0);
    for (const [x, y] of points) {
      expect(x).toBeGreaterThanOrEqual(-1e-6);
      expect(x).toBeLessThanOrEqual(800 + 1e-6);
      expect(y).toBeGreaterThanOrEqual(-1e-6);
      expect(y).toBeLessThanOrEqual(500 + 1e-6);
    }
  });

  it.each([
    // Upward semicircles keep the old centre: height − bottom margin − bottom padding.
    { label: 'upward half at default dimensions', startAngle: -90, endAngle: 90, innerRadius: 0, radius: 360, x: 400, y: 460 },
    { label: 'upward half at story dimensions', startAngle: -90, endAngle: 90, innerRadius: 0, radius: 168, x: 208, y: 216, width: 416, height: 256 },
    {
      label: 'upward half with custom margins and padding', startAngle: -90, endAngle: 90, innerRadius: 0, radius: 363, x: 411, y: 463,
      margin: { top: 10, right: 20, bottom: 30, left: 40 },
      padding: { top: 5, right: 6, bottom: 7, left: 8 },
    },
    { label: 'quarter', startAngle: 0, endAngle: 90, innerRadius: 0, radius: 420, x: 190, y: 460 },
    { label: 'right-facing half', startAngle: 0, endAngle: 180, innerRadius: 0, radius: 210, x: 295, y: 250 },
    { label: 'bottom three-quarter donut', startAngle: 45, endAngle: 315, innerRadius: 0.5, radius: 420 / (1 + Math.SQRT1_2), x: 400, y: 250 - (420 / (1 + Math.SQRT1_2)) * (1 - Math.SQRT1_2) / 2 },
  ])('fits every slice of a $label inside the SVG', ({ startAngle, endAngle, innerRadius, radius, x, y, width = 800, height = 500, margin, padding }) => {
    installResizeMocks({ width, height });
    render(
      <PieChart
        {...args}
        paddingAngle={2}
        startAngle={startAngle}
        endAngle={endAngle}
        innerRadius={innerRadius}
        {...(margin ? { margin } : {})}
        {...(padding ? { padding } : {})}
      />
    );
    const transform = document
      .querySelector('#pie-zero g[transform]')
      ?.getAttribute('transform');
    const [tx, ty] = (transform?.match(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/g) ?? []).map(Number);
    expect(tx).toBeCloseTo(x);
    expect(ty).toBeCloseTo(y);
    const outer = path('a').getAttribute('d')!.match(/A([\d.]+)/);
    expect(Number(outer?.[1])).toBeCloseTo(radius);

    const points = translatedPoints();
    expect(points.length).toBeGreaterThan(0);
    for (const [x, y] of points) {
      expect(x).toBeGreaterThanOrEqual(-1e-6);
      expect(x).toBeLessThanOrEqual(width + 1e-6);
      expect(y).toBeGreaterThanOrEqual(-1e-6);
      expect(y).toBeLessThanOrEqual(height + 1e-6);
    }
  });

  it.each([
    { startAngle: 0, endAngle: 360 },
    { startAngle: 3, endAngle: 363 },
    { startAngle: 90, endAngle: 450 },
  ])('keeps the full-circle layout from $startAngle to $endAngle', (angles) => {
    const { rerender } = render(<PieChart {...args} {...angles} />);
    const group = () =>
      document.querySelector('#pie-zero g[transform]')?.getAttribute('transform');
    expect(group()).toBe('translate(400,250)');
    expect(path('a').getAttribute('d')).toBe(fullSlice(0, 1, 'a'));

    rerender(
      <PieChart
        {...args}
        {...angles}
        margin={{ top: 10, right: 20, bottom: 30, left: 40 }}
        padding={{ top: 5, right: 6, bottom: 7, left: 8 }}
      />
    );
    // Existing full-circle layout: radius uses only margins; padding shifts it.
    expect(group()).toBe('translate(418,245)');
    expect(path('a').getAttribute('d')).toBe(
      arc<Bound>().innerRadius(0).outerRadius(230)(bound('a'))
    );
  });

  it('fits a partial pie inside custom margins and padding', () => {
    render(
      <PieChart
        {...args}
        startAngle={-180}
        endAngle={0}
        margin={{ top: 10, right: 20, bottom: 30, left: 40 }}
        padding={{ top: 5, right: 6, bottom: 7, left: 8 }}
      />
    );
    // Available area: x 48..774, y 15..463; height 448, width 726.
    const points = translatedPoints();
    expect(points.length).toBeGreaterThan(0);
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    expect(Math.min(...ys)).toBeCloseTo(15);
    expect(Math.max(...ys)).toBeCloseTo(463);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo((48 + 774) / 2);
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

  it.each([
    [Infinity, 90],
    [-Infinity, 90],
    [NaN, 90],
    [1e18, 90],
    [-1e18, 90],
    [1e18, 1e18],
    [-1e18, -1e18],
    [Number.MAX_VALUE, -Number.MAX_VALUE],
    [-Number.MAX_VALUE, Number.MAX_VALUE],
    [-720, -630],
    [630, -720],
    [45, 45],
  ])(
    'renders a finite layout from startAngle %s to endAngle %s',
    (startAngle, endAngle) => {
      const started = performance.now();
      render(<PieChart {...args} startAngle={startAngle} endAngle={endAngle} />);
      expect(performance.now() - started).toBeLessThan(2000);

      const transform = document
        .querySelector('#pie-zero g[transform]')
        ?.getAttribute('transform');
      const match = /^translate\(([^,]+),([^)]+)\)$/.exec(transform ?? '');
      expect(match).not.toBeNull();
      expect(match!.slice(1).every((n) => n.trim() !== '' && Number.isFinite(Number(n)))).toBe(true);

      for (const name of ['a', 'b']) {
        const d = path(name)?.getAttribute('d');
        expect(d).toBeTruthy();
        expect(d).not.toMatch(/NaN|Infinity/);
      }
      const points = translatedPoints();
      expect(points.length).toBeGreaterThan(0);
      expect(points.flat().every(Number.isFinite)).toBe(true);

      if (!Number.isFinite(startAngle)) {
        // Invalid start angles fall back to 0, ending at 90.
        expect(bound('a').startAngle).toBe(0);
        expect(transform).toBe('translate(190,460)');
      }
      if (Number.isFinite(startAngle) && Math.abs(endAngle - startAngle) >= 360) {
        expect(transform).toBe('translate(400,250)');
      }
      if (Math.abs(startAngle) < 1e18) {
        for (const [x, y] of points) {
          expect(x).toBeGreaterThanOrEqual(-1e-6);
          expect(x).toBeLessThanOrEqual(800 + 1e-6);
          expect(y).toBeGreaterThanOrEqual(-1e-6);
          expect(y).toBeLessThanOrEqual(500 + 1e-6);
        }
      }
    },
    2000
  );

  it.each([
    { startAngle: -720, endAngle: -630, x: 190, y: 460 },
    { startAngle: -630, endAngle: -720, x: 190, y: 460 },
    { startAngle: 720, endAngle: 900, x: 295, y: 250 },
    { startAngle: 810, endAngle: 450, x: 400, y: 250 },
    { startAngle: -810, endAngle: -630, x: 400, y: 460 },
  ])(
    'fits equivalent rotated arcs from $startAngle to $endAngle',
    ({ startAngle, endAngle, x, y }) => {
      render(<PieChart {...args} startAngle={startAngle} endAngle={endAngle} />);
      const transform = document
        .querySelector('#pie-zero g[transform]')
        ?.getAttribute('transform');
      const [tx, ty] = (transform?.match(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/g) ?? []).map(Number);
      expect(tx).toBeCloseTo(x);
      expect(ty).toBeCloseTo(y);
    },
    2000
  );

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
