import { describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import type { ComponentProps } from 'react';

import AreaChart from '.';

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


describe('AreaChart default mode with sparse holes and null rows', () => {
  const cases: [string, Partial<ComponentProps<typeof AreaChart>>][] = [
    ['numeric x', { x: { key: 't' } }],
    ['time x', { x: { key: 'dt', scalingFunction: 'time' } }],
    ['stacked', { x: { key: 't' }, stacking: { type: 'normal' } }],
  ];
  for (const [name, extra] of cases) {
    for (const [vn, data] of Object.entries(variants)) {
      it(`${name}: ${vn} renders and hovers like the same rows without it`, () => {
        const clean = render(
          <AreaChart id='area-clean' style={style} data={rows} x={{ key: 't' }} y={[{ key: 'v' }, { key: 'w' }]} {...extra} />
        ).container;
        const expected = markup(clean);
        const expectedTips = hoverAll(clean, 'area-clean');

        const id = 'area-missing';
        let c!: HTMLElement;
        expect(() => {
          c = render(
            <AreaChart id={id} style={style} data={data} x={{ key: 't' }} y={[{ key: 'v' }, { key: 'w' }]} {...extra} />
          ).container;
        }).not.toThrow();
        expect(c.querySelectorAll('g.area path').length).toBeGreaterThan(0);
        expect(markup(c)).toBe(expected);
        let tips: string[] = [];
        expect(() => {
          tips = hoverAll(c, id);
        }).not.toThrow();
        expect(tips.length).toBeGreaterThan(0);
        expect(tips).toStrictEqual(expectedTips);
      });
    }
  }
});
