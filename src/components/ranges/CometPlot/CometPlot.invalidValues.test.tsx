import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import CometPlot from '.';

const style = { width: '600px', height: '400px' };
type Row = Record<string, unknown>;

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

describe('CometPlot with missing or invalid endpoints (#169)', () => {
  it('skips incomplete rows and keeps valid marks before and after animation', async () => {
    const rendered = invalid.map(([name, bad], i) => {
      const data: Row[] = [
        { name: 'first', a: 0, b: 20 },
        { name: 'bad start', a: bad, b: 30 },
        { name: 'bad end', a: 10, b: bad },
        { name: 'both bad', a: bad, b: bad },
        { name: 'last', a: 40, b: 50 },
      ];
      const { container } = render(
        <CometPlot
          id={'comet-invalid-' + i}
          style={style}
          data={data}

          y={{ key: 'name' }}
          x={{ fromKey: 'a', toKey: 'b' }}
        />
      );
      return { name, container };
    });

    const check = (settled: boolean) => {
      for (const { container } of rendered) {
        expectFinite(container);
        const rows = Array.from(container.querySelectorAll('g.data > g'));
        expect(rows).toHaveLength(5);
        expect(rows.slice(1, 4).map((r) => r.children.length)).toEqual([0, 0, 0]);
        for (const row of [rows[0], rows[4]]) {
          expect(row.querySelectorAll('.comet-tail')).toHaveLength(1);

          expect(row.querySelectorAll('.end-dots')).toHaveLength(1);
        }
        expect(rows[0].querySelector('.end-dots')?.getAttribute('transform')).toMatch(/^translate\(/);
        if (settled) {
          expect(rows[4].querySelector('.end-dots')?.getAttribute('transform')).toContain('translate(580');
        }
      }
    };

    check(false);
    await vi.waitFor(() => check(true), { timeout: 4000, interval: 100 });

  });

  it('renders numeric-string endpoints like numbers and skips other strings', async () => {
    const rows: [unknown, unknown][] = [
      ['9', '10'],
      ['-2', '5'],
      ['30', '3'],
      ['', '4'],
      ['   ', '4'],
      ['2', 'bad'],
      ['2', 'Infinity'],
    ];
    const draw = (id: string, convert: boolean) =>
      render(
        <CometPlot
          id={id}
          style={style}
          data={rows.map(([a, b], i) => ({
            name: String(i),
            a: convert && i < 3 ? Number(a) : a,
            b: convert && i < 3 ? Number(b) : b,
          }))}

          y={{ key: 'name' }}
          x={{ fromKey: 'a', toKey: 'b', className: 'positive', classNameNegative: 'negative', }}
        />
      ).container;
    const strings = draw('CometPlot-strings', false);
    const numbers = draw('CometPlot-numbers', true);

    const snapshot = (c: HTMLElement) =>
      Array.from(c.querySelectorAll('g.data > g')).map((row) =>
        Array.from(row.children).map((el) => ({
          className: el.getAttribute('class'),
          x1: el.getAttribute('x1'),
          x2: el.getAttribute('x2'),
          points: el.getAttribute('points'),
          transform: el.getAttribute('transform'),
        }))
      );

    expectFinite(strings);
    expect(snapshot(strings).map((r) => r.length)).toEqual([2, 2, 2, 0, 0, 0, 0]);
    await vi.waitFor(
      () => {
        const a = snapshot(strings);
        const b = snapshot(numbers);
        expect(a).toEqual(b);
        const last = a[1][1];
        const coordinate = Number(last.transform?.match(/translate\(([-\d.]+)/)?.[1]);
        // Domain now spans every endpoint, from -2 to 30 (#172).
        // The row's end value 5 is 7/32 of the way across the plot.
        expect(coordinate).toBeCloseTo(40 + (7 / 32) * 540, 1);
      },
      { timeout: 4000, interval: 100 }
    );
    expectFinite(strings);

  });
});
