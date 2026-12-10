import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';

import BarChart from '.';
import { bin1D } from '@/utils';

vi.mock('@/utils', async (original) => {
  const actual = await original<typeof import('@/utils')>();
  return { ...actual, bin1D: vi.fn(actual.bin1D) };
});

describe('BarChart.Marks prepares its layer once per paint (#101)', () => {
  it('bins the rows once', () => {
    const data = [{ score: 1 }, { score: 5 }, { score: 9 }];
    render(
      <BarChart
        id='prep-bin'
        style={{ width: '400px', height: '300px' }}
        data={data}
        x={{ key: 'score', bin: { count: 2 } }}
        y={[{ key: 'count' }]}
      />,
    );
    expect(document.querySelectorAll('#prep-bin rect.fill-current').length).toBeGreaterThan(0);
    expect(vi.mocked(bin1D)).toHaveBeenCalledTimes(1);
  });
});
