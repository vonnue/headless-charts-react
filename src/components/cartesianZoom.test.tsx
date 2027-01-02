import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { zoomIdentity, zoomTransform } from 'd3-zoom';

import ChartFrame from './ChartFrame';
import LineChart from './linear/LineChart';
import AreaChart from './linear/AreaChart';

const style = { width: '600px', height: '400px' };
const data = [{ time: 0, value: 2 }, { time: 10, value: 5 }, { time: 20, value: 9 }];
// Change an interior y value while keeping both axis domains constant.
const updated = data.map((row, i) => i === 1 ? { ...row, value: 7 } : row);
const x = { key: 'time' };
const frameX = { ...x, type: 'linear' } as const;
const y = [{ key: 'value' }];
const enabled = { enabled: true } as const;
type Zooming = Parameters<typeof LineChart>[0]['zooming'];

const line = (id: string, rows: typeof data, zooming: Zooming) =>
  <LineChart id={id} style={style} data={rows} x={x} y={y} zooming={zooming} />;
const area = (id: string, rows: typeof data, zooming?: Parameters<typeof AreaChart>[0]['zooming']) =>
  <AreaChart id={id} style={style} data={rows} x={x} y={y} zooming={zooming} />;
const frame = (id: string, rows: typeof data, zooming: Zooming) => (
  <ChartFrame id={id} style={style} data={rows} x={frameX} zooming={zooming} tooltip={false}>
    <LineChart.Marks y={y} />
  </ChartFrame>
);
const svg = (id: string) => document.querySelector<SVGSVGElement>(`svg#${id}`)!;
const geometry = (node: SVGSVGElement, selector: string) => node.querySelector(selector)?.getAttribute('d');
const position = { clientX: 300, clientY: 200 };
const wheel = (node: SVGSVGElement, deltaY: number) => {
  const event = new WheelEvent('wheel', { ...position, bubbles: true, cancelable: true, deltaY });
  fireEvent(node, event);
  return event.defaultPrevented;
};
// D3 groups wheel events until 150 ms after the last one.
const finishWheel = () => vi.advanceTimersByTime(200);

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
afterEach(() => {
  finishWheel();
  vi.useRealTimers();
});

describe.each([
  { name: 'ChartFrame', chart: frame },
  { name: 'LineChart', chart: line },
])('$name zoom configuration (#175)', ({ chart }) => {
  it.each([
    { name: 'omitted config', zooming: undefined },
    { name: 'explicitly disabled config with bounds', zooming: { enabled: false, min: 0.75, max: 2 } },
  ])('ignores wheel input with $name', ({ zooming }) => {
    render(chart('chart', data, zooming));
    const node = svg('chart');
    expect(wheel(node, -200)).toBe(false);
    expect(zoomTransform(node)).toEqual(zoomIdentity);
  });

  it.each([
    { name: 'an empty config', zooming: {}, min: 1, max: 4 },
    { name: 'explicit enable and both bounds', zooming: { ...enabled, min: 0.75, max: 2 }, min: 0.75, max: 2 },
    { name: 'only min', zooming: { min: 0.75 }, min: 0.75, max: 4 },
    { name: 'only max', zooming: { max: 2 }, min: 1, max: 2 },
    { name: 'NaN min and valid max', zooming: { min: NaN, max: 2 }, min: 1, max: 2 },
    { name: 'valid min and NaN max', zooming: { min: 0.75, max: NaN }, min: 0.75, max: 4 },
    { name: 'infinite bounds', zooming: { min: -Infinity, max: Infinity }, min: 1, max: 4 },
  ])('clamps wheel zoom to $min–$max with $name', ({ zooming, min, max }) => {
    render(chart('chart', data, zooming));
    const node = svg('chart');
    expect(wheel(node, -2000)).toBe(true);
    expect.soft(zoomTransform(node).k).toBeCloseTo(max);
    expect.soft(geometry(node, '.left-series')).toMatch(/^M[\d.-]+,[\d.-]+L/);
    finishWheel();
    expect(wheel(node, 2000)).toBe(true);
    expect(zoomTransform(node).k).toBeCloseTo(min);
    expect(geometry(node, '.left-series')).toMatch(/^M[\d.-]+,[\d.-]+L/);
  });
});

it('AreaChart still requires opt-in and defaults to 1–1.2', () => {
  const { rerender } = render(area('chart', data, { enabled: false, min: 0.75, max: 2 }));
  const node = svg('chart');
  expect(wheel(node, -2000)).toBe(false);
  expect(zoomTransform(node)).toEqual(zoomIdentity);
  rerender(area('chart', data, enabled));
  expect(wheel(node, -2000)).toBe(true);
  expect(zoomTransform(node).k).toBeCloseTo(1.2);
  finishWheel();
  expect(wheel(node, 2000)).toBe(true);
  expect(zoomTransform(node).k).toBeCloseTo(1);
});

