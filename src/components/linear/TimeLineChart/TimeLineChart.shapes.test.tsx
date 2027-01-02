import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { scaleBand, scaleLinear, scaleTime } from 'd3';

import Chart, { TimeLineChartProps } from '.';
import { installResizeMocks } from '@/test-utils/resizeObserver';

type Row = { s: string | number; e: string | number; k: string; lane: string; size: number };

const shapeMapping = { r: 'rect', c: 'circle', l: 'line' } as const;
const attrs = (el: Element | null, names: string[]) =>
  Object.fromEntries(
    names.map((name) => {
      const value = el?.getAttribute(name);
      return [name, value == null ? null : Number(Number(value).toFixed(6))];
    })
  );
const round = (values: Record<string, number>) =>
  Object.fromEntries(Object.entries(values).map(([k, v]) => [k, Number(v.toFixed(6))]));

describe('TimeLineChart event shapes (#167)', () => {
  beforeEach(() => {
    installResizeMocks({ width: 600, height: 400 });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const cases = [
    { name: 'time with lanes', isTime: true, lanes: true },
    { name: 'numeric with lanes', isTime: false, lanes: true },
    { name: 'time without lanes', isTime: true, lanes: false },
    { name: 'numeric without lanes', isTime: false, lanes: false },
  ];

  it.each(cases)('renders line, rect and circle events: $name', ({ isTime, lanes }) => {
    const at = (n: number) => (isTime ? `2025-01-0${n + 1}` : n);
    const data: Row[] = [
      { s: at(0), e: at(2), k: 'r', lane: 'A', size: 3 },
      { s: at(3), e: at(4), k: 'c', lane: 'A', size: 7 },
      { s: at(5), e: at(8), k: 'l', lane: 'B', size: 4 },
      { s: at(8), e: at(8), k: 'l', lane: 'A', size: 4 },
    ];
    const events: TimeLineChartProps<Row>['events'] = {
      isTime,
      startKey: 's',
      endKey: 'e',
      shapeKey: 'k',
      shapeMapping,
      sizeKey: 'size',
      classNameKey: 'k',
      classNameMapping: { r: 'mark-r', c: 'mark-c', l: 'mark-l' },
    };
    const { container } = render(
      <Chart id='timeline-shapes' data={data} events={events} y={lanes ? { key: 'lane' } : undefined} />
    );
    const eventsEls = Array.from(container.querySelectorAll('.event'));
    expect(eventsEls.map((el) => el.tagName)).toEqual(['rect', 'circle', 'line', 'line']);

    const x = isTime
      ? (v: number) =>
          scaleTime()
            .domain([new Date(at(0)), new Date(at(8))])
            .range([20, 580])(new Date(at(v)))
      : (v: number) => scaleLinear().domain([0, 8]).range([20, 580])(v);
    const y = scaleBand<string | number>()
      .domain(lanes ? ['A', 'B'] : [1])
      .range([20, 380])
      .padding(0.1);
    const laneTop = (lane: string) => y(lanes ? lane : 1)!;
    const band = y.bandwidth();

    const [rect, circle, lineB, lineA] = eventsEls;
    [
      [lineB, 5, 'B'],
      [lineA, 8, 'A'],
    ].forEach(([el, start, lane]) => {
      const line = el as Element;
      expect(line.tagName).toBe('line');
      expect(line.namespaceURI).toBe('http://www.w3.org/2000/svg');
      expect(attrs(line, ['x1', 'x2', 'y1', 'y2'])).toEqual(
        round({
          x1: x(start as number),
          x2: x(start as number),
          y1: laneTop(lane as string),
          y2: laneTop(lane as string) + band,
        })
      );
      expect(line.getAttribute('stroke')).toBe('currentColor');
      expect(line.getAttribute('class')).toBe('event fill-current mark-l');
    });
    expect(attrs(rect, ['x', 'y', 'width', 'height', 'stroke'])).toEqual({
      ...round({ x: x(0), y: laneTop('A') + band / 4, width: x(2) - x(0), height: band / 2 }),
      stroke: null,
    });
    expect(attrs(circle, ['cx', 'cy', 'r', 'stroke'])).toEqual({
      ...round({ cx: x(3), cy: laneTop('A') + band / 2, r: 7 }),
      stroke: null,
    });
    expect(rect.getAttribute('class')).toBe('event fill-current mark-r');
    expect(circle.getAttribute('class')).toBe('event fill-current mark-c');
  });

  it('renders line events without an end key and changes shape on update', () => {
    const data = [
      { s: 0, k: 'event' },
      { s: 5, k: 'event' },
      { s: 10, k: 'event' },
    ];
    const chart = (shape: 'line' | 'circle') => (
      <Chart
        id='timeline-line-update'
        data={data}
        events={{ startKey: 's', shapeKey: 'k', shapeMapping: { event: shape } }}
      />
    );
    const { container, rerender } = render(chart('line'));
    const lines = Array.from(container.querySelectorAll('line.event'));
    expect(lines.map((el) => attrs(el, ['x1', 'x2']))).toEqual([
      { x1: 20, x2: 20 },
      { x1: 300, x2: 300 },
      { x1: 580, x2: 580 },
    ]);
    expect(container.querySelectorAll('circle.event')).toHaveLength(0);

    rerender(chart('circle'));
    expect(container.querySelectorAll('line.event')).toHaveLength(0);
    expect(container.querySelectorAll('circle.event')).toHaveLength(3);

    rerender(chart('line'));
    expect(container.querySelectorAll('line.event')).toHaveLength(3);
    expect(container.querySelectorAll('circle.event')).toHaveLength(0);
  });

  it.each([
    { name: 'rect', endKey: 'e' },
    { name: 'circle', endKey: undefined },
  ])('centers the default $name on the implicit track without y (#177)', ({ name, endKey }) => {
    const { container } = render(
      <Chart
        id='timeline-default-shape'
        data={[
          // The implicit track is lane 1, regardless of the value at row[1].
          { s: 0, e: 5, 1: 'A' },
          { s: 5, e: 10, 1: 1 },
          { s: 10, e: 10 },
        ]}
        events={{ startKey: 's', endKey }}
      />
    );
    const marks = Array.from(container.querySelectorAll('.event'));
    expect(marks.map((el) => el.tagName)).toEqual([name, name, name]);
    const tracks = container.querySelectorAll('rect.track');
    expect(tracks).toHaveLength(1);
    const top = Number(tracks[0].getAttribute('y'));
    const height = Number(tracks[0].getAttribute('height'));
    if (name === 'circle') {
      expect(marks.map((el) => attrs(el, ['cx', 'r']))).toEqual([
        { cx: 20, r: 5 },
        { cx: 300, r: 5 },
        { cx: 580, r: 5 },
      ]);
      marks.forEach((el) => expect(attrs(el, ['cy'])).toEqual(round({ cy: top + height / 2 })));
    } else {
      expect(marks.map((el) => attrs(el, ['x', 'width']))).toEqual([
        { x: 20, width: 280 },
        { x: 300, width: 280 },
        { x: 580, width: 0 },
      ]);
      marks.forEach((el) =>
        expect(attrs(el, ['y', 'height'])).toEqual(round({ y: top + height / 4, height: height / 2 }))
      );
    }
    marks.forEach((el) => expect(el.hasAttribute('stroke')).toBe(false));
  });
});
