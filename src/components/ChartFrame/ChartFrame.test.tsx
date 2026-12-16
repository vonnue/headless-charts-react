import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { max, min } from 'd3-array';

import { sanitizeId } from './context';
import ChartFrame, { Axis, ReferenceLine, useChartFrame, type ChartFrameLayer, type YSide } from '.';

// #101: the frame's own contract, exercised with a minimal custom layer.

type Row = { name: string; v: number; w?: number };
const style = { width: '600px', height: '400px' };
const rows: Row[] = [
  { name: 'a', v: 5, w: 50 },
  { name: 'b', v: 10, w: -20 },
  { name: 'c', v: 20, w: 30 },
];
const draws = vi.fn();

interface DotsProps {
  y: keyof Row;
  data?: Row[];
  yAxis?: YSide;
  zero?: boolean;
  /** Not read; a new literal each render */
  options?: { size: number };
}

const SUPPORTED: ChartFrameLayer['supportedScales'] = [
  ['band', 'linear'],
  ['linear', 'linear'],
];

const Dots = (props: DotsProps) => {
  const { y } = props;
  const ref = useChartFrame(
    {
      name: 'Dots',
      yAxis: props.yAxis,
      data: props.data,
      supportedScales: SUPPORTED,
      measure: ({ data }) => ({
        value: {
          lo: min(data as Row[], (d) => d[y] as number),
          hi: max(data as Row[], (d) => d[y] as number),
          zeroBaseline: props.zero,
        },
      }),
      draw: (ctx) => {
        draws(y);
        ctx.g
          .selectAll('circle')
          .data(ctx.data as Row[])
          .join('circle')
          .attr('cx', (d) => ctx.scales.x.position(d))
          .attr('cy', (d) => (ctx.y?.scale as (v: number) => number)(d[y] as number))
          .attr('clip-path', `url(#${ctx.clipId})`);
        return {
          tooltipRows: (datums) =>
            (datums as Row[]).map((d) => ({ key: y, label: y, value: d[y], datum: d })),
        };
      },
    },
    props,
  );
  return <g ref={ref} data-layer='dots' />;
};

const svgOf = (id: string) => document.getElementById(id) as unknown as SVGSVGElement;
const cys = (id: string, layer = 0) =>
  Array.from(svgOf(id).querySelectorAll('g[data-layer="dots"]')[layer].querySelectorAll('circle')).map((c) =>
    Number(c.getAttribute('cy')),
  );
const band = { type: 'band', key: 'name' } as const;

afterEach(() => {
  draws.mockClear();
  vi.restoreAllMocks();
});

