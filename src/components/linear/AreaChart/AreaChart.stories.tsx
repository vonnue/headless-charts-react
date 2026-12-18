import preview from '../../../../.storybook/preview';
import { ResizableBox } from '../../../../.storybook/ResizableContainer';

import AreaChart from '.';
import data from './data.json';

const meta = preview.meta({
  title: 'Linear/AreaChart/Intro',
  component: AreaChart,
});
/**
 * AreaChart is normally used when you want to show both a trend and a split of the total.
 * For example, you want to show the trend of a product and the split of the total product by category.
 *
 */
export const Default = meta.story({
  args: {
    id: 'area-chart',
    data,
    x: {
      key: 'year',
    },
    y: [
      {
        key: 'iphone',
      },
      {
        key: 'macbook',
      },

      {
        key: 'ipad',
      },
      {
        key: 'wearables',
      },
      {
        key: 'services',
      },
    ],
  },
});

export const Styled = meta.story({
  args: {
    id: 'area-chart-styled',
    data,
    x: {
      key: 'year',
    },
    y: [
      {
        key: 'iphone',
        className: 'text-purple-900',
      },
      {
        key: 'macbook',
        className: 'text-purple-700',
      },

      {
        key: 'ipad',
        className: 'text-purple-500',
      },
      {
        key: 'wearables',
        className: 'text-pink-700',
      },
      {
        key: 'services',
        className: 'text-purple-300',
      },
    ],
  },
});

/** AreaChart with axis labels */
export const AxisLabels = meta.story({
  args: {
    id: 'area-chart-axis-labels',
    data,
    x: {
      key: 'year',
      axis: {
        label: 'Year',
      },
    },
    y: [
      {
        key: 'iphone',
        className: 'text-purple-900',
        axis: {
          label: 'Sales ',
        },
      },
      {
        key: 'macbook',
        className: 'text-purple-700',
      },
      {
        key: 'ipad',
        className: 'text-purple-500',
      },
      {
        key: 'wearables',
        className: 'text-pink-700',
      },
      {
        key: 'services',
        className: 'text-purple-300',
      },
    ],
    margin: {
      top: 30,
      right: 20,
      bottom: 40,
      left: 40,
    },
  } as any,
});

export const Padding = Styled.extend({
  args: {
    id: 'area-chart-padding',
    padding: {
      top: 20,
      right: 20,
      bottom: 20,
      left: 20,
    },
  },
});

export const Zooming = Styled.extend({
  args: {
    id: 'area-chart-zooming',
    zooming: {
      enabled: true,
    },
  },
});

export const StackedArea100Percent = Styled.extend({
  args: {
    id: 'stacked-area-100',
    stacking: {
      type: '100%',
    },
  },
});

export const Streamgraph = Styled.extend({
  args: {
    id: 'stacked-area-streamgraph',
    stacking: {
      type: 'streamgraph',
    },
  },
});

const flowsData = [
  { year: 2012, inflow: 12.8, outflow: -8.6 },
  { year: 2013, inflow: 16.0, outflow: -10.1 },
  { year: 2014, inflow: 18.0, outflow: -14.3 },
  { year: 2015, inflow: 19.9, outflow: -12.7 },
  { year: 2016, inflow: 15.2, outflow: -17.4 },
  { year: 2017, inflow: 22.6, outflow: -13.9 },
];

export const DivergingArea = meta.story({
  args: {
    id: 'area-chart-diverging',
    data: flowsData,
    x: {
      key: 'year',
    },
    y: [
      {
        key: 'inflow',
        className: 'text-green-700',
      },
      {
        key: 'outflow',
        className: 'text-red-700',
      },
    ],
    stacking: {
      type: 'diverging',
    },
  },
});


const fanData = [
  { year: 2018, median: 20 },
  { year: 2019, median: 22 },
  { year: 2020, median: 21 },
  { year: 2021, median: 24 },
  { year: 2022, median: 27 },
  { year: 2023, median: 29, p05: 22, p95: 36, p25: 26, p75: 32 },
  { year: 2024, median: 31, p05: 20, p95: 42, p25: 26, p75: 36 },
  { year: 2025, median: 34, p05: 18, p95: 50, p25: 27, p75: 41 },
  { year: 2026, median: 36, p05: 16, p95: 58, p25: 27, p75: 45 },
];

