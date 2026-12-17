/**
 * AreaChart fan-chart option (`bands`, #103).
 *
 * Nested bands sit under the central series line, innermost on top.
 * Missing, non-finite, and inverted edges are skipped; an empty band
 * is not drawn. The y-domain covers valid band bounds and respects
 * pinned `y.start` / `y.end`. Catalog aliases resolve to AreaChart.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { resolveChartRequest } from '@/catalog';
import { tickPositions } from '@/test-utils/axisTicks';

import AreaChart from '.';

const layout = {
  style: { width: '600px', height: '400px' },
  margin: { top: 20, right: 20, bottom: 40, left: 40 },
  padding: { top: 0, right: 0, bottom: 0, left: 0 },
};
// 400px tall, margin top 20 / bottom 40, padding 0 → y range [360, 20].
const BOTTOM = 360;
const TOP = 20;

const fanData = [
  { year: 2020, median: 10, p05: 2, p95: 20, p25: 6, p75: 14 },
  { year: 2021, median: 12, p05: 3, p95: 22, p25: 7, p75: 16 },
  { year: 2022, median: 15, p05: 4, p95: 28, p25: 9, p75: 19 },
];

const twoBands = [
  { low: 'p05', high: 'p95', className: 'text-blue-200', label: '90%' },
  { low: 'p25', high: 'p75', className: 'text-blue-400', label: '50%' },
];

const yTicks = (container: HTMLElement) =>
  tickPositions(container.querySelector('.axis--y'), 'vertical');

describe('AreaChart fan chart (#103)', () => {
  beforeEach(() => {
    document.querySelectorAll('[id^="tooltip"]').forEach((el) => el.remove());
  });

  it('draws nested bands under the central line, innermost on top', () => {
    const { container } = render(
      <AreaChart
        {...layout}
        id="fan-nested"
        data={fanData}
        x={{ key: 'year' }}
        y={[{ key: 'median', className: 'text-blue-800' }]}
        bands={twoBands}
      />
    );

    const svg = screen.getByTestId('fan-nested');
    const bandPaths = svg.querySelectorAll('.bands path');
    const seriesPath = svg.querySelector('.series .series-line');

    expect(bandPaths).toHaveLength(2);
    expect(bandPaths[0].getAttribute('data-label')).toBe('90%');
    expect(bandPaths[1].getAttribute('data-label')).toBe('50%');
    expect(bandPaths[0].classList.contains('text-blue-200')).toBe(true);
    expect(bandPaths[1].classList.contains('text-blue-400')).toBe(true);
    expect(seriesPath).toBeTruthy();
    expect(seriesPath?.classList.contains('text-blue-800')).toBe(true);

    // Later SVG siblings paint on top: outer, then inner, then the line.
    expect(
      bandPaths[0].compareDocumentPosition(bandPaths[1]) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      bandPaths[1].compareDocumentPosition(seriesPath!) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    // Stacked-area groups are not used in fan mode.
    expect(svg.querySelector('.area')).toBeNull();
    // Paths should not contain NaN from missing edges.
    [...bandPaths, seriesPath].forEach((path) => {
      expect(path?.getAttribute('d') ?? '').not.toContain('NaN');
    });
    expect(container.querySelector('#fan-nested')).toBeTruthy();
  });

  it('draws a single band under the central line', () => {
    render(
      <AreaChart
        {...layout}
        id="fan-single"
        data={fanData}
        x={{ key: 'year' }}
        y={[{ key: 'median' }]}
        bands={[{ low: 'p05', high: 'p95', label: '90%' }]}
      />
    );

    const svg = screen.getByTestId('fan-single');
    expect(svg.querySelectorAll('.bands path')).toHaveLength(1);
    expect(svg.querySelectorAll('.series .series-line')).toHaveLength(1);
    expect(svg.querySelector('.bands path')?.getAttribute('data-label')).toBe(
      '90%'
    );
  });

  it('skips missing, non-finite, and inverted edges, and omits an empty band', () => {
    const sparse: Array<{
      year: number;
      median: number;
      lo?: number;
      hi?: number;
      emptyLo?: number;
      emptyHi?: number;
      invLo: number;
      invHi: number;
    }> = [
      { year: 2020, median: 10, lo: 5, hi: 15, invLo: 15, invHi: 5 },
      { year: 2021, median: 12, lo: undefined, hi: 16, invLo: 17, invHi: 8 },
      { year: 2022, median: 11, lo: 6, hi: Number.NaN, invLo: 14, invHi: 7 },
      { year: 2023, median: 13, lo: 8, hi: 7, invLo: 12, invHi: 4 },
      { year: 2024, median: 14, lo: 9, hi: 18, invLo: 20, invHi: 10 },
    ];
    // A hole in the array must not throw.
    delete sparse[1].lo;
    const data = [] as typeof sparse;
    data[0] = sparse[0];
    data[2] = sparse[1];
    data[3] = sparse[2];
    data[4] = sparse[3];
    data[5] = sparse[4];

    expect(() =>
      render(
        <AreaChart
          {...layout}
          id="fan-skipped"
          data={data}
          x={{ key: 'year' }}
          y={[{ key: 'median' }]}
          bands={[
            { low: 'lo', high: 'hi', label: 'valid' },
            { low: 'emptyLo', high: 'emptyHi', label: 'empty' },
            { low: 'invLo', high: 'invHi', label: 'inverted' },
          ]}
        />
      )
    ).not.toThrow();

    const svg = screen.getByTestId('fan-skipped');
    const bandPaths = svg.querySelectorAll('.bands path');
    // Only the first band has any valid points; empty and fully inverted are skipped.
    expect(bandPaths).toHaveLength(1);
    expect(bandPaths[0].getAttribute('data-label')).toBe('valid');

    const d = bandPaths[0].getAttribute('d') ?? '';
    expect(d).not.toContain('NaN');
    // Valid points at 2020 and 2024 are separated by skipped rows, so d3
    // starts a second subpath.
    expect((d.match(/M/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it('expands the y-domain to cover band bounds', () => {
    const { container } = render(
      <AreaChart
        {...layout}
        id="fan-domain"
        data={[
          { year: 2020, median: 10, lo: 0, hi: 40 },
          { year: 2021, median: 20, lo: 5, hi: 35 },
        ]}
        x={{ key: 'year' }}
        y={[{ key: 'median' }]}
        bands={[{ low: 'lo', high: 'hi' }]}
      />
    );

    const ticks = yTicks(container);
    expect(ticks.get('0')).toBeCloseTo(BOTTOM, 2);
    expect(ticks.get('40')).toBeCloseTo(TOP, 2);
  });

  it('respects pinned y.start and y.end on the central series', () => {
    const { container } = render(
      <AreaChart
        {...layout}
        id="fan-pinned"
        data={[
          { year: 2020, median: 10, lo: 0, hi: 40 },
          { year: 2021, median: 20, lo: 5, hi: 35 },
        ]}
        x={{ key: 'year' }}
        y={[{ key: 'median', start: 10, end: 30 }]}
        bands={[{ low: 'lo', high: 'hi' }]}
      />
    );

    const ticks = yTicks(container);
    expect(ticks.get('10')).toBeCloseTo(BOTTOM, 2);
    expect(ticks.get('30')).toBeCloseTo(TOP, 2);
    // A pin narrows the domain; the unpinned band edge is no longer at the top.
    expect(ticks.get('0')).toBeUndefined();
    expect(ticks.get('40')).toBeUndefined();
  });

  it('spreads a zero-width fan y-domain for equal pins and for flat data', () => {
    const { container: pinned } = render(
      <AreaChart
        {...layout}
        id="fan-equal-pins"
        data={[
          { year: 2020, median: 10, lo: 0, hi: 40 },
          { year: 2021, median: 20, lo: 5, hi: 35 },
        ]}
        x={{ key: 'year' }}
        y={[{ key: 'median', start: 10, end: 10 }]}
        bands={[{ low: 'lo', high: 'hi' }]}
      />
    );
    // Equal pins 10/10 go through niceDomain → [9, 11].
    // d3 labels these ticks "9.0" / "11.0" because 9.5 and 10.5 are also drawn.
    const pinnedTicks = yTicks(pinned);
    expect(pinnedTicks.get('9.0')).toBeCloseTo(BOTTOM, 2);
    expect(pinnedTicks.get('11.0')).toBeCloseTo(TOP, 2);

    const { container: flat } = render(
      <AreaChart
        {...layout}
        id="fan-flat-data"
        data={[
          { year: 2020, median: 10, lo: 10, hi: 10 },
          { year: 2021, median: 10, lo: 10, hi: 10 },
        ]}
        x={{ key: 'year' }}
        y={[{ key: 'median' }]}
        bands={[{ low: 'lo', high: 'hi' }]}
      />
    );
    const flatTicks = yTicks(flat);
    expect(flatTicks.get('9.0')).toBeCloseTo(BOTTOM, 2);
    expect(flatTicks.get('11.0')).toBeCloseTo(TOP, 2);
  });

  it('does not call x.convert when both x bounds are pinned in fan mode', () => {
    const convert = () => {
      throw new Error('x.convert should not run when both x bounds are pinned');
    };
    expect(() =>
      render(
        <AreaChart
          {...layout}
          id="fan-x-pinned-convert"
          data={fanData}
          x={{ key: 'year', start: 2010, end: 2030, convert }}
          y={[{ key: 'median' }]}
          bands={twoBands}
        />
      )
    ).not.toThrow();
    expect(screen.getByTestId('fan-x-pinned-convert')).toBeTruthy();
  });

  it('includes band intervals in the default tooltip', () => {
    render(
      <AreaChart
        {...layout}
        id="fan-tooltip"
        data={fanData}
        x={{ key: 'year' }}
        y={[{ key: 'median' }]}
        bands={twoBands}
        tooltip={{}}
      />
    );

    fireEvent.mouseMove(document.querySelector('#fan-tooltip .fan-hover')!, {
      clientX: 300,
      clientY: 100,
    });

    const tip = document.getElementById('tooltip-fan-tooltip');
    expect(tip?.innerHTML).toContain('median');
    expect(tip?.innerHTML).toContain('90%');
    expect(tip?.innerHTML).toContain('50%');
  });

  it('leaves stacked-area behaviour unchanged when bands is omitted or empty', () => {
    const stackedArgs = {
      ...layout,
      data: fanData,
      x: { key: 'year' },
      y: [{ key: 'median' }, { key: 'p95' }],
    };
    const { rerender } = render(
      <AreaChart {...stackedArgs} id="fan-omitted" />
    );
    const omitted = document.querySelector('#fan-omitted .area');
    expect(omitted).toBeTruthy();
    expect(document.querySelector('#fan-omitted .bands')).toBeNull();

    rerender(<AreaChart {...stackedArgs} id="fan-omitted" bands={[]} />);
    expect(document.querySelector('#fan-omitted .area')).toBeTruthy();
    expect(document.querySelector('#fan-omitted .bands')).toBeNull();
  });

  it('breaks path segments at an invalid date and does not write NaN', () => {
    const data = [
      { date: '2020-01-01', median: 10, lo: 5, hi: 15 },
      { date: 'not-a-date', median: 12, lo: 6, hi: 16 },
      { date: '2020-03-01', median: 14, lo: 7, hi: 18 },
    ];
    render(
      <AreaChart
        {...layout}
        id="fan-invalid-date"
        data={data}
        x={{ key: 'date', scalingFunction: 'time', time: { isISO: true } }}
        y={[{ key: 'median' }]}
        bands={[{ low: 'lo', high: 'hi', label: 'band' }]}
      />
    );

    const svg = screen.getByTestId('fan-invalid-date');
    const paths = [
      ...svg.querySelectorAll('.bands path, .series .series-line'),
    ];
    expect(paths.length).toBeGreaterThan(0);
    paths.forEach((path) => {
      const d = path.getAttribute('d') ?? '';
      expect(d).not.toContain('NaN');
      // Valid rows on either side of the bad date are separate segments.
      expect((d.match(/M/g) ?? []).length).toBeGreaterThanOrEqual(2);
    });
  });

  it('ignores invalid-x rows when computing the fan y-domain', () => {
    const { container } = render(
      <AreaChart
        {...layout}
        id="fan-invalid-date-ydomain"
        data={[
          { date: '2020-01-01', median: 3, lo: 1, hi: 5 },
          { date: 'not-a-date', median: 0, lo: -1000, hi: 1000 },
          { date: '2020-03-01', median: 4, lo: 2, hi: 5 },
        ]}
        x={{ key: 'date', scalingFunction: 'time', time: { isISO: true } }}
        y={[{ key: 'median' }]}
        bands={[{ low: 'lo', high: 'hi' }]}
      />
    );

    const ticks = yTicks(container);
    expect(ticks.get('1')).toBeCloseTo(BOTTOM, 2);
    expect(ticks.get('5')).toBeCloseTo(TOP, 2);
    expect(ticks.get('-1000')).toBeUndefined();
    expect(ticks.get('1000')).toBeUndefined();
  });

  it('does not throw on hover when a row has an invalid date', () => {
    const data = [
      { date: '2020-01-01', median: 10, lo: 5, hi: 15 },
      { date: 'not-a-date', median: 12, lo: 6, hi: 16 },
      { date: '2020-03-01', median: 14, lo: 7, hi: 18 },
    ];
    render(
      <AreaChart
        {...layout}
        id="fan-invalid-date-hover"
        data={data}
        x={{ key: 'date', scalingFunction: 'time', time: { isISO: true } }}
        y={[{ key: 'median' }]}
        bands={[{ low: 'lo', high: 'hi' }]}
        tooltip={{}}
      />
    );

    const hover = document.querySelector('#fan-invalid-date-hover .fan-hover');
    expect(hover).toBeTruthy();
    expect(() =>
      fireEvent.mouseMove(hover!, { clientX: 300, clientY: 100 })
    ).not.toThrow();
  });

  it('draws a finite path when x values are numeric strings', () => {
    render(
      <AreaChart
        {...layout}
        id="fan-numeric-string-x"
        data={[
          { year: '2020', median: 10, lo: 5, hi: 15 },
          { year: '2021', median: 12, lo: 6, hi: 16 },
          { year: '2022', median: 14, lo: 7, hi: 18 },
        ]}
        x={{ key: 'year' }}
        y={[{ key: 'median' }]}
        bands={[{ low: 'lo', high: 'hi' }]}
      />
    );

    const paths = document.querySelectorAll(
      '#fan-numeric-string-x .bands path, #fan-numeric-string-x .series .series-line'
    );
    expect(paths.length).toBeGreaterThan(0);
    paths.forEach((path) => {
      const d = path.getAttribute('d') ?? '';
      expect(d).not.toBe('');
      expect(d).not.toContain('NaN');
    });
  });

  it('uses a numeric x-domain for mixed-length numeric strings', () => {
    const { container } = render(
      <AreaChart
        {...layout}
        id="fan-numeric-string-domain"
        data={[
          { year: '9', median: 10, lo: 5, hi: 15 },
          { year: '10', median: 12, lo: 6, hi: 16 },
          { year: '100', median: 14, lo: 7, hi: 18 },
        ]}
        x={{ key: 'year' }}
        y={[{ key: 'median' }]}
        bands={[{ low: 'lo', high: 'hi' }]}
      />
    );

    // margin.left 40, margin.right 20, width 600 → range [40, 580].
    // Lexical extent of '9','10','100' would be ['10','9'], not [9, 100].
    const d =
      container.querySelector('#fan-numeric-string-domain .series .series-line')
        ?.getAttribute('d') ?? '';
    const xs = Array.from(d.matchAll(/[ML]([-\d.e]+),/g), (m) => Number(m[1]));
    expect(xs.length).toBeGreaterThan(0);
    expect(Math.min(...xs)).toBeCloseTo(40, 6);
    expect(Math.max(...xs)).toBeCloseTo(580, 6);
  });

  it('uses a per-chart clip id for bands and the central line', () => {
    render(
      <>
        <AreaChart
          {...layout}
          id="fan-clip-a"
          data={fanData}
          x={{ key: 'year' }}
          y={[{ key: 'median' }]}
          bands={twoBands}
        />
        <AreaChart
          {...layout}
          id="fan-clip-b"
          data={fanData}
          x={{ key: 'year' }}
          y={[{ key: 'median' }]}
          bands={twoBands}
        />
      </>
    );

    expect(document.getElementById('fan-clip-a-clip')).toBeTruthy();
    expect(document.getElementById('fan-clip-b-clip')).toBeTruthy();
    expect(document.getElementById('clip')).toBeNull();

    const pathsA = document.querySelectorAll(
      '#fan-clip-a .bands path, #fan-clip-a .series .series-line'
    );
    const pathsB = document.querySelectorAll(
      '#fan-clip-b .bands path, #fan-clip-b .series .series-line'
    );
    expect(pathsA.length).toBeGreaterThan(0);
    expect(pathsB.length).toBeGreaterThan(0);
    pathsA.forEach((path) =>
      expect(path.getAttribute('clip-path')).toBe('url(#fan-clip-a-clip)')
    );
    pathsB.forEach((path) =>
      expect(path.getAttribute('clip-path')).toBe('url(#fan-clip-b-clip)')
    );
  });

  it('mounts without throwing when y is an empty array', () => {
    expect(() =>
      render(
        <AreaChart
          {...layout}
          id="fan-empty-y"
          data={fanData}
          x={{ key: 'year' }}
          y={[]}
          bands={twoBands}
        />
      )
    ).not.toThrow();
    expect(screen.getByTestId('fan-empty-y')).toBeTruthy();
    // Bands can still draw; there is no central series and no y[0] axis.
    expect(document.querySelectorAll('#fan-empty-y .series .series-line')).toHaveLength(0);

    expect(() =>
      render(
        <AreaChart
          {...layout}
          id="area-empty-y"
          data={fanData}
          x={{ key: 'year' }}
          y={[]}
        />
      )
    ).not.toThrow();
    expect(screen.getByTestId('area-empty-y')).toBeTruthy();
  });
});

describe('AreaChart fan-chart catalog routing (#103)', () => {
  it.each(['fan chart', 'forecast bands', 'projection fan'] as const)(
    "resolveChartRequest('%s') returns AreaChart with the Fan chart variant",
    (name) => {
      const resolved = resolveChartRequest(name);
      expect(resolved?.chart?.name).toBe('AreaChart');
      expect(resolved?.variant?.name).toBe('Fan chart');
    }
  );
});
