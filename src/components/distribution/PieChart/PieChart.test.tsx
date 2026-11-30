import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { select } from 'd3-selection';

import PieChart from '.';
import data from './sample.json';

describe('PieChart', () => {
  const defaultArgs = {
    id: 'pie-chart',
    data,
    nameKey: 'name',
    valueKey: 'Y2022',
  };

  it('renders an SVG element', () => {
    render(<PieChart {...defaultArgs} />);

    const svg = document.getElementById('pie-chart');
    expect(svg).toBeTruthy();
    expect(svg?.tagName).toBe('svg');
  });

  it('renders one path per data slice', () => {
    render(<PieChart {...defaultArgs} />);

    const svg = document.getElementById('pie-chart');
    const paths = svg?.querySelectorAll('path');
    expect(paths?.length).toBe(data.length);
  });

  it('renders as a donut chart with innerRadius', () => {
    render(
      <PieChart {...defaultArgs} id='pie-donut' innerRadius={0.5} />
    );

    const svg = document.getElementById('pie-donut');
    const paths = svg?.querySelectorAll('path');
    expect(paths?.length).toBe(data.length);
  });

  it('renders with custom start and end angles', () => {
    render(
      <PieChart
        {...defaultArgs}
        id='pie-angles'
        startAngle={0}
        endAngle={Math.PI}
      />
    );

    const svg = document.getElementById('pie-angles');
    expect(svg).toBeTruthy();
  });

  it('renders with padding angle and corner radius', () => {
    render(
      <PieChart
        {...defaultArgs}
        id='pie-styled'
        paddingAngle={0.02}
        cornerRadius={4}
      />
    );

    const svg = document.getElementById('pie-styled');
    expect(svg).toBeTruthy();
  });

  it('renders with title and subtitle text elements', () => {
    render(
      <PieChart
        {...defaultArgs}
        id='pie-titled'
        title={{ text: 'Revenue', className: 'text-lg' }}
        subtitle={{ text: '2022', className: 'text-sm' }}
      />
    );

    const svg = document.getElementById('pie-titled');
    // Title and subtitle are rendered as text elements with their className
    const titleEl = svg?.querySelector('text.text-lg');
    const subtitleEl = svg?.querySelector('text.text-sm');
    expect(titleEl).toBeTruthy();
    expect(subtitleEl).toBeTruthy();
  });

  it('renders with classNameMap for slice colors', () => {
    render(
      <PieChart
        {...defaultArgs}
        id='pie-colors'
        classNameMap={{
          macbook: 'text-blue-500',
          services: 'text-green-500',
          ipad: 'text-red-500',
          iphone: 'text-purple-500',
          wearables: 'text-yellow-500',
        }}
      />
    );

    const svg = document.getElementById('pie-colors');
    const paths = svg?.querySelectorAll('path');
    expect(paths?.length).toBe(data.length);
  });

  it('renders with custom className on SVG', () => {
    render(
      <PieChart {...defaultArgs} id='pie-class' className='bg-white rounded' />
    );

    const svg = document.getElementById('pie-class');
    expect(svg).toBeTruthy();
  });

  it('renders with sort disabled', () => {
    render(<PieChart {...defaultArgs} id='pie-unsorted' sort={false} />);

    const svg = document.getElementById('pie-unsorted');
    const paths = svg?.querySelectorAll('path');
    expect(paths?.length).toBe(data.length);
  });

  it('handles empty data', () => {
    render(<PieChart {...defaultArgs} id='pie-empty' data={[]} />);

    const svg = document.getElementById('pie-empty');
    expect(svg).toBeTruthy();
  });
});

describe('PieChart tooltip lifecycle (spec: specs/issue-8.md)', () => {
  it('C7: removes its tooltip on unmount', () => {
    const { unmount } = render(
      <PieChart id='c7-pie' data={data} nameKey='name' valueKey='Y2022' tooltip={{}} style={{ width: '400px', height: '200px' }} />
    );

    unmount();

    expect(document.querySelectorAll('[id="tooltip-c7-pie"]')).toHaveLength(0);
  });
});

