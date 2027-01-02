import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';

import BarChart from '@/components/linear/BarChart';
import LineChart from '@/components/linear/LineChart';
import ChartFrame from '.';
import type { ChartFrameTooltipDatum } from './types';

// #170: the shared tooltip follows the category axis in either orientation.
const style = { width: '600px', height: '400px' };
const data = [
  { t: 0, a: 2, b: 8 },
  { t: 10, a: 5, b: 7 },
  { t: 20, a: 4, b: 6 },
];
const svgOf = (id: string) => document.getElementById(id) as unknown as SVGSVGElement;
const bars = (id: string) => Array.from(svgOf(id).querySelectorAll('g.marks rect'));
const centre = (r: Element, axis: 'x' | 'y') =>
  Number(r.getAttribute(axis)) + Number(r.getAttribute(axis === 'x' ? 'width' : 'height')) / 2;
const tip = (id: string) => document.getElementById('tooltip-' + id)?.textContent ?? '';

describe('ChartFrame tooltip repaint (#179)', () => {
  it.each([
    { transition: 'disabling the tooltip', nextData: data, nextTooltip: false as const },
    { transition: 'clearing the data', nextData: [], nextTooltip: undefined },
  ])('hides a visible tooltip when $transition', ({ nextData, nextTooltip }) => {
    const id = 'tip-repaint';
    const frame = (rows: typeof data, tooltip?: false) => (
      <ChartFrame id={id} style={style} data={rows} x={{ type: 'linear', key: 't' }} tooltip={tooltip}>
        <LineChart.Marks y={[{ key: 'a' }]} />
      </ChartFrame>
    );
    const { rerender } = render(frame(data));
    fireEvent.mouseMove(svgOf(id), { clientX: 40, clientY: 200 });
    expect(document.getElementById(`tooltip-${id}`)).toHaveClass('opacity-100');

    rerender(frame(nextData, nextTooltip));
    expect(document.getElementById(`tooltip-${id}`)).toHaveClass('opacity-0');
    fireEvent.mouseMove(svgOf(id), { clientX: 40, clientY: 200 });
    expect(document.getElementById(`tooltip-${id}`)).toHaveClass('opacity-0');

    rerender(frame(data));
    fireEvent.mouseMove(svgOf(id), { clientX: 40, clientY: 200 });
    expect(document.getElementById(`tooltip-${id}`)).toHaveClass('opacity-100');
  });
});