describe.each([
  { name: 'LineChart', chart: line, selector: '.left-series' },
  { name: 'AreaChart', chart: area, selector: '.area path' },
])('$name full redraw resets zoom (#176)', ({ chart, selector }) => {
  const fixture = () => {
    const { rerender } = render(chart('chart', data, enabled));
    render(chart('fresh', updated, enabled));
    const node = svg('chart');
    const fresh = svg('fresh');
    const path = () => geometry(node, selector);
    const initial = path();
    const baseline = geometry(fresh, selector);
    expect(initial).toMatch(/^M[\d.-]+,[\d.-]+L/);
    expect(baseline).toMatch(/^M[\d.-]+,[\d.-]+L/);
    expect(baseline).not.toBe(initial);

    const redraw = () => {
      rerender(chart('chart', updated, enabled));
      expect(svg('chart')).toBe(node);
      expect(path()).toBe(baseline);
    };
    const expectIdentity = () => {
      expect.soft(zoomTransform(node)).toEqual(zoomIdentity);
      expect.soft(path()).toBe(baseline);
    };
    const expectNextWheelFromBaseline = () => {
      // Same pointer as the first wheel: D3 otherwise refreshes its wheel anchor.
      expect(wheel(fresh, -20)).toBe(true);
      expect(wheel(node, -20)).toBe(true);
      expect(zoomTransform(fresh).k).toBeGreaterThan(1);
      expect(geometry(fresh, selector)).not.toBe(baseline);
      expect.soft(zoomTransform(node)).toEqual(zoomTransform(fresh));
      expect.soft(path()).toBe(geometry(fresh, selector));
    };
    const zoomIn = () => {
      expect(wheel(node, -110)).toBe(true);
      expect(zoomTransform(node).k).toBeGreaterThan(1);
      expect(path()).not.toBe(initial);
    };
    return { node, path, zoomIn, redraw, expectIdentity, expectNextWheelFromBaseline };
  };

  it.each(['idle', 'active'])('resets stored and displayed zoom with an %s wheel gesture', (state) => {
    const { zoomIn, redraw, expectIdentity, expectNextWheelFromBaseline } = fixture();
    zoomIn();
    if (state === 'idle') finishWheel();
    redraw();
    expectIdentity();
    expectNextWheelFromBaseline();
  });

  it('does not jump on the first zoom-out after replacing data with an equal array', () => {
    const { rerender } = render(chart('chart', data, enabled));
    const node = svg('chart');
    const baseline = geometry(node, selector);
    expect(baseline).toMatch(/^M[\d.-]+,[\d.-]+L/);
    expect(wheel(node, -110)).toBe(true);
    expect(geometry(node, selector)).not.toBe(baseline);
    finishWheel();

    rerender(chart('chart', [...data], enabled));
    expect(geometry(node, selector)).toBe(baseline);
    expect(wheel(node, 20)).toBe(false); // Already at the minimum scale.
    expect(zoomTransform(node)).toEqual(zoomIdentity);
    expect(geometry(node, selector)).toBe(baseline);
  });

  it('disabling and re-enabling zoom does not retain a transform or a wheel gesture', () => {
    const { rerender } = render(chart('chart', data, enabled));
    const node = svg('chart');
    const baseline = geometry(node, selector);
    expect(wheel(node, -110)).toBe(true);
    expect(geometry(node, selector)).not.toBe(baseline);

    rerender(chart('chart', data, { enabled: false }));
    expect(wheel(node, -110)).toBe(false);
    expect(zoomTransform(node)).toEqual(zoomIdentity);
    expect(geometry(node, selector)).toBe(baseline);

    rerender(chart('chart', data, enabled));
    expect(wheel(node, 20)).toBe(false);
    expect(wheel(node, -20)).toBe(true);
    expect(zoomTransform(node).k).toBeGreaterThan(1);
  });

  it('a pending double-click zoom cannot repaint after a full redraw', () => {
    const { node, redraw, expectIdentity, expectNextWheelFromBaseline } = fixture();
    fireEvent.doubleClick(node, position);
    // D3's animated double-click zoom schedules a transition on the SVG itself.
    expect('__transition' in node).toBe(true);
    redraw();
    expect.soft('__transition' in node).toBe(false);
    expectIdentity();
    expectNextWheelFromBaseline();
  });

  it('a held mouse drag cannot change zoom after a full redraw', () => {
    const { node, path, zoomIn, redraw, expectIdentity, expectNextWheelFromBaseline } = fixture();
    zoomIn();
    finishWheel();
    const zoomed = path();
    const view = node.ownerDocument.defaultView!;
    const mouse = (target: Window | SVGSVGElement, type: string, clientX: number, buttons: number) => {
      const event = new MouseEvent(type, { ...position, clientX, buttons, bubbles: true, cancelable: true });
      // Vitest's jsdom Window proxy is rejected by the MouseEvent constructor,
      // but D3 needs event.view to bind the drag listeners on that Window.
      Object.defineProperty(event, 'view', { value: view });
      fireEvent(target, event);
    };
    mouse(node, 'mousedown', 300, 1);
    try {
      mouse(view, 'mousemove', 320, 1);
      expect(path()).not.toBe(zoomed);
      redraw();
      expectIdentity();
      expectNextWheelFromBaseline();
      // At k=1 the translate extent hides stale pans. Try moving again after
      // the fresh wheel gives the chart room to pan.
      const afterWheel = { transform: zoomTransform(node), path: path() };
      mouse(view, 'mousemove', 360, 1);
      expect(zoomTransform(node)).toEqual(afterWheel.transform);
      expect(path()).toBe(afterWheel.path);
    } finally {
      mouse(view, 'mouseup', 360, 0);
    }
  });
});
