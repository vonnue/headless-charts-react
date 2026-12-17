import { scaleLinear } from 'd3-scale';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { decisionTree, resolveChartRequest } from '@/catalog';
import { niceDomain } from '@/utils/domain';
import { resetDevWarnings } from '@/utils/devEnvironment';

import BeeswarmChart, { type BeeswarmDatum } from '.';
import { DEFAULT_GAP, DEFAULT_RADIUS } from './layout';

const STYLE = { width: '400px', height: '300px' } as const;
const CAT = { key: 'cat' } as const;
const VAL = { key: 'v' } as const;
const MARGIN = { top: 20, right: 20, bottom: 40, left: 50 } as const;
type Row = { cat: string; v: number; name?: string };

const rows = (...groups: [string, number[]][]): Row[] =>
  groups.flatMap(([cat, vs]) => vs.map((v) => ({ cat, v })));

const svgOf = () => screen.getByTestId('beeswarm-chart');
const dotsOf = (root: ParentNode = document.body) =>
  Array.from(root.querySelectorAll<SVGCircleElement>('[data-testid="beeswarm-dot"]'));
const tooltipOf = (id: string): HTMLElement | null =>
  document.getElementById(`tooltip-${id}`);
const num = (el: Element | null, attr: string): number =>
  Number(el?.getAttribute(attr) ?? NaN);

const plotOf = (
  margin: { top: number; right: number; bottom: number; left: number } = MARGIN,
  width = 400,
  height = 300
) => ({
  left: margin.left,
  right: width - margin.right,
  top: margin.top,
  bottom: height - margin.bottom,
});

const valueScale = (
  values: number[],
  pins?: { start?: number; end?: number },
  orientation: 'vertical' | 'horizontal' = 'vertical',
  margin = MARGIN
) => {
  const [lo, hi] = values.length
    ? [Math.min(...values), Math.max(...values)]
    : [0, 0];
  let start = pins?.start;
  let end = pins?.end;
  if (start !== undefined && end !== undefined && start > end) {
    start = undefined;
    end = undefined;
  }
  const domain = niceDomain(lo, hi, { start, end });
  const p = plotOf(margin);
  return scaleLinear()
    .domain(domain)
    .range(orientation === 'vertical' ? [p.bottom, p.top] : [p.left, p.right]);
};

const hover = (el: Element) =>
  fireEvent.mouseEnter(el, { clientX: 20, clientY: 20 });

const TEN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const BASE = rows(['A', TEN], ['B', TEN.map((v) => v + 20)]);
const defaultProps = {
  category: CAT,
  value: VAL,
  style: STYLE,
} as const;

const pairwiseMin = (dots: SVGCircleElement[]) => {
  let min = Infinity;
  for (let i = 0; i < dots.length; i++) {
    for (let j = i + 1; j < dots.length; j++) {
      const d = Math.hypot(
        num(dots[i], 'cx') - num(dots[j], 'cx'),
        num(dots[i], 'cy') - num(dots[j], 'cy')
      );
      min = Math.min(min, d);
    }
  }
  return min;
};