describe('ChartFrame (#101)', () => {
  it('one plot clip with a DOM-safe id; layers in their own <g> in JSX order', () => {
    render(
      <ChartFrame id='cf one.1' style={style} data={rows} x={band}>
        <Dots y='v' />
        <Axis side='bottom' />
        <Dots y='w' />
      </ChartFrame>,
    );
    const svg = svgOf('cf one.1');
    expect(svg.querySelectorAll('clipPath')).toHaveLength(1);
    const clipId = svg.querySelector('clipPath')?.id as string;
    expect(clipId).toMatch(/^cf_one_1-[a-z0-9]+-plot-clip$/);
    expect(clipId).not.toBe(`${sanitizeId('cf_one.1')}-plot-clip`);
    expect(svg.querySelector('circle')?.getAttribute('clip-path')).toBe(`url(#${clipId})`);
    expect(Array.from(svg.querySelectorAll(':scope > g > g')).map((g) => g.getAttribute('data-layer'))).toEqual([
      'dots',
      'axis',
      'dots',
    ]);
  });

  it('margins merge per side over 40; the clip is the plot area', () => {
    render(
      <ChartFrame id='cf-m' style={style} data={rows} x={band} margin={{ left: 10 }} padding={{ top: 5 }}>
        <Dots y='v' />
      </ChartFrame>,
    );
    const rect = svgOf('cf-m').querySelector('clipPath rect');
    expect([rect?.getAttribute('x'), rect?.getAttribute('y'), rect?.getAttribute('width'), rect?.getAttribute('height')]).toEqual(
      ['10', '45', '550', '315'],
    );
  });

  it('a band x places a point at the band centre', () => {
    render(
      <ChartFrame id='cf-band' style={style} data={rows} x={{ ...band, bandPadding: 0 }}>
        <Dots y='v' />
      </ChartFrame>,
    );
    const cx = Array.from(svgOf('cf-band').querySelectorAll('circle')).map((c) => Number(c.getAttribute('cx')));
    // Plot 40..560 in three bands of 173.3.
    expect(cx[0]).toBeCloseTo(40 + 520 / 6, 6);
    expect(cx[2]).toBeCloseTo(560 - 520 / 6, 6);
  });

  it('a value scale is the union of its layers, with 0 when a layer asks for it', () => {
    render(
      <ChartFrame id='cf-union' style={style} data={rows} x={band}>
        <Dots y='v' zero />
        <Dots y='w' />
      </ChartFrame>,
    );
    // Domain [-20, 50] over 360..40: w=50 at the top, w=-20 at the bottom.
    const [a, b] = cys('cf-union', 1);
    expect(a).toBeCloseTo(40, 6);
    expect(b).toBeCloseTo(360, 6);
  });

  it('finite start/end pins win; y.right is its own scale', () => {
    render(
      <ChartFrame
        id='cf-pins'
        style={style}
        data={rows}
        x={band}
        y={{ left: { type: 'linear', start: 0, end: 40 }, right: { type: 'linear' } }}
      >
        <Dots y='v' />
        <Dots y='w' yAxis='right' />
      </ChartFrame>,
    );
    expect(cys('cf-pins')[2]).toBeCloseTo(360 - (20 / 40) * 320, 6);
    expect(cys('cf-pins', 1)[0]).toBeCloseTo(40, 6);
  });

  it('a layer may pass its own data', () => {
    render(
      <ChartFrame id='cf-data' style={style} data={rows} x={band}>
        <Dots y='v' data={[{ name: 'z', v: 1 }]} />
      </ChartFrame>,
    );
    expect(svgOf('cf-data').querySelectorAll('circle')).toHaveLength(1);
  });

  it('an unsupported scale pair warns and draws nothing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <ChartFrame id='cf-pair' style={style} data={rows} x={{ type: 'time', key: 'name' }}>
        <Dots y='v' />
      </ChartFrame>,
    );
    expect(svgOf('cf-pair').querySelectorAll('circle')).toHaveLength(0);
    expect(warn.mock.calls.flat().join(' ')).toContain('Dots cannot draw on an x of type "time"');
  });

  it('an Axis on a side with no scale warns and draws nothing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <ChartFrame id='cf-axis' style={style} data={rows} x={band}>
        <Dots y='v' />
        <Axis side='right' />
        <Axis side='left' label='V' />
      </ChartFrame>,
    );
    expect(svgOf('cf-axis').querySelectorAll('[data-testid="y-axis"]')).toHaveLength(1);
    expect(svgOf('cf-axis').querySelector('.axis--left-y')?.textContent).toContain('V');
    expect(warn.mock.calls.flat().join(' ')).toContain('<Axis side="right"> has no right scale');
  });

  it('a ReferenceLine spans the plot at its value, with its label outside the clip', () => {
    render(
      <ChartFrame id='cf-ref' style={style} data={rows} x={band} y={{ left: { type: 'linear', start: 0, end: 40 } }}>
        <Dots y='v' />
        <ReferenceLine y={10} label='target' className='text-red-500' />
      </ChartFrame>,
    );
    const line = svgOf('cf-ref').querySelector('line.reference-line');
    expect(line?.getAttribute('y1')).toBe('280');
    expect([line?.getAttribute('x1'), line?.getAttribute('x2')]).toEqual(['40', '560']);
    expect(line?.getAttribute('clip-path')).toBe('url(#cf-ref-plot-clip)');
    const label = svgOf('cf-ref').querySelector('text.reference-label');
    expect(label?.textContent).toBe('target');
    expect(label?.hasAttribute('clip-path')).toBe(false);
  });

  it('a child outside a frame throws', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Dots y='v' />)).toThrow('Dots must be rendered inside <ChartFrame>.');
  });

  it('inline literal props do not repaint; StrictMode registers each child once', () => {
    const view = (n: number) => (
      <StrictMode>
        <ChartFrame id='cf-strict' style={style} data={rows} x={{ type: 'band', key: 'name' }} margin={{ top: 40 }}>
          <Dots y='v' options={{ size: n > 0 ? 1 : 1 }} />
        </ChartFrame>
      </StrictMode>
    );
    const { rerender } = render(view(0));
    const painted = draws.mock.calls.length;
    expect(svgOf('cf-strict').querySelectorAll('circle')).toHaveLength(3);
    rerender(view(1));
    rerender(view(2));
    expect(draws.mock.calls.length).toBe(painted);
    expect(svgOf('cf-strict').querySelectorAll('g[data-layer]')).toHaveLength(1);
  });

  it('the shared tooltip is on by default with { x, rows } from every layer', () => {
    const html = vi.fn(() => 'tip');
    render(
      <ChartFrame id='cf-tip' style={style} data={rows} x={band} tooltip={{ html }}>
        <Dots y='v' />
        <Dots y='w' yAxis='right' />
      </ChartFrame>,
    );
    fireEvent.mouseMove(svgOf('cf-tip'), { clientX: 300, clientY: 100 });
    expect(html).toHaveBeenLastCalledWith({
      x: 'b',
      rows: [
        { layer: 0, key: 'v', label: 'v', value: 10, datum: rows[1] },
        { layer: 1, key: 'w', label: 'w', value: -20, datum: rows[1] },
      ],
    });
    expect(document.getElementById('tooltip-cf-tip')?.innerHTML).toBe('tip');
  });

  it('the default shared tooltip escapes and lists the rows; tooltip={false} turns it off', () => {
    const data = [{ name: '<b>', v: 1 }];
    const { rerender } = render(
      <ChartFrame id='cf-tip2' style={style} data={data} x={band}>
        <Dots y='v' />
      </ChartFrame>,
    );
    fireEvent.mouseMove(svgOf('cf-tip2'), { clientX: 300, clientY: 100 });
    const tip = document.getElementById('tooltip-cf-tip2');
    expect(tip?.innerHTML).toContain('&lt;b&gt;');
    expect(tip?.textContent).toContain('v: 1');
    rerender(
      <ChartFrame id='cf-tip3' style={style} data={data} x={band} tooltip={false}>
        <Dots y='v' />
      </ChartFrame>,
    );
    fireEvent.mouseMove(svgOf('cf-tip3'), { clientX: 300, clientY: 100 });
    expect(document.getElementById('tooltip-cf-tip3')?.style.opacity ?? '0').not.toBe('1');
  });

  it('hover groups rows once per paint and picks the nearest x, and skips a NaN x', () => {
    let reads = 0;
    const row = (x: number, v: number) => ({
      get x() {
        reads += 1;
        return x;
      },
      v,
    });
    const data = [row(0, 1), row(10, 2), row(Number.NaN, 3), row(20, 4)] as unknown as Row[];
    const html = vi.fn(() => '');
    render(
      <ChartFrame id='cf-hover' style={style} data={data} x={{ type: 'linear', key: 'x' }} tooltip={{ html }}>
        <Dots y='v' />
      </ChartFrame>,
    );
    const at = (clientX: number) => fireEvent.mouseMove(svgOf('cf-hover'), { clientX, clientY: 100 });
    const lastX = () => (html.mock.calls.at(-1) as unknown as [{ x: number }])[0].x;
    at(300); // plot 40..560 over [0, 20]: 300 is x = 10
    expect(lastX()).toBe(10);
    const after = reads;
    at(560);
    at(40);
    expect(lastX()).toBe(0);
    expect(reads).toBe(after); // no row is read again by a move
  });

  it('a linear x reverses its range with reverse', () => {
    const data = [
      { name: 'a', x: 0, v: 1 },
      { name: 'b', x: 10, v: 2 },
    ];
    render(
      <ChartFrame id='cf-rev' style={style} data={data} x={{ type: 'linear', key: 'x', reverse: true }}>
        <Dots y='v' />
      </ChartFrame>,
    );
    const cx = Array.from(svgOf('cf-rev').querySelectorAll('circle')).map((c) => Number(c.getAttribute('cx')));
    expect(cx).toEqual([560, 40]);
  });
});
