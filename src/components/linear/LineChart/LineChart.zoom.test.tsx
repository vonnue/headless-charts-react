/**
 * LineChart zoom isolation (#128): two zoomable charts on one document must
 * not remove each other's series, symbols, or reference lines when one is
 * drawn or zoomed.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';

import LineChart from '.';

const data = [
  { year: 2020, revenue: 100, profit: 40 },
  { year: 2021, revenue: 150, profit: 60 },
  { year: 2022, revenue: 200, profit: 80 },
  { year: 2023, revenue: 250, profit: 100 },
];

const STYLE = { width: '600px', height: '400px' };
const ZOOM = { enabled: true };

const marks = (id: string) => {
  const svg = document.getElementById(id);
  return {
    left: svg?.querySelectorAll('.left-series').length ?? 0,
    right: svg?.querySelectorAll('.right-series').length ?? 0,
    symbols: svg?.querySelectorAll('.left-circles, .right-circles').length ?? 0,
    refs: svg?.querySelectorAll('.reference-line').length ?? 0,
  };
};

const seriesPaths = (id: string) =>
  Array.from(document.querySelectorAll(`#${id} .left-series, #${id} .right-series`)).map(
    (el) => el.getAttribute('d')
  );

const wheelZoom = (id: string) => {
  document.getElementById(id)!.dispatchEvent(
    new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      deltaY: -200,
      clientX: 300,
      clientY: 200,
    })
  );
};

const shared = {
  data,
  x: { key: 'year' },
  y: [
    { key: 'revenue', symbol: 'circle' as const },
    { key: 'profit', symbol: 'diamond' as const, axis: { location: 'right' as const } },
  ],
  referenceLines: [{ yLeft: 150 }, { x: 2021 }],
  zooming: ZOOM,
  style: STYLE,
};

describe('LineChart zoom isolation (#128)', () => {
  beforeEach(() => {
    document.querySelectorAll('[id^="tooltip"]').forEach((el) => el.remove());
  });

  it('drawing or zooming one chart does not remove the other chart\'s marks', () => {
    render(
      <>
        <LineChart {...shared} id='line-zoom-a' />
        <LineChart {...shared} id='line-zoom-b' />
      </>
    );

    const beforeA = marks('line-zoom-a');
    const beforeB = marks('line-zoom-b');
    const pathsA = seriesPaths('line-zoom-a');

    expect(beforeA).toStrictEqual({ left: 1, right: 1, symbols: 8, refs: 2 });
    expect(beforeB).toStrictEqual(beforeA);

    wheelZoom('line-zoom-b');

    expect(marks('line-zoom-a')).toStrictEqual(beforeA);
    expect(seriesPaths('line-zoom-a')).toStrictEqual(pathsA);

    const afterB = marks('line-zoom-b');
    expect(afterB).toStrictEqual(beforeB);
    expect(seriesPaths('line-zoom-b')).not.toStrictEqual(pathsA);
  });
});
