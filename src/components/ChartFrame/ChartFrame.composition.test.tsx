import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';

import BarChart from '@/components/linear/BarChart';
import LineChart from '@/components/linear/LineChart';
import ChartFrame, { Axis } from '.';

// #101: bars and a line on shared scales, one tooltip.

const style = { width: '600px', height: '400px' };
const rows = [
  { month: 'Jan', revenue: 100, margin: 0.2 },
  { month: 'Feb', revenue: 150, margin: 0.25 },
  { month: 'Mar', revenue: 120, margin: 0.3 },
];
const svgOf = (id: string) => document.getElementById(id) as unknown as SVGSVGElement;
const lineX = (id: string) =>
  Array.from(svgOf(id).querySelectorAll('path.right-circles')).map((p) =>
    Number(/translate\(([^,]+),/.exec(p.getAttribute('transform') ?? '')?.[1]),
  );
const barCentres = (id: string) =>
  Array.from(svgOf(id).querySelectorAll('g.marks rect')).map(
    (r) => Number(r.getAttribute('x')) + Number(r.getAttribute('width')) / 2,
  );

afterEach(() => vi.restoreAllMocks());

describe('ChartFrame composition (#101)', () => {
  it('bars and a line on a band x share band centres, each on its own y', () => {
    render(
      <ChartFrame id='cmp-band' style={style} data={rows} x={{ type: 'band', key: 'month' }}>
        <BarChart.Marks y={[{ key: 'revenue' }]} />
        <LineChart.Marks y={[{ key: 'margin', symbol: 'circle' }]} yAxis='right' />
        <Axis side='bottom' />
        <Axis side='left' />
        <Axis side='right' tickFormat='.0%' />
      </ChartFrame>,
    );
    const bars = barCentres('cmp-band');
    lineX('cmp-band').forEach((x, i) => expect(x).toBeCloseTo(bars[i], 6));
    expect(svgOf('cmp-band').querySelector('.axis--left-y')?.textContent).toContain('revenue');
    expect(svgOf('cmp-band').querySelector('.axis--right-y')?.textContent).toContain('30%');
    // No per-bar handlers or hit areas in a composition: the frame owns the pointer.
    expect(svgOf('cmp-band').querySelector('g.hits')).toBeNull();
  });

  it('the default tooltip lists every layer at the closest shared x', () => {
    const html = vi.fn(() => '');
    render(
      <ChartFrame id='cmp-tip' style={style} data={rows} x={{ type: 'band', key: 'month' }} tooltip={{ html }}>
        <BarChart.Marks y={[{ key: 'revenue' }]} />
        <LineChart.Marks y={[{ key: 'margin' }]} yAxis='right' />
      </ChartFrame>,
    );
    fireEvent.mouseMove(svgOf('cmp-tip'), { clientX: 560, clientY: 100 });
    expect(html).toHaveBeenLastCalledWith({
      x: 'Mar',
      rows: [
        { layer: 0, key: 'revenue', label: 'revenue', value: 120, share: undefined, datum: rows[2] },
        { layer: 1, key: 'margin', label: 'margin', value: 0.3, datum: rows[2] },
      ],
    });
  });

  it('on a time x, the line sits on the bar centres', () => {
    const daily = [
      { day: '2025-01-01', n: 3, avg: 2 },
      { day: '2025-01-02', n: 5, avg: 3 },
      { day: '2025-01-03', n: 4, avg: 4 },
    ];
    render(
      <ChartFrame id='cmp-time' style={style} data={daily} x={{ type: 'time', key: 'day', time: { isISO: true } }}>
        <BarChart.Marks y={[{ key: 'n' }]} />
        <LineChart.Marks y={[{ key: 'avg', symbol: 'circle' }]} yAxis='right' />
      </ChartFrame>,
    );
    const bars = barCentres('cmp-time');
    lineX('cmp-time').forEach((x, i) => expect(x).toBeCloseTo(bars[i], 6));
  });

  it('Marks outside a frame throw', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<BarChart.Marks y={[{ key: 'v' }]} />)).toThrow(
      '[headless-charts] BarChart.Marks must be rendered inside <ChartFrame>.',
    );
  });

  it('a Marks orientation that contradicts the frame warns and draws nothing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <ChartFrame id='cmp-orient' style={style} data={rows} x={{ type: 'band', key: 'month' }}>
        <BarChart.Marks orientation='horizontal' x={[{ key: 'revenue' }]} />
      </ChartFrame>,
    );
    expect(svgOf('cmp-orient').querySelectorAll('rect')).toHaveLength(1); // the clip rect only
    expect(warn.mock.calls.flat().join(' ')).toContain('it draws nothing');
  });

  it('a dual-axis LineChart calls x.convert once per row; pinned ends call it never', () => {
    const data = [{ t: 1, a: 1, b: 2 }, { t: 2, a: 2, b: 3 }, { t: 3, a: 3, b: 1 }];
    const y = [{ key: 'a' }, { key: 'b', axis: { location: 'right' as const } }];
    const convert = vi.fn((d: { t: number }) => d.t);
    render(<LineChart id='cmp-conv' style={style} data={data} x={{ key: 't', convert }} y={y} />);
    expect(convert).toHaveBeenCalledTimes(data.length);
    convert.mockClear();
    render(<LineChart id='cmp-conv2' style={style} data={data} x={{ key: 't', convert, start: 0, end: 4 }} y={y} />);
    expect(convert).not.toHaveBeenCalled();
  });

  it('LineChart with the x axis on top flips the y range (bump charts)', () => {
    const ranks = [
      { year: 1, a: 1, b: 2 },
      { year: 2, a: 2, b: 1 },
    ];
    render(
      <LineChart
        id='cmp-bump'
        style={style}
        data={ranks}
        x={{ key: 'year', axis: { location: 'top' } }}
        y={[{ key: 'a', symbol: 'circle' }, { key: 'b' }]}
      />,
    );
    const ys = Array.from(svgOf('cmp-bump').querySelectorAll('path.left-circles')).map((p) =>
      Number(/,([^)]+)\)/.exec(p.getAttribute('transform') ?? '')?.[1]),
    );
    // Rank 1 is at the top.
    expect(ys[0]).toBeLessThan(ys[1]);
    expect(svgOf('cmp-bump').querySelector('[data-testid="x-axis"]')?.getAttribute('transform')).toBe('translate(0, 40)');
  });
});