describe('PieChart redraw lifecycle (#12)', () => {
  const defaultArgs = {
    id: 'pie-chart',
    data,
    nameKey: 'name',
    valueKey: 'Y2022',
  };

  afterEach(() => {
    vi.useRealTimers();
  });

  const slices = (id: string) =>
    Array.from(document.querySelectorAll<SVGPathElement>(`#${id} path`));

  const animated = { duration: 1000 };

  it('draws the new data when rerendered with new data', () => {
    const { rerender } = render(<PieChart {...defaultArgs} id='pie-new' />);
    const next = data.slice(0, 3).map((d) => ({ ...d, Y2022: d.Y2022 * 2 }));
    rerender(<PieChart {...defaultArgs} id='pie-new' data={next} />);

    // jsdom has no layout (radius 0), so check the data bound to the slices.
    const bound = slices('pie-new').map(
      (p) => select<SVGPathElement, { data: unknown }>(p).datum().data
    );
    expect(bound).toHaveLength(3);
    expect(bound).toEqual(expect.arrayContaining(next));
  });

  it('leaves no pending timers after unmount', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { unmount } = render(
      <PieChart {...defaultArgs} id='pie-timers' drawing={animated} />
    );
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not redraw when rerendered with the same props', () => {
    const { rerender } = render(<PieChart {...defaultArgs} id='pie-same' />);
    const before = document.querySelector('#pie-same > g');
    rerender(<PieChart {...defaultArgs} id='pie-same' />);
    expect(document.querySelector('#pie-same > g')).toBe(before);
  });

  it('interrupts running transitions on unmount', () => {
    const { unmount } = render(
      <PieChart {...defaultArgs} id='pie-interrupt' drawing={animated} />
    );
    const paths = slices('pie-interrupt');
    expect(paths.some((p) => Reflect.has(p, '__transition'))).toBe(true);
    unmount();
    expect(paths.some((p) => Reflect.has(p, '__transition'))).toBe(false);
  });

  // #48: the hook used to adopt the chart's own <svg id="tooltip"> as its
  // tooltip element and replace its contents on hover.
  it('keeps its slices on hover when the chart id is "tooltip"', () => {
    const { unmount } = render(<PieChart {...defaultArgs} id='tooltip' tooltip={{}} />);
    const svg = document.getElementById('tooltip');
    expect(svg?.tagName).toBe('svg');
    const first = svg?.querySelector('path');
    expect(first).toBeTruthy();

    fireEvent.mouseEnter(first!);

    expect(svg?.querySelectorAll('path')).toHaveLength(data.length);
    expect(svg?.getAttribute('class') ?? '').not.toContain('opacity-100');
    const tip = document.getElementById('tooltip-tooltip');
    expect(tip).toBeInstanceOf(HTMLDivElement);
    expect(tip?.innerHTML).not.toBe('');
    expect(svg?.contains(tip ?? null)).toBe(false);
    unmount();
    expect(document.getElementById('tooltip-tooltip')).toBeNull();
  });

  // #18: a percentage style used to be parsed as px, giving NaN sizes.
  it('draws without NaN when width and height are percentages', () => {
    const { rerender } = render(
      <PieChart
        {...defaultArgs}
        id='pie-percent'
        labels={{ radius: 1.1 }}
        style={{ width: '100%', height: '100%' }}
      />
    );
    const svg = document.getElementById('pie-percent');
    const attrs = () =>
      Array.from(svg?.querySelectorAll('*') ?? []).flatMap((el) =>
        ['transform', 'd', 'x', 'y'].map((a) => el.getAttribute(a) ?? '')
      );
    expect(svg?.querySelectorAll('path')).toHaveLength(data.length);
    expect(attrs().filter((v) => v.includes('NaN'))).toEqual([]);

    // A style change redraws at the new size.
    const before = svg?.querySelector('g[transform]')?.getAttribute('transform');
    rerender(
      <PieChart
        {...defaultArgs}
        id='pie-percent'
        labels={{ radius: 1.1 }}
        style={{ width: '400px', height: '300px' }}
      />
    );
    expect(attrs().filter((v) => v.includes('NaN'))).toEqual([]);
    expect(svg?.querySelector('g[transform]')?.getAttribute('transform')).not.toBe(before);
  });

  it('draws at the measured layout box, centred, for a percentage size', () => {
    const box = vi
      .spyOn(SVGElement.prototype, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(0, 0, 400, 200));
    render(<PieChart {...defaultArgs} id='pie-box' style={{ width: '100%', height: '100%' }} />);
    box.mockRestore();
    const svg = document.getElementById('pie-box');
    const paths = Array.from(svg?.querySelectorAll('path') ?? []);
    expect(paths).toHaveLength(data.length);
    expect(paths.every((p) => (p.getAttribute('d') ?? '').length > 0)).toBe(true);
    expect(svg?.innerHTML).not.toContain('NaN');
    expect(svg?.querySelector('g[transform]')?.getAttribute('transform')).toBe('translate(200,100)');
  });

  // Regression guard: an inline style={{...}} must not redraw on every parent render.
  it('does not redraw for an equal but new style object', () => {
    const { rerender } = render(<PieChart {...defaultArgs} id='pie-same-style' style={{ width: '400px' }} />);
    const g = document.querySelector('#pie-same-style g');
    rerender(<PieChart {...defaultArgs} id='pie-same-style' style={{ width: '400px' }} />);
    expect(document.querySelector('#pie-same-style g')).toBe(g);
  });
});

describe('PieChart default tooltip HTML escaping', () => {
  beforeEach(() => {
    document.querySelectorAll('[id^="tooltip"]').forEach((el) => el.remove());
  });

  it('escapes markup in the slice name and value', () => {
    render(
      <PieChart
        id='pie-esc'
        data={[
          { name: '<b>x</b>', Y2022: 10 },
          { name: 'ok', Y2022: 5 },
        ]}
        nameKey='name'
        valueKey='Y2022'
        sort={false}
        tooltip={{}}
        style={{ width: '400px', height: '200px' }}
      />
    );
    const slice = document.querySelector('#pie-esc path');
    if (!slice) throw new Error('no slice');
    fireEvent.mouseEnter(slice);

    const el = document.getElementById('tooltip-pie-esc');
    expect(el).toBeTruthy();
    expect(el?.querySelector('b')).toBeNull();
    expect(el?.textContent).toBe('<b>x</b> = 10');
    expect(el?.innerHTML).toBe('&lt;b&gt;x&lt;/b&gt; = 10');
  });
});
