import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { zoomTransform } from 'd3-zoom';

import RangePlot from '.';
import CometPlot from '../CometPlot';

const range = (id: string, width: number, differentKeys = false) => (
  <RangePlot
    id={id}
    data={
      differentKeys
        ? [{ name: 'A', first: 10, last: 90 }, { name: 'B', first: 30, last: 70 }]
        : [{ name: 'A', a: 0, b: 100 }, { name: 'B', a: 20, b: 80 }]
    }
    shape='circle'
    y={{ key: 'name' }}
    x={differentKeys ? { minKey: 'first', maxKey: 'last' } : { minKey: 'a', maxKey: 'b' }}
    zooming={{ enabled: true }}
    style={{ width, height: 300 }}
  />
);

const comet = (
  <CometPlot
    id='comet-1'
    data={[{ name: 'A', a: 0, b: 100 }, { name: 'B', a: 20, b: 80 }]}
    y={{ key: 'name' }}
    x={{ fromKey: 'a', toKey: 'b' }}
    zooming={{ enabled: true }}
    style={{ width: 800, height: 300 }}
  />
);

const checkIsolation = (ids: [string, string], count = 2) => {
  const svgs = ids.map((id) => document.getElementById(id) as unknown as SVGSVGElement);
  const snapshot = (svg: SVGSVGElement) => ({
    html: svg.innerHTML,
    zoom: zoomTransform(svg).toString(),
    marks: Array.from(svg.querySelectorAll('.dot-plot-line, .start-dots, .end-dots')).map(
      (el) => ['x1', 'x2', 'transform'].map((a) => el.getAttribute(a)).join(' ')
    ),
  });

  svgs.forEach((svg, i) => {
    if (i >= count) return;
    const other = svgs[1 - i];
    const before = snapshot(svg);
    const otherBefore = snapshot(other);
    svg.dispatchEvent(
      new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -300, clientX: 150, clientY: 150 })
    );
    const after = snapshot(svg);
    expect(after.marks.length).toBeGreaterThan(0);
    expect(after.marks).not.toEqual(before.marks);
    expect(after.zoom).not.toBe(before.zoom);
    expect(after.html).not.toMatch(/NaN|undefined/);
    expect(snapshot(other)).toEqual(otherBefore);
  });
  const clips = svgs.map((svg) => {
    const found = svg.querySelectorAll('clipPath');
    expect(found).toHaveLength(1);
    const clipped = svg.querySelectorAll('[clip-path]');
    expect(clipped.length).toBeGreaterThan(0);
    clipped.forEach((el) => expect(el.getAttribute('clip-path')).toBe(`url(#${found[0].id})`));
    return found[0].id;
  });
  expect(clips[0]).not.toBe(clips[1]);
};

describe('RangePlot and CometPlot instance isolation', () => {
  it.each([false, true])('isolates two RangePlots (different keys: %s)', (differentKeys) => {
    render(
      <>
        {range('range-1', 300)}
        {range('range-2', 800, differentKeys)}
      </>
    );
    checkIsolation(['range-1', 'range-2']);
  });

  it('isolates a RangePlot and a CometPlot', () => {
    render(
      <>
        {range('range-1', 300, true)}
        {comet}
      </>
    );
    checkIsolation(['range-1', 'comet-1'], 1);
  });
});
