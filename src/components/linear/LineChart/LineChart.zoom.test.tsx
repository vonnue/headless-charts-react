/**
 * LineChart zoom behaviour:
 * - #128: two zoomable charts on one document must not remove each other's
 *   series, symbols, or reference lines when one is drawn or zoomed.
 * - #134: repeated zoom redraws reuse per-series groups and do not leave
 *   stale .y-line-labels behind. With drawing.duration, a reused path must
 *   also drop the draw-animation stroke-dasharray so zoom cannot clip the line.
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

type WithLength = { getTotalLength?: () => number };
const svgProto = SVGElement.prototype as unknown as WithLength;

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

describe('LineChart zoom series join (#134)', () => {
  beforeEach(() => {
    document.querySelectorAll('[id^="tooltip"]').forEach((el) => el.remove());
  });

  it('repeated zoom redraws keep one series group and do not accumulate labels', () => {
    render(
      <LineChart
        id='line-zoom-join'
        data={data}
        x={{ key: 'year' }}
        y={[{ key: 'revenue', symbol: 'circle', label: { show: true } }]}
        zooming={ZOOM}
        style={STYLE}
      />
    );

    const counts = () => {
      const svg = document.getElementById('line-zoom-join');
      return {
        groups: svg?.querySelectorAll('.group').length ?? 0,
        labels: svg?.querySelectorAll('.y-line-labels').length ?? 0,
        series: svg?.querySelectorAll('.left-series').length ?? 0,
        symbols: svg?.querySelectorAll('.left-circles').length ?? 0,
      };
    };

    const before = counts();
    expect(before).toStrictEqual({ groups: 1, labels: 1, series: 1, symbols: 4 });

    wheelZoom('line-zoom-join');
    wheelZoom('line-zoom-join');
    wheelZoom('line-zoom-join');

    expect(counts()).toStrictEqual(before);
  });

  it('clears stroke-dasharray on reused series paths after zoom', () => {
    const original = svgProto.getTotalLength;
    svgProto.getTotalLength = () => 100;
    try {
      render(
        <LineChart
          id='line-zoom-dash'
          data={data}
          x={{ key: 'year' }}
          y={[
            { key: 'revenue' },
            { key: 'profit', axis: { location: 'right' as const } },
          ]}
          drawing={{ duration: 300 }}
          zooming={ZOOM}
          style={STYLE}
        />
      );

      const left = document.querySelector('#line-zoom-dash .left-series');
      const right = document.querySelector('#line-zoom-dash .right-series');
      expect(left?.getAttribute('stroke-dasharray')).toBeTruthy();
      expect(right?.getAttribute('stroke-dasharray')).toBeTruthy();

      wheelZoom('line-zoom-dash');

      expect(document.querySelector('#line-zoom-dash .left-series')).toBe(left);
      expect(document.querySelector('#line-zoom-dash .right-series')).toBe(right);
      expect(left?.getAttribute('stroke-dasharray')).toBeNull();
      expect(left?.getAttribute('stroke-dashoffset')).toBeNull();
      expect(right?.getAttribute('stroke-dasharray')).toBeNull();
      expect(right?.getAttribute('stroke-dashoffset')).toBeNull();
    } finally {
      if (original) svgProto.getTotalLength = original;
      else delete svgProto.getTotalLength;
    }
  });
});
