import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

import Chart from '.';
import { installResizeMocks } from '@/test-utils/resizeObserver';

describe('TimeLineChart empty data (#168)', () => {
  beforeEach(() => {
    installResizeMocks({ width: 400, height: 200 });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    { shape: 'rect', selector: 'rect.event', events: { startKey: 'start', endKey: 'end', isTime: false } },
    { shape: 'circle', selector: 'circle.event', events: { startKey: 'start', isTime: false } },
  ])('clears $shape events and axes and redraws when data returns', ({ selector, events }) => {
    const data = [
      { lane: 'L1', start: 0, end: 10 },
      { lane: 'L2', start: 5, end: 15 },
    ];
    const chart = (rows: typeof data) => (
      <Chart id='timeline-empty' data={rows} y={{ key: 'lane' }} events={events} />
    );
    const { container, rerender } = render(chart(data));
    const svg = container.querySelector('svg')!;

    expect(svg.querySelectorAll(selector)).toHaveLength(2);
    expect(svg.querySelectorAll('text').length).toBeGreaterThan(0);
    const before = svg.innerHTML;

    rerender(chart([]));

    expect(svg.querySelectorAll(selector)).toHaveLength(0);
    expect(svg.children).toHaveLength(0);
    expect(svg.textContent).toBe('');

    rerender(chart(data));

    expect(svg.querySelectorAll(selector)).toHaveLength(2);
    expect(svg.innerHTML).toBe(before);
  });
});