/**
 * A fan chart: a central forecast / median line with nested uncertainty
 * bands. The 90% interval is listed first so it draws underneath the
 * inner 50% band. Historical years have no band edges and are skipped
 * by `.defined(...)`.
 */
export const FanChart = meta.story({
  args: {
    id: 'area-chart-fan',
    className: 'w-full h-80',
    data: fanData,
    x: {
      key: 'year',
    },
    y: [
      {
        key: 'median',
        className: 'text-blue-800',
      },
    ],
    bands: [
      { low: 'p05', high: 'p95', className: 'text-blue-200', label: '90%' },
      { low: 'p25', high: 'p75', className: 'text-blue-400', label: '50%' },
    ],
    tooltip: {},
  },
});

const profitData = [
  { month: 1, profit: -4 },
  { month: 2, profit: 3 },
  { month: 3, profit: 6 },
  { month: 4, profit: 2 },
  { month: 5, profit: -3 },
  { month: 6, profit: -7 },
  { month: 7, profit: -2 },
  { month: 8, profit: 5 },
  { month: 9, profit: 8 },
];

/**
 * Surplus/deficit: the area between `profit` and 0 is green where it is
 * above and red where it is below. The fill changes colour exactly where
 * the line crosses 0, including between two months.
 */
export const SurplusDeficit = meta.story({
  args: {
    id: 'area-chart-surplus-deficit',
    className: 'w-full h-80',
    data: profitData,
    x: {
      key: 'month',
    },
    y: [
      {
        key: 'profit',
        className: 'text-gray-900',
      },
    ],
    surplusDeficit: true,
    tooltip: {},
  },
});

const satisfactionData = [
  { month: 1, score: 62 },
  { month: 2, score: 71 },
  { month: 3, score: 78 },
  { month: 4, score: 74 },
  { month: 5, score: 66 },
  { month: 6, score: 69 },
  { month: 7, score: 81 },
  { month: 8, score: 84 },
];

/**
 * Surplus/deficit against a target of 75, drawn as a dashed baseline.
 * The colours are the colourblind-safe blue/orange pair instead of the
 * default green/red, which is hard to tell apart with red–green colour
 * vision deficiency.
 */
export const SurplusDeficitBaseline = meta.story({
  args: {
    id: 'area-chart-surplus-deficit-baseline',
    className: 'w-full h-80',
    data: satisfactionData,
    x: {
      key: 'month',
    },
    y: [
      {
        key: 'score',
        className: 'text-gray-900',
      },
    ],
    surplusDeficit: {
      baseline: 75,
      positiveClassName: 'text-blue-600',
      negativeClassName: 'text-orange-600',
    },
    tooltip: {},
  },
});

const planData = [
  { month: 1, actual: 18, plan: 20 },
  { month: 2, actual: 24, plan: 22 },
  { month: 3, actual: 27, plan: 25 },
  { month: 4, actual: 23, plan: 27 },
  { month: 5, actual: 26, plan: 29 },
  { month: 6, actual: 33, plan: 31 },
  { month: 7, actual: 36, plan: 34 },
];

/**
 * Surplus/deficit between two series: `actual` is filled against `plan`,
 * green where actual is ahead of plan and red where it is behind.
 */
export const SurplusDeficitBetweenSeries = meta.story({
  args: {
    id: 'area-chart-surplus-deficit-series',
    className: 'w-full h-80',
    data: planData,
    x: {
      key: 'month',
    },
    y: [
      {
        key: 'actual',
        className: 'text-blue-800',
      },
      {
        key: 'plan',
        className: 'text-gray-500',
      },
    ],
    surplusDeficit: {
      baseline: { key: 'plan' },
    },
    tooltip: {},
  },
});

/**
 * Charts follow the size of their container, not only `style.width`/`style.height`.
 * Drag the bottom-right corner of the box to resize it: the chart is sized with
 * `width: 100%; height: 100%` and redraws at the new size, once per animation frame.
 */
export const ResizableContainer = meta.story({
  args: {
    ...Styled.input.args,
    id: 'area-chart-resizable',
    style: { width: '100%', height: '100%' },
  },
  render: (args) => (
    <ResizableBox>
      <AreaChart {...args} />
    </ResizableBox>
  ),
});