describe('ChartFrame tooltip category axis (#170)', () => {
  it('shows each horizontal bar in the default tooltip', () => {
    render(
      <ChartFrame id='h-default' style={style} data={data} x={{ type: 'linear' }} y={{ left: { type: 'band', key: 't' } }}>
        <BarChart.Marks x={[{ key: 'a' }]} />
      </ChartFrame>,
    );
    const rects = bars('h-default');
    expect(rects).toHaveLength(3);
    rects.forEach((r, i) => {
      fireEvent.mouseMove(svgOf('h-default'), { clientX: 41, clientY: centre(r, 'y') });
      expect(tip('h-default')).toContain(String(data[i].t));
      expect(tip('h-default')).toContain(`a: ${data[i].a}`);
      data.forEach((other, j) => {
        if (j !== i) expect(tip('h-default')).not.toContain(`a: ${other.a}`);
      });
    });
  });

  it.each(['left', 'right'] as const)('selects horizontal rows by the %s y band, not the x value', (side) => {
    const html = vi.fn(() => 'tip');
    const sparse = [null, ...data, undefined] as unknown as typeof data;
    render(
      <ChartFrame
        id='h-keyed'
        style={style}
        data={sparse}
        x={{ type: 'linear', key: 'a' }}
        y={{ [side]: { type: 'band', key: 't' } }}
        tooltip={{ html }}
      >
        <BarChart.Marks x={[{ key: 'a' }]} yAxis={side} />
        <BarChart.Marks x={[{ key: 'b' }]} yAxis={side} />
      </ChartFrame>,
    );
    // Plot 40..360: three horizontal bands.
    data.forEach((row, i) => {
      fireEvent.mouseMove(svgOf('h-keyed'), { clientX: 41, clientY: 40 + (320 * (i + 0.5)) / 3 });
      const d = (html.mock.calls.at(-1) as unknown as [ChartFrameTooltipDatum])[0];
      expect(d.x).toBe(String(row.t));
      expect(d.rows.map((r) => [r.layer, r.key, r.value, r.datum])).toEqual([
        [0, 'a', row.a, row],
        [1, 'b', row.b, row],
      ]);
    });
  });

  it('keeps vertical bars and lines on the x axis', () => {
    const html = vi.fn(() => 'tip');
    const view = render(
      <ChartFrame id='v-bars' style={style} data={data} x={{ type: 'band', key: 't' }} tooltip={{ html }}>
        <BarChart.Marks y={[{ key: 'a' }]} />
      </ChartFrame>,
    );
    data.forEach((row, i) => {
      fireEvent.mouseMove(svgOf('v-bars'), {
        clientX: centre(bars('v-bars')[i], 'x'),
        clientY: 350 - i * 100,
      });
      const d = (html.mock.calls.at(-1) as unknown as [ChartFrameTooltipDatum])[0];
      expect(d.x).toBe(String(row.t));
      expect(d.rows.map((r) => r.datum)).toEqual([row]);
    });
    view.unmount();

    render(
      <ChartFrame
        id='v-line'
        style={style}
        data={data}
        x={{ type: 'linear', key: 't' }}
        y={{ left: { type: 'band', key: 'b' }, right: { type: 'linear' } }}
        tooltip={{ html }}
      >
        <LineChart.Marks y={[{ key: 'a' }]} yAxis='right' />
      </ChartFrame>,
    );
    // Plot 40..560 over x [0, 20].
    data.forEach((row, i) => {
      fireEvent.mouseMove(svgOf('v-line'), { clientX: 40 + i * 260, clientY: 350 - i * 150 });
      const d = (html.mock.calls.at(-1) as unknown as [ChartFrameTooltipDatum])[0];
      expect(d.x).toBe(row.t);
      expect(d.rows.map((r) => r.datum)).toEqual([row]);
    });
  });

  it('keeps standalone marks and nearest pointer modes', () => {
    const barTooltip = vi.fn(() => 'bar');
    const lineTooltip = vi.fn(() => 'line');
    render(
      <>
        <BarChart
          id='own-bars'
          style={style}
          orientation='horizontal'
          data={data}
          x={[{ key: 'a' }]}
          y={{ key: 't' }}
          tooltip={{ html: barTooltip }}
        />
        <LineChart id='own-line' style={style} data={data} x={{ key: 't' }} y={[{ key: 'a' }]} tooltip={{ html: lineTooltip }} />
      </>,
    );
    const hits = Array.from(svgOf('own-bars').querySelectorAll('[data-testid="bar-hit"]'));
    expect(hits).toHaveLength(3);
    hits.forEach((hit, i) => {
      fireEvent.mouseEnter(hit, { clientX: 100, clientY: centre(hit, 'y') });
      expect((barTooltip.mock.calls.at(-1) as unknown as unknown[] | undefined)?.[0]).toEqual(data[i]);
    });

    const svg = svgOf('own-line');
    const clip = svg.querySelector('clipPath rect') as SVGRectElement;
    const left = Number(clip.getAttribute('x'));
    const width = Number(clip.getAttribute('width'));
    data.forEach((row, i) => {
      fireEvent.mouseMove(svg, { clientX: left + (width * i) / 2, clientY: 300 - i * 100 });
      expect((lineTooltip.mock.calls.at(-1) as unknown as unknown[] | undefined)?.[0]).toEqual(row);
    });
  });
});
