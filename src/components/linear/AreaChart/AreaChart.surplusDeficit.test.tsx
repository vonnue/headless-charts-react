/**
 * AreaChart surplus/deficit option (`surplusDeficit`, #104).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { resolveChartRequest } from '@/catalog';
import { resetDevWarnings } from '@/utils/devEnvironment';
import { tickPositions } from '@/test-utils/axisTicks';

import AreaChart from '.';

const layout = {
  style: { width: '600px', height: '400px' },
  margin: { top: 20, right: 20, bottom: 40, left: 40 },
  padding: { top: 0, right: 0, bottom: 0, left: 0 },
};
// x range [40, 580], y range [360, 20].

type Row = Record<string, unknown>;
const profit: Row[] = [
  { year: 0, profit: 2 },
  { year: 1, profit: 4 },
  { year: 2, profit: -2 },
  { year: 3, profit: -4 },
  { year: 4, profit: 2 },
];

const q = (id: string, sel: string) =>
  document.querySelector(`#${id} ${sel}`);
const qa = (id: string, sel: string) => [
  ...document.querySelectorAll(`#${id} ${sel}`),
];
const dOf = (el: Element | null) => el?.getAttribute('d') ?? '';
/** Coordinates of a path as [x, y] pairs. */
const coords = (d: string): Array<[number, number]> =>
  [...d.matchAll(/(-?[\d.e+-]+),(-?[\d.e+-]+)/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);
const subpaths = (d: string) => (d.match(/M/g) ?? []).length;
const yTicks = (id: string) =>
  tickPositions(document.querySelector(`#${id} .axis--y`), 'vertical');

const base = {
  ...layout,
  data: profit,
  x: { key: 'year' },
  y: [{ key: 'profit', className: 'text-gray-900' }],
};

describe('AreaChart surplus/deficit (#104)', () => {
  beforeEach(() => {
    document.querySelectorAll('[id^="tooltip"]').forEach((el) => el.remove());
    resetDevWarnings();
  });
  afterEach(() => vi.restoreAllMocks());

  it('fills against 0 with positive and negative colours, split at crossings (true and {})', () => {
    for (const [id, surplusDeficit] of [
      ['sd-true', true],
      ['sd-empty', {}],
    ] as Array<[string, boolean | Record<string, never>]>) {
      render(
        <AreaChart {...base} id={id} surplusDeficit={surplusDeficit} />
      );
      const svg = screen.getByTestId(id);
      expect(svg.querySelector('.area')).toBeNull();
      const surplus = q(id, 'g.fill[data-series="profit"] path.surplus');
      const deficit = q(id, 'g.fill[data-series="profit"] path.deficit');
      expect(surplus).toBeTruthy();
      expect(deficit).toBeTruthy();
      expect(surplus!.classList.contains('text-green-600')).toBe(true);
      expect(deficit!.classList.contains('text-red-600')).toBe(true);
      expect(surplus!.classList.contains('fill-current')).toBe(true);
      // Two positive runs (start, end) and one negative run.
      expect(subpaths(dOf(surplus))).toBe(2);
      expect(subpaths(dOf(deficit))).toBe(1);

      const line = q(id, 'path.series-line[data-series="profit"]');
      expect(line?.classList.contains('text-gray-900')).toBe(true);
      expect(subpaths(dOf(line))).toBe(1);

      // Baseline 0 is drawn dashed across the plot.
      const baseline = q(id, 'line.baseline');
      expect(baseline).toBeTruthy();
      expect(baseline!.getAttribute('stroke-dasharray')).toBe('4 3');
      expect(baseline!.getAttribute('x1')).toBe('40');
      expect(baseline!.getAttribute('x2')).toBe('580');
      expect(baseline!.classList.contains('text-gray-500')).toBe(true);

      // Crossings: 4 → −2 between x=1 and 2 at t = 4/6; −4 → 2 at t = 4/6.
      const baseY = Number(baseline!.getAttribute('y1'));
      const linePts = coords(dOf(line));
      const xAt = (year: number) => linePts[year][0];
      const cross1 = xAt(1) + (4 / 6) * (xAt(2) - xAt(1));
      const cross2 = xAt(3) + (4 / 6) * (xAt(4) - xAt(3));
      const deficitPts = coords(dOf(deficit));
      const xs = deficitPts.map((p) => p[0]);
      expect(Math.min(...xs)).toBeCloseTo(cross1, 6);
      expect(Math.max(...xs)).toBeCloseTo(cross2, 6);
      // Crossing vertices sit on the baseline.
      deficitPts
        .filter((p) => Math.abs(p[0] - cross1) < 1e-6)
        .forEach((p) => expect(p[1]).toBeCloseTo(baseY, 6));

      // DOM order: fills, baseline, series, hover.
      const order = [
        q(id, 'g.fills'),
        baseline,
        q(id, 'g.surplus-deficit g.series'),
      ];
      expect(
        order[0]!.compareDocumentPosition(order[1]!) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      expect(
        order[1]!.compareDocumentPosition(order[2]!) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      expect(q(id, 'rect.surplus-deficit-hover')).toBeTruthy();
      expect(surplus!.getAttribute('clip-path')).toMatch(/^url\(#sd-.*-clip\)$/);
    }
  });

  it('uses custom colours', () => {
    render(
      <AreaChart
        {...base}
        id="sd-colours"
        surplusDeficit={{
          positiveClassName: 'text-blue-600',
          negativeClassName: 'text-orange-600',
          baselineClassName: 'text-black',
        }}
      />
    );
    expect(q('sd-colours', 'path.surplus')!.classList.contains('text-blue-600')).toBe(true);
    expect(q('sd-colours', 'path.surplus')!.classList.contains('text-green-600')).toBe(false);
    expect(q('sd-colours', 'path.deficit')!.classList.contains('text-orange-600')).toBe(true);
    expect(q('sd-colours', 'line.baseline')!.classList.contains('text-black')).toBe(true);
  });

  it('fills against a numeric baseline, keeps it in the y-domain, and can hide it', () => {
    const data = [
      { year: 0, score: 60 },
      { year: 1, score: 80 },
      { year: 2, score: 70 },
    ];
    const { rerender } = render(
      <AreaChart
        {...layout}
        id="sd-baseline"
        data={data}
        x={{ key: 'year' }}
        y={[{ key: 'score' }]}
        surplusDeficit={{ baseline: 75 }}
      />
    );
    const baseline = q('sd-baseline', 'line.baseline')!;
    expect(baseline).toBeTruthy();
    // Domain spans 60..80 and includes 75: baseline lies inside the plot.
    const by = Number(baseline.getAttribute('y1'));
    expect(by).toBeGreaterThan(20);
    expect(by).toBeLessThan(360);
    expect(q('sd-baseline', 'path.surplus')).toBeTruthy();
    expect(q('sd-baseline', 'path.deficit')).toBeTruthy();

    // Baseline outside the data range is still inside the domain.
    rerender(
      <AreaChart
        {...layout}
        id="sd-baseline"
        data={data}
        x={{ key: 'year' }}
        y={[{ key: 'score' }]}
        surplusDeficit={{ baseline: 100, showBaseline: false }}
      />
    );
    expect(q('sd-baseline', 'line.baseline')).toBeNull();
    expect(q('sd-baseline', 'path.surplus')).toBeNull();
    expect(q('sd-baseline', 'path.deficit')).toBeTruthy();
    expect(yTicks('sd-baseline').get('100')).toBeDefined();
  });

  it('does not force 0 into the y-domain for a non-zero baseline', () => {
    render(
      <AreaChart
        {...layout}
        id="sd-nozero"
        data={[
          { year: 0, score: 60 },
          { year: 1, score: 80 },
        ]}
        x={{ key: 'year' }}
        y={[{ key: 'score' }]}
        surplusDeficit={{ baseline: 70 }}
      />
    );
    const labels = [...yTicks('sd-nozero').keys()].map(Number);
    expect(Math.min(...labels)).toBeGreaterThan(0);
  });

  it('respects pinned y.start / y.end and clips', () => {
    render(
      <AreaChart
        {...layout}
        id="sd-pinned"
        data={profit}
        x={{ key: 'year' }}
        y={[{ key: 'profit', start: 1, end: 3 }]}
        surplusDeficit
      />
    );
    const ticks = yTicks('sd-pinned');
    expect(ticks.get('1.0')).toBeCloseTo(360, 2);
    expect(ticks.get('3.0')).toBeCloseTo(20, 2);
    expect(q('sd-pinned', 'path.surplus')!.getAttribute('clip-path')).toContain('-clip');
  });

  describe('between two series', () => {
    const data: Row[] = [
      { year: 0, actual: 1, plan: 2 },
      { year: 1, actual: 3, plan: 2 },
      { year: 2, actual: 5, plan: 4 },
      { year: 3, actual: 3, plan: 5 },
    ];

    it('fills each other y series against the reference, which is drawn even if not in y', () => {
      render(
        <AreaChart
          {...layout}
          id="sd-series"
          data={data}
          x={{ key: 'year' }}
          y={[{ key: 'actual', className: 'text-blue-800' }]}
          surplusDeficit={{ baseline: { key: 'plan' } }}
        />
      );
      expect(q('sd-series', 'line.baseline')).toBeNull();
      const lines = qa('sd-series', 'path.series-line');
      expect(lines.map((l) => l.getAttribute('data-series'))).toEqual([
        'actual',
        'plan',
      ]);
      expect(lines[0].classList.contains('text-blue-800')).toBe(true);
      expect(q('sd-series', 'g.fill[data-series="actual"] path.surplus')).toBeTruthy();
      expect(q('sd-series', 'g.fill[data-series="actual"] path.deficit')).toBeTruthy();
      // Reference included in the domain.
      expect([...yTicks('sd-series').keys()].map(Number).some((n) => n <= 1)).toBe(true);
    });

    it('never fills the reference series against itself and uses its className', () => {
      render(
        <AreaChart
          {...layout}
          id="sd-series-in-y"
          data={data}
          x={{ key: 'year' }}
          y={[
            { key: 'actual' },
            { key: 'plan', className: 'text-gray-500' },
          ]}
          surplusDeficit={{ baseline: { key: 'plan' } }}
        />
      );
      const fills = qa('sd-series-in-y', 'g.fill');
      expect(fills.map((f) => f.getAttribute('data-series'))).toEqual(['actual']);
      const lines = qa('sd-series-in-y', 'path.series-line');
      expect(lines).toHaveLength(2);
      expect(lines[1].classList.contains('text-gray-500')).toBe(true);
    });

    it('splits a crossing on the interpolated reference', () => {
      // d: year 2 → +1, year 3 → −2; t = 1/3. Reference 4 → 5, r_c = 4 + 1/3.
      render(
        <AreaChart
          {...layout}
          id="sd-series-cross"
          data={data}
          x={{ key: 'year' }}
          y={[{ key: 'actual' }]}
          surplusDeficit={{ baseline: { key: 'plan' } }}
        />
      );
      const actual = coords(dOf(q('sd-series-cross', 'path.series-line[data-series="actual"]')));
      const plan = coords(dOf(q('sd-series-cross', 'path.series-line[data-series="plan"]')));
      const xc = actual[2][0] + (1 / 3) * (actual[3][0] - actual[2][0]);
      const yc = plan[2][1] + (1 / 3) * (plan[3][1] - plan[2][1]);
      const surplus = coords(dOf(q('sd-series-cross', 'path.surplus')));
      const hit = surplus.filter((p) => Math.abs(p[0] - xc) < 1e-6);
      expect(hit.length).toBeGreaterThan(0);
      hit.forEach((p) => expect(p[1]).toBeCloseTo(yc, 6));
    });

    it('breaks the fill but keeps the compared line where the reference is missing', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      render(
        <AreaChart
          {...layout}
          id="sd-ref-gap"
          data={[
            { year: 0, actual: 3, plan: 2 },
            { year: 1, actual: 4, plan: 2 },
            { year: 2, actual: 4, plan: null },
            { year: 3, actual: 1, plan: 2 },
            { year: 4, actual: 1, plan: 2 },
          ]}
          x={{ key: 'year' }}
          y={[{ key: 'actual' }]}
          surplusDeficit={{ baseline: { key: 'plan' } }}
        />
      );
      expect(subpaths(dOf(q('sd-ref-gap', 'path.series-line[data-series="actual"]')))).toBe(1);
      expect(subpaths(dOf(q('sd-ref-gap', 'path.series-line[data-series="plan"]')))).toBe(2);
      expect(subpaths(dOf(q('sd-ref-gap', 'path.surplus')))).toBe(1);
      expect(subpaths(dOf(q('sd-ref-gap', 'path.deficit')))).toBe(1);
      expect(warn).not.toHaveBeenCalled();
    });

    it('warns when the reference series has no finite values, drawing compared lines only', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      render(
        <AreaChart
          {...layout}
          id="sd-ref-none"
          data={profit}
          x={{ key: 'year' }}
          y={[{ key: 'profit' }]}
          surplusDeficit={{ baseline: { key: 'missing' } }}
        />
      );
      expect(qa('sd-ref-none', 'path.surplus, path.deficit')).toHaveLength(0);
      expect(subpaths(dOf(q('sd-ref-none', 'path.series-line[data-series="profit"]')))).toBe(1);
      expect(warn).toHaveBeenCalledWith(
        '[headless-charts] AreaChart#sd-ref-none: surplusDeficit baseline series "missing" has no finite values; nothing is filled.'
      );
    });

    it('warns when the reference is the only series in y', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      render(
        <AreaChart
          {...layout}
          id="sd-ref-only"
          data={profit}
          x={{ key: 'year' }}
          y={[{ key: 'profit' }]}
          surplusDeficit={{ baseline: { key: 'profit' } }}
        />
      );
      expect(qa('sd-ref-only', 'g.fill')).toHaveLength(0);
      expect(qa('sd-ref-only', 'path.series-line')).toHaveLength(1);
      expect(warn).toHaveBeenCalledWith(
        '[headless-charts] AreaChart#sd-ref-only: surplusDeficit baseline series "profit" is the only series in y; there is nothing to compare it with.'
      );
    });
  });

  describe('gaps and invalid data', () => {
    it.each([
      ['null', null],
      ['NaN', NaN],
      ['Infinity', Infinity],
      ['numeric string', '3'],
      ['undefined', undefined],
    ])('breaks fills and lines at a %s value without NaN', (_label, bad) => {
      render(
        <AreaChart
          {...layout}
          id="sd-gap"
          data={[
            { year: 0, profit: 2 },
            { year: 1, profit: 3 },
            { year: 2, profit: bad },
            { year: 3, profit: -3 },
            { year: 4, profit: -1 },
          ]}
          x={{ key: 'year' }}
          y={[{ key: 'profit' }]}
          surplusDeficit
        />
      );
      const line = dOf(q('sd-gap', 'path.series-line'));
      expect(subpaths(line)).toBe(2);
      for (const p of qa('sd-gap', '.surplus-deficit path')) {
        expect(dOf(p)).not.toContain('NaN');
      }
      expect(subpaths(dOf(q('sd-gap', 'path.surplus')))).toBe(1);
      expect(subpaths(dOf(q('sd-gap', 'path.deficit')))).toBe(1);
    });

    it('breaks at an invalid x and at duplicate consecutive x', () => {
      render(
        <AreaChart
          {...layout}
          id="sd-x"
          data={[
            { year: 0, profit: 2 },
            { year: 1, profit: 3 },
            { year: 'bad', profit: 3 },
            { year: 2, profit: 3 },
            { year: 3, profit: 3 },
            { year: 3, profit: 2 },
            { year: 4, profit: 2 },
          ]}
          x={{ key: 'year' }}
          y={[{ key: 'profit' }]}
          surplusDeficit
        />
      );
      // [0,1] | [2,3] | [3,4]
      expect(subpaths(dOf(q('sd-x', 'path.series-line')))).toBe(3);
      expect(dOf(q('sd-x', 'path.series-line'))).not.toContain('NaN');
    });

    it('draws nothing for lone points, empty data, or y = []', () => {
      render(
        <AreaChart
          {...layout}
          id="sd-lone"
          data={[
            { year: 0, profit: 2 },
            { year: 1, profit: null },
            { year: 2, profit: -2 },
          ]}
          x={{ key: 'year' }}
          y={[{ key: 'profit' }]}
          surplusDeficit
        />
      );
      expect(qa('sd-lone', '.surplus-deficit path')).toHaveLength(1);
      expect(dOf(q('sd-lone', 'path.series-line'))).toBe('');

      expect(() =>
        render(
          <AreaChart {...layout} id="sd-empty-data" data={[]} x={{ key: 'year' }} y={[{ key: 'profit' }]} surplusDeficit />
        )
      ).not.toThrow();
      expect(qa('sd-empty-data', 'path.surplus, path.deficit')).toHaveLength(0);

      render(
        <AreaChart {...layout} id="sd-no-y" data={profit} x={{ key: 'year' }} y={[]} surplusDeficit={{ baseline: 1 }} />
      );
      expect(q('sd-no-y', 'line.baseline')).toBeTruthy();
      expect(qa('sd-no-y', 'path.series-line')).toHaveLength(0);

      render(
        <AreaChart
          {...layout}
          id="sd-no-y-series"
          data={profit}
          x={{ key: 'year' }}
          y={[]}
          surplusDeficit={{ baseline: { key: 'profit' } }}
        />
      );
      expect(qa('sd-no-y-series', 'path.series-line')).toHaveLength(1);
    });

    it('draws lines but no fill when the series equals the reference everywhere', () => {
      render(
        <AreaChart {...layout} id="sd-equal" data={profit.map((d) => ({ ...d, profit: 0 }))} x={{ key: 'year' }} y={[{ key: 'profit' }]} surplusDeficit />
      );
      expect(qa('sd-equal', 'path.surplus, path.deficit')).toHaveLength(0);
      expect(subpaths(dOf(q('sd-equal', 'path.series-line')))).toBe(1);
    });

    it('works on a time axis', () => {
      render(
        <AreaChart
          {...layout}
          id="sd-time"
          data={[
            { date: '2020-01-01', profit: 2 },
            { date: '2020-02-01', profit: -2 },
            { date: 'bad', profit: 1 },
            { date: '2020-04-01', profit: 3 },
            { date: '2020-05-01', profit: 1 },
          ]}
          x={{ key: 'date', scalingFunction: 'time', time: { isISO: true } }}
          y={[{ key: 'profit' }]}
          surplusDeficit
        />
      );
      expect(subpaths(dOf(q('sd-time', 'path.series-line')))).toBe(2);
      const surplus = dOf(q('sd-time', 'path.surplus'));
      expect(surplus).not.toContain('NaN');
      expect(subpaths(surplus)).toBe(2);
      expect(subpaths(dOf(q('sd-time', 'path.deficit')))).toBe(1);
    });
  });

  describe('stacking and bands', () => {
    it('warns when stacking is passed with the mode on, and ignores it', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      render(
        <AreaChart {...base} id="sd-stack" surplusDeficit stacking={{ type: 'diverging' }} />
      );
      expect(warn).toHaveBeenCalledWith(
        '[headless-charts] AreaChart#sd-stack: surplusDeficit ignores stacking; series are drawn at their raw values.'
      );
      render(
        <AreaChart {...base} id="sd-stack-u" surplusDeficit stacking={undefined} />
      );
      expect(warn).toHaveBeenCalledWith(
        '[headless-charts] AreaChart#sd-stack-u: surplusDeficit ignores stacking; series are drawn at their raw values.'
      );
      // Raw values: the line passes through the unstacked points.
      expect(q('sd-stack', '.area')).toBeNull();
    });

    it('does not warn when stacking is not passed, or when the mode is off', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      render(<AreaChart {...base} id="sd-nostack" surplusDeficit />);
      render(
        <AreaChart {...base} id="sd-off" surplusDeficit={false} stacking={{ type: 'normal' }} />
      );
      expect(warn).not.toHaveBeenCalled();
      expect(q('sd-off', '.area')).toBeTruthy();
      expect(q('sd-off', '.surplus-deficit')).toBeNull();
    });

    it('lets non-empty bands win with a warning', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      render(
        <AreaChart
          {...layout}
          id="sd-bands"
          data={[{ year: 0, profit: 2, lo: 1, hi: 3 }, { year: 1, profit: 3, lo: 1, hi: 4 }]}
          x={{ key: 'year' }}
          y={[{ key: 'profit' }]}
          bands={[{ low: 'lo', high: 'hi' }]}
          surplusDeficit
          stacking={{ type: 'normal' }}
        />
      );
      expect(q('sd-bands', '.fan')).toBeTruthy();
      expect(q('sd-bands', '.surplus-deficit')).toBeNull();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(
        '[headless-charts] AreaChart#sd-bands: bands and surplusDeficit cannot be combined; drawing the fan chart and ignoring surplusDeficit.'
      );
    });

    it('treats empty bands as absent', () => {
      render(<AreaChart {...base} id="sd-bands-empty" bands={[]} surplusDeficit />);
      expect(q('sd-bands-empty', '.surplus-deficit')).toBeTruthy();
    });

    it('leaves stacked rendering unchanged when the mode is off or null', () => {
      render(<AreaChart {...base} id="sd-plain" />);
      const plain = qa('sd-plain', '.area path').map(dOf);
      render(<AreaChart {...base} id="sd-null" surplusDeficit={null as unknown as boolean} />);
      render(<AreaChart {...base} id="sd-false" surplusDeficit={false} />);
      expect(qa('sd-null', '.area path').map(dOf)).toEqual(plain);
      expect(qa('sd-false', '.area path').map(dOf)).toEqual(plain);
      expect(q('sd-false', '.surplus-deficit')).toBeNull();
    });
  });

  describe('tooltip', () => {
    const hover = (id: string, clientX: number) =>
      fireEvent.mouseMove(q(id, 'rect.surplus-deficit-hover')!, {
        clientX,
        clientY: 100,
      });
    const tip = (id: string) => document.getElementById(`tooltip-${id}`)?.innerHTML ?? '';

    it('shows x and series only for baseline 0', () => {
      render(<AreaChart {...base} id="sd-tip0" surplusDeficit tooltip={{}} />);
      hover('sd-tip0', 40);
      expect(tip('sd-tip0')).toBe('0<br>profit: 2');
    });

    it('adds baseline and difference for a non-zero numeric baseline', () => {
      render(
        <AreaChart {...base} id="sd-tipb" surplusDeficit={{ baseline: 3 }} tooltip={{}} />
      );
      hover('sd-tipb', 40);
      expect(tip('sd-tipb')).toBe('0<br>profit: 2<br>baseline: 3<br>difference: -1');
    });

    it('adds the reference series when not in y, and the difference for one compared series', () => {
      render(
        <AreaChart
          {...layout}
          id="sd-tips"
          data={[{ year: 0, actual: 5, plan: 3 }, { year: 1, actual: 2, plan: 3 }]}
          x={{ key: 'year' }}
          y={[{ key: 'actual' }]}
          surplusDeficit={{ baseline: { key: 'plan' } }}
          tooltip={{}}
        />
      );
      hover('sd-tips', 40);
      expect(tip('sd-tips')).toBe('0<br>actual: 5<br>plan: 3<br>difference: 2');
    });

    it('omits the difference when more than one series is compared', () => {
      render(
        <AreaChart
          {...layout}
          id="sd-tipm"
          data={[{ year: 0, a: 5, b: 1 }, { year: 1, a: 2, b: 3 }]}
          x={{ key: 'year' }}
          y={[{ key: 'a' }, { key: 'b' }]}
          surplusDeficit={{ baseline: 3 }}
          tooltip={{}}
        />
      );
      hover('sd-tipm', 40);
      expect(tip('sd-tipm')).toBe('0<br>a: 5<br>b: 1<br>baseline: 3');
      expect(qa('sd-tipm', 'g.fill')).toHaveLength(2);
    });

    it('lets custom tooltip.html win', () => {
      render(
        <AreaChart
          {...base}
          id="sd-tipc"
          surplusDeficit={{ baseline: 3 }}
          tooltip={{ html: () => 'custom' }}
        />
      );
      hover('sd-tipc', 40);
      expect(tip('sd-tipc')).toBe('custom');
    });

    it('hides the tooltip on mouseleave', () => {
      render(<AreaChart {...base} id="sd-tipleave" surplusDeficit tooltip={{}} />);
      hover('sd-tipleave', 40);
      fireEvent.mouseLeave(q('sd-tipleave', 'rect.surplus-deficit-hover')!);
      const el = document.getElementById('tooltip-sd-tipleave');
      expect(el?.classList.contains('opacity-0')).toBe(true);
    });
  });

  it('redraws when surplusDeficit changes', () => {
    const { rerender } = render(<AreaChart {...base} id="sd-toggle" />);
    expect(q('sd-toggle', '.surplus-deficit')).toBeNull();
    rerender(<AreaChart {...base} id="sd-toggle" surplusDeficit />);
    expect(q('sd-toggle', '.surplus-deficit')).toBeTruthy();
    rerender(<AreaChart {...base} id="sd-toggle" surplusDeficit={{ baseline: 1 }} />);
    expect(q('sd-toggle', '.surplus-deficit')).toBeTruthy();
  });

  it('resolves surplus/deficit aliases to the AreaChart variant', () => {
    for (const alias of ['surplus/deficit', 'surplus deficit chart', 'positive negative area']) {
      const resolved = resolveChartRequest(alias);
      expect(resolved?.chart?.name).toBe('AreaChart');
      expect(resolved?.variant?.name).toBe('Surplus/deficit filled line');
    }
  });
});
