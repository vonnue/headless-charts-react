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
});
