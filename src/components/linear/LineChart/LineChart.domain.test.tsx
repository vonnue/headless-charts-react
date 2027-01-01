import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';

import LineChart from '.';
import { tickPositions } from '@/test-utils/axisTicks';

// 400px tall, margin top 20 / bottom 40, padding 0 → y range [360, 20].
const layout = {
  style: { width: '600px', height: '400px' },
  margin: { top: 20, right: 50, bottom: 40, left: 50 },
  padding: { top: 0, right: 0, bottom: 0, left: 0 },
};
const BOTTOM = 360;
const TOP = 20;

const data = [
  { t: 1, a: 5, b: 0 },
  { t: 2, a: 6, b: 15 },
  { t: 3, a: 7, b: 30 },
];

const ticks = (container: HTMLElement, side: 'left' | 'right') =>
  tickPositions(container.querySelector(`.axis--${side}-y`), 'vertical');

// Read only M/L y-coordinates so the test doesn't depend on the curve type.
const pathYs = (container: HTMLElement, id: string) => {
  const d =
    container.querySelector(`#${id} .left-series`)?.getAttribute('d') ?? '';
  return Array.from(d.matchAll(/[ML][-\d.e]+,([-\d.e]+)/g), (m) => Number(m[1]));
};

describe('LineChart y start/end domain (F4)', () => {
  it('a pinned start/end on a right-axis series narrows the right axis', () => {
    const { container } = render(
      <LineChart
        {...layout}
        id='line-right-narrow'
        data={data}
        x={{ key: 't' }}
        y={[
          { key: 'a', symbol: 'none' },
          { key: 'b', symbol: 'none', start: 10, end: 20, axis: { location: 'right' } },
        ]}
      />
    );
    // Domain [10, 20]. Merging with the data extent gave [0, 30].
    const right = ticks(container, 'right');
    expect(right.get('10')).toBeCloseTo(BOTTOM, 2);
    expect(right.get('20')).toBeCloseTo(TOP, 2);
  });

  it('treats a right-axis end = 0 as a real bound', () => {
    const { container } = render(
      <LineChart
        {...layout}
        id='line-right-end-zero'
        data={[
          { t: 1, a: 1, b: -10 },
          { t: 2, a: 2, b: 5 },
        ]}
        x={{ key: 't' }}
        y={[
          { key: 'a', symbol: 'none' },
          { key: 'b', symbol: 'none', end: 0, axis: { location: 'right' } },
        ]}
      />
    );
    // Domain [-10, 0]. Merging end into the data max gave [-10, 5].
    const right = ticks(container, 'right');
    expect(right.get('0')).toBeCloseTo(TOP, 2);
    expect(right.get('-10')).toBeCloseTo(BOTTOM, 2);
  });

  it('falls back to the data for a non-finite right-axis start/end', () => {
    const { container } = render(
      <LineChart
        {...layout}
        id='line-right-nan'
        data={data}
        x={{ key: 't' }}
        y={[
          { key: 'a', symbol: 'none' },
          { key: 'b', symbol: 'none', start: NaN, end: Infinity, axis: { location: 'right' } },
        ]}
      />
    );
    const right = ticks(container, 'right');
    expect(right.get('0')).toBeCloseTo(BOTTOM, 2);
    expect(right.get('30')).toBeCloseTo(TOP, 2);
  });

  it('left axis: a finite start wins even when another series has -Infinity', () => {
    const { container } = render(
      <LineChart
        {...layout}
        id='line-left-mixed'
        data={data}
        x={{ key: 't' }}
        y={[
          { key: 'a', symbol: 'none', start: 2, end: 10 },
          { key: 'b', symbol: 'none', start: -Infinity },
        ]}
      />
    );
    // Domain [2, 10]. min(2, -Infinity) used to be non-finite, so the pinned
    // 2 was dropped for the data min (0).
    const left = ticks(container, 'left');
    expect(left.get('2')).toBeCloseTo(BOTTOM, 2);
    expect(left.get('10')).toBeCloseTo(TOP, 2);
  });

  it('left axis: a finite end wins even when another series has +Infinity', () => {
    const { container } = render(
      <LineChart
        {...layout}
        id='line-left-mixed-end'
        data={data}
        x={{ key: 't' }}
        y={[
          { key: 'a', symbol: 'none', start: 0, end: 20 },
          { key: 'b', symbol: 'none', end: Infinity },
        ]}
      />
    );
    // Domain [0, 20]. max(20, Infinity) used to be non-finite, so the pinned
    // 20 was dropped for the data max (30).
    const left = ticks(container, 'left');
    expect(left.get('0')).toBeCloseTo(BOTTOM, 2);
    expect(left.get('20')).toBeCloseTo(TOP, 2);
  });
});

