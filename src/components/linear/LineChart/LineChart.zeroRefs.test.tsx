import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';

import LineChart from '.';

describe('LineChart reference lines at zero', () => {
  it('renders x, left y and right y reference lines at 0', () => {
    const { container } = render(
      <LineChart
        id='line-zero-refs'
        style={{ width: '600px', height: '400px' }}
        data={[
          { t: -1, a: -2, b: -4 },
          { t: 1, a: 2, b: 4 },
        ]}
        x={{ key: 't' }}
        y={[
          { key: 'a' },
          { key: 'b', axis: { location: 'right' } },
        ]}
        referenceLines={[
          { x: 0 },
          { yLeft: 0, showText: true },
          { yRight: 0 },
          { x: 1 },
          {},
        ]}
      />
    );

    const refs = Array.from(container.querySelectorAll('.reference-line')).map((el) =>
      ['x1', 'x2', 'y1', 'y2'].map((attr) => Number(el.getAttribute(attr)))
    );
    // Plot spans x 40–580 and y 40–360; every axis here spans a symmetric domain.
    expect(refs).toEqual([
      [310, 310, 40, 360],
      [40, 580, 200, 200],
      [40, 580, 200, 200],
      [580, 580, 40, 360],
    ]);
    expect(container.querySelector('.reference-label')?.textContent).toBe('y = 0');
  });
});
