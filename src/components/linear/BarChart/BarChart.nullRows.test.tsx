import { describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import BarChart from '.';
import ChartFrame from '@/components/ChartFrame';
import LineChart from '@/components/linear/LineChart';

const style = { width: '600px', height: '400px' };

type Row = Record<string, unknown>;
const rows: Row[] = [
  { t: 1, c: 'a', v: 5, w: 2, dt: new Date(2024, 0, 1) },
  { t: 2, c: 'b', v: 6, w: 3, dt: new Date(2024, 0, 2) },
  { t: 3, c: 'c', v: 7, w: 1, dt: new Date(2024, 0, 3) },
  { t: 4, c: 'd', v: 3, w: 4, dt: new Date(2024, 0, 4) },
];

/** Same rows with a sparse hole, a `null` row or an `undefined` row before the second row. */
const variants: Record<string, Row[]> = {
  sparse: (() => {
    const a: Row[] = [];
    rows.forEach((r, i) => {
      a[i >= 1 ? i + 1 : i] = r;
    });
    return a;
  })(),
  'null row': [rows[0], null as unknown as Row, ...rows.slice(1)],
  'undefined row': [rows[0], undefined as unknown as Row, ...rows.slice(1)],
};

/** Markup with generated ids normalised, so two renders can be compared. */
const markup = (c: HTMLElement) =>
  (c.querySelector('svg')?.innerHTML ?? '')
    .replace(/url\(#[^)]*\)/g, 'url(#clip)')
    .replace(/id="[^"]*"/g, 'id=""');

/** Sweeps the pointer across every svg, path and rect; returns the tooltip texts seen. */
const hoverAll = (c: HTMLElement, id: string) => {
  const seen = new Set<string>();
  for (const el of Array.from(c.querySelectorAll('svg, path, rect'))) {
    for (let p = 0; p <= 600; p += 20) {
      for (const y of [50, 200, 350]) {
        const at = { clientX: p, clientY: y };
        fireEvent.mouseOver(el, at);
        fireEvent.mouseEnter(el, at);
        fireEvent.mouseMove(el, at);
        fireEvent.pointerMove(el, at);
        const tip = document.getElementById(`tooltip-${id}`)?.innerHTML;
        if (tip) seen.add(tip);
      }
    }
  }
  return [...seen];
};


describe('BarChart with sparse holes and null rows', () => {
  const cases: [string, (id: string, data: Row[]) => HTMLElement][] = [
    ['band x', (id, data) => render(<BarChart id={id} style={style} data={data} x={{ key: 'c' }} y={[{ key: 'v' }, { key: 'w' }]} />).container],
    ['stacked with labels', (id, data) => render(<BarChart id={id} style={style} data={data} x={{ key: 'c' }} y={[{ key: 'v' }, { key: 'w' }]} stacking={{ type: 'normal' }} dataLabel={{}} />).container],
    ['horizontal', (id, data) => render(<BarChart id={id} style={style} data={data} orientation='horizontal' y={{ key: 'c' }} x={[{ key: 'v' }]} />).container],
    ['time x', (id, data) => render(<BarChart id={id} style={style} data={data} x={{ key: 'dt', scalingFunction: 'time' }} y={[{ key: 'v' }]} />).container],
    ['ChartFrame bars + line', (id, data) => render(<ChartFrame id={id} style={style} data={data} x={{ type: 'band', key: 'c' }}><BarChart.Marks y={[{ key: 'v' }]} /><LineChart.Marks y={[{ key: 'w' }]} /></ChartFrame>).container],
  ];
  for (const [name, mount] of cases) {
    for (const [vn, data] of Object.entries(variants)) {
      it(`${name}: ${vn} renders and hovers like the same rows without it`, () => {
        const clean = mount('bar-clean', rows);
        const expected = markup(clean);
        const expectedTips = hoverAll(clean, 'bar-clean');

        let c!: HTMLElement;
        expect(() => {
          c = mount('bar-missing', data);
        }).not.toThrow();
        expect(c.querySelectorAll('rect').length).toBeGreaterThan(0);
        expect(markup(c)).toBe(expected);
        let tips: string[] = [];
        expect(() => {
          tips = hoverAll(c, 'bar-missing');
        }).not.toThrow();
        expect(tips).toStrictEqual(expectedTips);
      });
    }
  }
});