describe('LineChart extent over sparse data and mixed-type series', () => {
  it('skips missing slots in a sparse data array and keeps the data domain', () => {
    const sparse: { t: number; a: number }[] = [];
    sparse[0] = { t: 1, a: 5 };
    sparse[2] = { t: 3, a: 15 };

    const { container } = render(
      <LineChart
        {...layout}
        id='line-sparse-slots'
        data={sparse}
        x={{ key: 't' }}
        y={[{ key: 'a', symbol: 'none' }]}
      />
    );
    // Domain [5, 15] from the present rows; reading the hole as undefined throws.
    // d3's ticks sit inside the domain (6, 8, …, 14), so assert the path ends.
    const ys = pathYs(container, 'line-sparse-slots');
    expect(ys).toHaveLength(2);
    expect(ys[0]).toBeCloseTo(BOTTOM, 2);
    expect(ys[1]).toBeCloseTo(TOP, 2);
  });

  it('combines numeric and numeric-string series into one y domain', () => {
    const { container } = render(
      <LineChart
        {...layout}
        id='line-mixed-type-extent'
        data={[
          { t: 1, a: 5, b: '10' },
          { t: 2, a: 6, b: '2' },
        ]}
        x={{ key: 't' }}
        y={[
          { key: 'a', symbol: 'none' },
          { key: 'b', symbol: 'none' },
        ]}
      />
    );
    // a spans [5, 6] and b spans [2, 10], so the shared domain is [2, 10].
    const left = ticks(container, 'left');
    expect(left.get('2')).toBeCloseTo(BOTTOM, 2);
    expect(left.get('10')).toBeCloseTo(TOP, 2);
    const ys = pathYs(container, 'line-mixed-type-extent');
    expect(ys[0]).toBeCloseTo(BOTTOM - (3 / 8) * (BOTTOM - TOP), 2);
    expect(ys[1]).toBeCloseTo(BOTTOM - (4 / 8) * (BOTTOM - TOP), 2);
  });

  const numericCases: [string, unknown[]][] = [
    ['all-string', ['9', '10', '2']],
    ['mixed number and string', [9, '10', 2]],
  ];
  for (const [name, values] of numericCases) {
    it(`uses a numeric 2–10 y domain for ${name} series`, () => {
      const { container } = render(
        <LineChart
          {...layout}
          id='line-string-extent'
          data={values.map((a, i) => ({ t: i + 1, a }))}
          x={{ key: 't' }}
          y={[{ key: 'a', symbol: 'none' }]}
        />
      );
      const left = ticks(container, 'left');
      expect(left.get('2')).toBeCloseTo(BOTTOM, 2);
      expect(left.get('10')).toBeCloseTo(TOP, 2);
      const ys = pathYs(container, 'line-string-extent');
      expect(ys).toHaveLength(3);
      expect(ys[0]).toBeCloseTo(BOTTOM - (7 / 8) * (BOTTOM - TOP), 2);
      expect(ys[1]).toBeCloseTo(TOP, 2);
      expect(ys[2]).toBeCloseTo(BOTTOM, 2);
    });
  }
});
