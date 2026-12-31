import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import AreaChart from '.';

const style = { width: '600px', height: '400px' };

const invalid: [string, unknown][] = [
  ['null', null],
  ['undefined', undefined],
  ['NaN', NaN],
  ['Infinity', Infinity],
  ['-Infinity', -Infinity],
  ['invalid date', new Date('invalid')],
];

const expectFinite = (container: HTMLElement) => {
  const svg = container.querySelector('svg');
  expect(svg).not.toBeNull();
  const bad: string[] = [];
  for (const el of [svg!, ...Array.from(svg!.querySelectorAll('*'))]) {
    for (const attr of Array.from(el.attributes)) {
      if (/NaN|Infinity/.test(attr.value)) {
        bad.push(`${el.tagName}[${attr.name}]=${attr.value}`);
      }
    }
  }
  expect(bad).toEqual([]);
};

afterEach(cleanup);

const paths = (c: HTMLElement) =>
  Array.from(c.querySelectorAll('.area path')).map((p) => p.getAttribute('d') ?? '');

describe('AreaChart default mode with missing or invalid values (#169)', () => {
  it.each(invalid)('handles y = %s in every stacking type', (_name, bad) => {
    for (const type of ['normal', '100%', 'streamgraph', 'diverging'] as const) {
      const expected = paths(
        render(
          <AreaChart
            id='area-expected'
            style={style}
            data={[{ t: 1, a: 2, b: 1 }, { t: 3, a: 4, b: 2 }]}
            x={{ key: 't' }}
            y={[{ key: 'a' }]}
            stacking={{ type }}
          />
        ).container
      );
      cleanup();

      const { container } = render(
        <AreaChart
          id='area-invalid'
          style={style}
          data={[
            { t: 1, a: 2, b: 1 },
            { t: 2, a: bad, b: 3 },
            { t: 3, a: 4, b: 2 },
          ]}
          x={{ key: 't' }}
          y={[{ key: 'a' }, { key: 'b' }]}
          stacking={{ type }}
        />
      );
      expectFinite(container);
      const actual = paths(container);
      expect(actual).toHaveLength(2);
      actual.forEach((d) => expect(d).toMatch(/^M.+/));
      // Other series keep the point whose affected value is missing.
      expect(actual[1]).toContain('310,');
      cleanup();

      const single = render(
        <AreaChart
          id='area-single'
          style={style}
          data={[{ t: 1, a: 2 }, { t: 2, a: bad }, { t: 3, a: 4 }]}
          x={{ key: 't' }}
          y={[{ key: 'a' }]}
          stacking={{ type }}
        />
      );
      expectFinite(single.container);
      if (bad === null) {
        // Existing behaviour: a null series value is drawn as zero.
        expect(paths(single.container)[0]).toContain('310,');
      } else if (type === '100%' || type === 'diverging') {
        // These offsets keep the point, shrinking the band to zero height.
        expect(paths(single.container)[0]).toContain('310,');
      } else {
        // The missing point is omitted and the neighbouring points are joined.
        const actual = paths(single.container)[0];
        expect(actual).toMatch(/^M40,/);
        expect(actual).toContain('580,');
        expect(actual).not.toContain('310,');
        if (type === 'normal') expect([actual]).toEqual(expected);
      }
      cleanup();
    }
  });

  it.each(invalid)('breaks the area at x = %s on numeric and time axes', (_name, bad) => {
    const numeric = render(
      <AreaChart
        id='area-x'
        style={style}
        data={[
          { t: 1, a: 2 },
          { t: 2, a: 3 },
          { t: bad, a: 3 },
          { t: 3, a: 4 },
          { t: 4, a: 2 },
        ]}
        x={{ key: 't' }}
        y={[{ key: 'a' }]}
      />
    );
    expectFinite(numeric.container);
    expect(paths(numeric.container)[0].match(/M/g)).toHaveLength(2);
    cleanup();

    const time = render(
      <AreaChart
        id='area-time'
        style={style}
        data={[
          { t: '2025-01-01', a: 2 },
          { t: '2025-01-02', a: 3 },
          { t: bad, a: 3 },
          { t: '2025-01-03', a: 4 },
          { t: '2025-01-04', a: 2 },
        ]}
        x={{ key: 't', scalingFunction: 'time' }}
        y={[{ key: 'a' }]}
      />
    );
    expectFinite(time.container);
    expect(paths(time.container)[0].match(/M/g)).toHaveLength(2);
  });

  it('draws no invalid geometry when every point is invalid', () => {
    const { container } = render(
      <AreaChart
        id='area-none'
        style={style}
        data={[{ t: 'bad', a: NaN }, { t: null, a: undefined }]}
        x={{ key: 't' }}
        y={[{ key: 'a' }]}
      />
    );
    expectFinite(container);
    expect(paths(container)).toEqual(['']);
  });

  it.each(['normal', '100%', 'streamgraph', 'diverging'] as const)(
    'keeps stacked layers from overlapping at a missing value (%s)',
    (type) => {
      // Both halves of a three-point area are linear, so interpolate each edge.
      const spanAt = (d: string, x: number): [number, number] => {
        const points = d
          .split(/[MLZ]/)
          .filter(Boolean)
          .map((p) => p.split(',').map(Number));
        const half = points.length / 2;
        const edges = [points.slice(0, half), points.slice(half).reverse()].map(
          (edge) => {
            const i = x <= edge[1][0] ? 0 : 1;
            const [x0, y0] = edge[i];
            const [x1, y1] = edge[i + 1];
            return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
          }
        );
        return [Math.min(...edges), Math.max(...edges)];
      };

      for (const missing of [undefined, NaN, '', '   ', 'bad']) {
        const { container } = render(
          <AreaChart
            id='area-overlap'
            style={style}
            data={[
              { t: 1, a: 10, b: 5 },
              { t: 2, a: missing, b: 5 },
              { t: 3, a: 10, b: 5 },
            ]}
            x={{ key: 't' }}
            y={[{ key: 'a' }, { key: 'b' }]}
            stacking={{ type }}
          />
        );
        expectFinite(container);
        const [a, b] = paths(container);
        const [a0, a1] = spanAt(a, 310);
        const [b0, b1] = spanAt(b, 310);
        expect(Math.max(0, Math.min(a1, b1) - Math.max(a0, b0))).toBeCloseTo(0, 6);
        expect(a1 - a0).toBeCloseTo(0, 6);
        expect(b1 - b0).toBeGreaterThan(0);
        cleanup();
      }
    }
  );

  it('renders numeric-string y values like numbers and skips other strings', () => {
    const draw = (id: string, values: unknown[]) => {
      const { container } = render(
        <AreaChart
          id={id}
          style={style}
          data={values.map((a, i) => ({ t: i + 1, a, b: i + 2 }))}
          x={{ key: 't' }}
          y={[{ key: 'a' }]}
        />
      );
      expectFinite(container);
      const result = {
        paths: paths(container),
        axis: Array.from(container.querySelectorAll('.tick text')).map((t) => t.textContent),
      };
      cleanup();
      return result;
    };

    const numeric = draw('area-numeric', [-2, 9, 5]);
    const strings = draw('area-strings', ['-2', '9', '5']);
    expect(strings.paths[0]).toMatch(/^M/);
    expect(strings).toEqual(numeric);

    for (const bad of ['', '   ', 'bad', 'Infinity']) {
      expect(draw('area-bad-string', [2, bad, 5])).toEqual(
        draw('area-missing-string', [2, undefined, 5])
      );
    }

    const stacked = (id: string, middle: unknown) => {
      const { container } = render(
        <AreaChart
          id={id}
          style={style}
          data={[
            { t: 1, a: '2', b: 1 },
            { t: 2, a: middle, b: 1 },
            { t: 3, a: 4, b: 1 },
          ]}
          x={{ key: 't' }}
          y={[{ key: 'a' }, { key: 'b' }]}
        />
      );
      expectFinite(container);
      const result = paths(container);
      cleanup();
      return result;
    };
    expect(stacked('area-stacked-string', '9')).toEqual(stacked('area-stacked-number', 9));
  });
});
