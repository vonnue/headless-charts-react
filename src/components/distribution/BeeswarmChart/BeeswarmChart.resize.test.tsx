import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';

import Chart from '.';
import { installResizeMocks } from '@/test-utils/resizeObserver';

// #53: beeswarm redraws when its svg's layout box changes, not only when
// style.width/height do.
describe('beeswarm resize (useChartSize)', () => {
  const args = {
    data: [
      ...[1, 2, 3, 4, 5, 6, 7, 8].map((v) => ({ cat: 'A', v })),
      ...[9, 10, 11, 12, 13, 14].map((v) => ({ cat: 'B', v })),
    ],
    category: { key: 'cat' },
    value: { key: 'v' },
  };
  let mocks: ReturnType<typeof installResizeMocks>;

  beforeEach(() => {
    mocks = installResizeMocks({ width: 400, height: 200 });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('redraws at the new size when the container resizes', () => {
    render(
      <Chart
        {...args}
        id='beeswarm-resize'
        style={{ width: '100%', height: '100%' }}
      />
    );
    const el = document.getElementById('beeswarm-resize');
    const before = el?.innerHTML;
    expect(before).toBeTruthy();
    expect(before).not.toContain('NaN');
    const beforeCy = el
      ?.querySelector('[data-testid="beeswarm-dot"]')
      ?.getAttribute('cy');

    mocks.resize(800, 400);

    const after = document.getElementById('beeswarm-resize')?.innerHTML;
    expect(after).not.toBe(before);
    expect(after).not.toContain('NaN');
    const afterCy = document
      .querySelector('#beeswarm-resize [data-testid="beeswarm-dot"]')
      ?.getAttribute('cy');
    expect(afterCy).not.toBe(beforeCy);
  });

  it('does not redraw for an unchanged or sub-pixel size', () => {
    render(
      <Chart
        {...args}
        id='beeswarm-same-size'
        style={{ width: '100%', height: '100%' }}
      />
    );
    const g = document.querySelector('#beeswarm-same-size g');
    mocks.resize(400, 200);
    mocks.resize(400.4, 200.5);
    expect(document.querySelector('#beeswarm-same-size g')).toBe(g);
  });
});