describe('BeeswarmChart', () => {
  let warn: MockInstance<typeof console.warn>;

  beforeEach(() => {
    resetDevWarnings();
    document.querySelectorAll('[id^="tooltip"]').forEach((el) => el.remove());
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    warn.mockRestore();
    document.querySelectorAll('[id^="tooltip"]').forEach((el) => el.remove());
  });

  it('renders data-testid="beeswarm-chart" with role="img"', () => {
    render(<BeeswarmChart id='b1' data={BASE} {...defaultProps} />);
    const svg = svgOf();
    expect(svg.tagName.toLowerCase()).toBe('svg');
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('Beeswarm chart');
  });

  it('renders one dot per finite observation per group, in first-appearance group order', () => {
    const data = rows(['C', [1, 2]], ['A', [3]], ['B', [4, 5, 6]]);
    render(<BeeswarmChart id='b2' data={data} {...defaultProps} />);
    const dots = dotsOf();
    expect(dots).toHaveLength(6);
    expect(dots.map((d) => d.getAttribute('data-category'))).toEqual([
      'C',
      'C',
      'A',
      'B',
      'B',
      'B',
    ]);
  });

  it('packed dots in the same group do not overlap (centre distance ≥ 2r − ε)', () => {
    const data = rows(['A', [5, 5, 5, 5, 5, 5, 5, 5]]);
    render(
      <BeeswarmChart
        id='b3'
        data={data}
        {...defaultProps}
        radius={DEFAULT_RADIUS}
        gap={DEFAULT_GAP}
      />
    );
    const dots = dotsOf();
    expect(dots).toHaveLength(8);
    const r = num(dots[0], 'r');
    expect(r).toBe(DEFAULT_RADIUS);
    expect(pairwiseMin(dots)).toBeGreaterThanOrEqual(2 * r - 1e-6);
  });

  it('vertical: value maps to cy; horizontal: value maps to cx', () => {
    const data = rows(['A', [0, 10]]);
    const { unmount } = render(
      <BeeswarmChart id='b4a' data={data} {...defaultProps} />
    );
    const vDots = dotsOf();
    const vScale = valueScale([0, 10]);
    const cys = vDots.map((d) => num(d, 'cy')).sort((a, b) => a - b);
    // Vertical: larger value is nearer the top (smaller cy).
    expect(cys[0]).toBeCloseTo(vScale(10), 5);
    expect(cys[1]).toBeCloseTo(vScale(0), 5);
    unmount();

    render(
      <BeeswarmChart
        id='b4b'
        data={data}
        {...defaultProps}
        orientation='horizontal'
      />
    );
    const hDots = dotsOf();
    const hScale = valueScale([0, 10], undefined, 'horizontal');
    const cxs = hDots.map((d) => num(d, 'cx')).sort((a, b) => a - b);
    expect(cxs[0]).toBeCloseTo(hScale(0), 5);
    expect(cxs[1]).toBeCloseTo(hScale(10), 5);
  });

  it('clip rect pads past the plot edge by at least radius along the value axis', () => {
    const data = rows(['A', [0, 10]]);
    const radius = 6;
    const { unmount } = render(
      <BeeswarmChart
        id='b-clip-v'
        data={data}
        {...defaultProps}
        radius={radius}
      />
    );
    const p = plotOf();
    const vClip = document.querySelector('#b-clip-v-plot-clip rect');
    expect(vClip).toBeTruthy();
    expect(num(vClip, 'y')).toBeLessThanOrEqual(p.top - radius);
    expect(num(vClip, 'y') + num(vClip, 'height')).toBeGreaterThanOrEqual(
      p.bottom + radius
    );
    // Category axis stays flush to the plot.
    expect(num(vClip, 'x')).toBe(p.left);
    expect(num(vClip, 'width')).toBe(p.right - p.left);
    unmount();

    render(
      <BeeswarmChart
        id='b-clip-h'
        data={data}
        {...defaultProps}
        radius={radius}
        orientation='horizontal'
      />
    );
    const hClip = document.querySelector('#b-clip-h-plot-clip rect');
    expect(hClip).toBeTruthy();
    expect(num(hClip, 'x')).toBeLessThanOrEqual(p.left - radius);
    expect(num(hClip, 'x') + num(hClip, 'width')).toBeGreaterThanOrEqual(
      p.right + radius
    );
    expect(num(hClip, 'y')).toBe(p.top);
    expect(num(hClip, 'height')).toBe(p.bottom - p.top);
  });

  it('pins value.start / value.end, and ignores inverted pins', () => {
    const data = rows(['A', [0, 10]]);
    const { unmount } = render(
      <BeeswarmChart
        id='b5a'
        data={data}
        {...defaultProps}
        value={{ key: 'v', start: 0, end: 20 }}
      />
    );
    const pinned = valueScale([0, 10], { start: 0, end: 20 });
    // The 10-value dot sits at the pinned scale, not the niced data extent.
    const ten = dotsOf()
      .map((d) => num(d, 'cy'))
      .reduce((best, y) =>
        Math.abs(y - pinned(10)) < Math.abs(best - pinned(10)) ? y : best
      );
    expect(ten).toBeCloseTo(pinned(10), 5);
    unmount();

    render(
      <BeeswarmChart
        id='b5b'
        data={data}
        {...defaultProps}
        value={{ key: 'v', start: 20, end: 0 }}
      />
    );
    const ignored = valueScale([0, 10]);
    const tenB = dotsOf()
      .map((d) => num(d, 'cy'))
      .reduce((best, y) =>
        Math.abs(y - ignored(10)) < Math.abs(best - ignored(10)) ? y : best
      );
    expect(tenB).toBeCloseTo(ignored(10), 5);
  });

  it('flat / identical values still get a non-zero-width value axis and pack without overlap', () => {
    const data = rows(['A', [7, 7, 7, 7]]);
    render(<BeeswarmChart id='b6' data={data} {...defaultProps} />);
    const dots = dotsOf();
    expect(dots).toHaveLength(4);
    const scale = valueScale([7, 7]);
    const [lo, hi] = scale.domain();
    expect(hi).toBeGreaterThan(lo);
    dots.forEach((d) => expect(num(d, 'cy')).toBeCloseTo(scale(7), 5));
    expect(pairwiseMin(dots)).toBeGreaterThanOrEqual(2 * DEFAULT_RADIUS - 1e-6);
  });

  it('empty data renders the svg shell and no dots', () => {
    render(<BeeswarmChart id='b7' data={[]} {...defaultProps} />);
    expect(svgOf()).toBeTruthy();
    expect(dotsOf()).toHaveLength(0);
    expect(document.getElementById('b7')?.innerHTML).not.toContain('NaN');
  });

  it('skips missing / non-finite values and sparse array holes; single group and single point work', () => {
    const data: (Row | undefined)[] = [];
    data[0] = { cat: 'A', v: 3 };
    data[2] = { cat: 'A', v: NaN };
    data[3] = { cat: 'A', v: 4 };
    data[4] = { cat: 'A', v: Infinity };
    data[5] = { cat: 'A', v: 5 };
    // hole at 1; no other groups
    render(
      <BeeswarmChart id='b8' data={data as Row[]} {...defaultProps} />
    );
    const dots = dotsOf();
    expect(dots).toHaveLength(3);
    expect(dots.map((d) => d.getAttribute('data-index'))).toEqual(['0', '3', '5']);
    expect(dots.every((d) => d.getAttribute('data-category') === 'A')).toBe(true);
  });

  it('category.order reorders groups, unlisted follow, absent listed are dropped', () => {
    const data = rows(['C', [1]], ['A', [2]], ['B', [3]]);
    render(
      <BeeswarmChart
        id='b9'
        data={data}
        {...defaultProps}
        category={{ key: 'cat', order: ['B', 'Z', 'A'] }}
      />
    );
    expect(dotsOf().map((d) => d.getAttribute('data-category'))).toEqual([
      'B',
      'A',
      'C',
    ]);
  });

  it('tooltip shows group, formatted value, and optional label; tooltip.html receives a BeeswarmDatum', () => {
    const data: Row[] = [
      { cat: 'Eng', v: 12.25, name: 'Ada' },
      { cat: 'Eng', v: 8 },
    ];
    const { unmount } = render(
      <BeeswarmChart
        id='b10a'
        data={data}
        {...defaultProps}
        value={{ key: 'v', format: (v) => v.toFixed(1) }}
        label={{ key: 'name' }}
        tooltip={{}}
      />
    );
    hover(dotsOf()[0]);
    const tip = tooltipOf('b10a');
    expect(tip?.innerHTML).toContain('Eng');
    expect(tip?.innerHTML).toContain('12.3');
    expect(tip?.innerHTML).toContain('Ada');
    unmount();
    document.querySelectorAll('[id^="tooltip"]').forEach((el) => el.remove());

    let received: BeeswarmDatum | undefined;
    render(
      <BeeswarmChart
        id='b10b'
        data={data}
        {...defaultProps}
        label={{ key: 'name' }}
        tooltip={{
          html: (d: BeeswarmDatum) => {
            received = d;
            return `custom:${d.category}:${d.value}:${d.label ?? ''}`;
          },
        }}
      />
    );
    hover(dotsOf()[0]);
    expect(tooltipOf('b10b')?.innerHTML).toBe('custom:Eng:12.25:Ada');
    expect(received?.row).toEqual(data[0]);
    expect(received?.index).toBe(0);
  });

  it('title, description and aria-label are wired to the svg', () => {
    render(
      <BeeswarmChart
        id='b11'
        data={BASE}
        {...defaultProps}
        title='Salaries'
        description='One dot per person'
      />
    );
    const svg = svgOf();
    expect(svg.getAttribute('aria-labelledby')).toBe('b11-title');
    expect(svg.getAttribute('aria-describedby')).toBe('b11-desc');
    expect(svg.getAttribute('aria-label')).toBeNull();
    expect(svg.querySelector('title')?.textContent).toBe('Salaries');
    expect(svg.querySelector('desc')?.textContent).toBe('One dot per person');
  });

  it("resolveChartRequest('beeswarm'), 'dot strip' and 'swarm plot' return BeeswarmChart", () => {
    expect(resolveChartRequest('BeeswarmChart')?.chart?.name).toBe(
      'BeeswarmChart'
    );
    expect(resolveChartRequest('beeswarm')?.chart?.name).toBe('BeeswarmChart');
    expect(resolveChartRequest('dot strip')?.chart?.name).toBe('BeeswarmChart');
    expect(resolveChartRequest('swarm plot')?.chart?.name).toBe('BeeswarmChart');
  });

  it('is listed on the distribution decision-tree branch', () => {
    const branch = decisionTree.find((b) => b.intent === 'distribution');
    expect(branch?.options.some((o) => o.name === 'BeeswarmChart')).toBe(true);
  });
});
