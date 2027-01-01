import { describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';

import LineChart from '.';
import ChartFrame from '@/components/ChartFrame';

type R = Record<string, unknown>;
const style = { width: '600px', height: '400px' };

const segments = (c: HTMLElement, selector = '.left-series') =>
  (c.querySelector(selector)?.getAttribute('d') ?? '').split(/(?=M)/).filter(Boolean);

describe('LineChart gaps for missing values', () => {
  const missing: [string, unknown][] = [
    ['null', null],
    ['undefined', undefined],
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['-Infinity', -Infinity],
  ];

  for (const [name, value] of missing) {
    it(`breaks the line at a ${name} y value, even with a null row nearby`, () => {
      const data = [
        { t: 1, a: 2 },
        { t: 2, a: 3 },
        null,
        { t: 3, a: value },
        { t: 4, a: 0 },
        { t: 5, a: 5 },
      ] as unknown as R[];
      const { container } = render(
        <LineChart
          id='line-gap'
          style={style}
          data={data}
          x={{ key: 't' }}
          y={[{ key: 'a', symbol: 'circle', label: { show: true } }]}
        />
      );
      const d = container.querySelector('.left-series')?.getAttribute('d') ?? '';
      expect(d).not.toMatch(/NaN|Infinity/);
      const parts = segments(container);
      expect(parts).toHaveLength(2);
      expect(parts.map((p: string) => p.match(/[ML]/g)?.join(''))).toEqual(['ML', 'ML']);
      expect(container.querySelectorAll('.left-circles')).toHaveLength(4);
    });
  }

  it('keeps hover guides and the tooltip working around a missing key', () => {
    const data: R[] = [
      { t: 1, a: 12, b: 20 },
      { t: 2, a: 13, b: 21 },
      { t: 3, b: 22 },
      { t: 4, a: 14, b: 23 },
      { t: 5, a: 15, b: 24 },
    ];
    const { container } = render(
      <LineChart
        id='line-gap-hover'
        style={style}
        data={data}
        x={{ key: 't', start: 1, end: 5 }}
        y={[{ key: 'a', label: { show: true } }, { key: 'b' }]}
        tooltip={{ html: (d: R) => `point ${d.t}` }}
        showGuideLines
      />
    );
    expect(segments(container)).toHaveLength(2);
    expect(segments(container, '.group:last-child .left-series')).toHaveLength(1);

    const svg = container.querySelector('svg')!;
    for (const [x, t] of [[40, 1], [310, 3], [580, 5]]) {
      fireEvent.mouseMove(svg, { clientX: x, clientY: 100 });
      expect(document.getElementById('tooltip-line-gap-hover')?.textContent).toBe(`point ${t}`);
      expect(container.querySelectorAll('.axis-point-line').length).toBeGreaterThan(0);
    }
  });

  it('draws numeric strings and zero continuously and preserves unknown zero filling', () => {
    const data: R[] = [
      { t: 1, a: '2' },
      { t: 2, a: 0 },
      { t: 3, a: null },
      { t: 4, a: '4' },
    ];
    const props = { id: 'line-gap-strings', style, data: data.slice(0, 2), x: { key: 't' } };
    const { container, rerender } = render(<LineChart {...props} y={[{ key: 'a' }]} />);
    expect(container.querySelector('.left-series')?.getAttribute('d')).toMatch(/^M[^M]+L/);

    rerender(<LineChart {...props} data={data} y={[{ key: 'a', label: { show: true } }]} />);
    expect(segments(container)).toHaveLength(2);

    rerender(<LineChart {...props} data={data} y={[{ key: 'a', unknown: 'zero' }]} />);
    expect(segments(container)).toHaveLength(1);
  });

  it('places the last label at the last valid value and breaks at an invalid x', () => {
    const data: R[] = [
      { t: 1, a: 2 },
      { t: 2, a: 6 },
      { t: null, a: 3 },
      { t: 4, a: 4 },
      { t: 5, a: null },
    ];
    const { container } = render(
      <LineChart id='line-gap-x' style={style} data={data} x={{ key: 't' }} y={[{ key: 'a', symbol: 'circle', label: { show: true } }]} />
    );
    expect(segments(container)).toHaveLength(2);
    const markers = Array.from(container.querySelectorAll('.left-circles'));
    expect(markers).toHaveLength(3);
    const lastY = markers[2].getAttribute('transform')?.match(/,([^)]+)\)/)?.[1];
    expect(Number(container.querySelector('.y-line-labels')?.getAttribute('y'))).toBeCloseTo(Number(lastY));
  });

  it('breaks missing values in ChartFrame line layers on a band axis', () => {
    const { container } = render(
      <ChartFrame
        id='line-gap-band'
        style={style}
        data={[
          { c: 'A', a: 1 },
          { c: 'B', a: null },
          { c: 'C', a: 2 },
          { c: 'D', a: 3 },
        ]}
        x={{ type: 'band', key: 'c' }}
      >
        <LineChart.Marks y={[{ key: 'a' }]} />
      </ChartFrame>
    );
    expect(segments(container)).toHaveLength(2);
  });
});
