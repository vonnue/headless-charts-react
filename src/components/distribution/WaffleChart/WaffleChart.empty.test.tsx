import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

import WaffleChart from '.';
import { installResizeMocks } from '@/test-utils/resizeObserver';

describe('WaffleChart empty data (#168)', () => {
  beforeEach(() => {
    installResizeMocks({ width: 400, height: 200 });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const data = [
    { x: 1, y: 1, v: 2 },
    { x: 2, y: 1, v: 3 },
  ];
  const chart = (rows: typeof data, binned = false, duration?: number) => (
    <WaffleChart
      id='waffle-empty'
      data={rows}
      x={{ key: 'x', ...(binned ? { bin: { count: 2 } } : {}), axis: { location: 'bottom', label: 'X' } }}
      y={{ key: 'y', ...(binned ? { bin: { count: 2 } } : {}), axis: { location: 'left', label: 'Y' } }}
      color={{ key: 'v' }}
      tooltip={{}}
      drawing={duration ? { duration } : undefined}
    />
  );

  it.each([false, true])('clears cells, axes and labels and redraws (binned: %s)', (binned) => {
    const { container, rerender } = render(chart(data, binned));
    const svg = container.querySelector('svg')!;

    expect(svg.querySelectorAll('rect')).toHaveLength(2);
    expect(svg.querySelectorAll('[data-testid="x-axis"], [data-testid="y-axis"]')).toHaveLength(2);
    expect(svg.textContent).toContain('X');
    expect(svg.textContent).toContain('Y');

    rerender(chart([], binned));

    expect(svg.querySelectorAll('rect')).toHaveLength(0);
    expect(svg.children).toHaveLength(0);
    expect(svg.textContent).toBe('');

    rerender(chart(data, binned));

    expect(svg.querySelectorAll('rect')).toHaveLength(2);
    expect(svg.querySelectorAll('[data-testid="x-axis"], [data-testid="y-axis"]')).toHaveLength(2);
    expect(svg.textContent).toContain('X');
  });

  it('interrupts active transitions when data becomes empty', () => {
    const { container, rerender } = render(chart(data, false, 1000));
    const svg = container.querySelector('svg')!;
    const cells = [...svg.querySelectorAll('rect')] as (SVGRectElement & { __transition?: unknown })[];
    expect(cells).toHaveLength(2);
    expect(cells.every((cell) => cell.__transition)).toBe(true);

    rerender(chart([], false, 1000));

    expect(svg.children).toHaveLength(0);
    expect(cells.every((cell) => !cell.__transition)).toBe(true);

    rerender(chart(data));

    expect(svg.querySelectorAll('rect')).toHaveLength(2);
  });
});
