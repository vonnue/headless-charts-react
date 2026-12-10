import preview from '../../../.storybook/preview';
import BarChart from '@/components/linear/BarChart';
import LineChart from '@/components/linear/LineChart';
import ChartFrame, { Axis, ReferenceLine } from '.';

const monthly = [
  { month: 'Jan', revenue: 120, margin: 0.18 },
  { month: 'Feb', revenue: 150, margin: 0.22 },
  { month: 'Mar', revenue: 90, margin: 0.15 },
  { month: 'Apr', revenue: 180, margin: 0.27 },
  { month: 'May', revenue: 160, margin: 0.24 },
  { month: 'Jun', revenue: 210, margin: 0.3 },
];
const daily = [
  { day: '2025-01-01', signups: 30, average: 28 },
  { day: '2025-01-02', signups: 42, average: 31 },
  { day: '2025-01-03', signups: 25, average: 32 },
  { day: '2025-01-04', signups: 51, average: 36 },
  { day: '2025-01-05', signups: 47, average: 39 },
  { day: '2025-01-06', signups: 38, average: 40 },
];
const base = { className: 'w-full h-80', margin: { right: 50 } };

/**
 * `ChartFrame` composes marks on shared scales: bars and a line on one x,
 * a second y scale on the right and one tooltip (on by default, closest
 * shared x). Cartesian charts only. Children paint in JSX order:
 * `BarChart.Marks`, `LineChart.Marks`, `Axis` and `ReferenceLine`.
 */
const meta = preview.meta({
  title: 'Composition/ChartFrame/Intro',
  component: ChartFrame,
  tags: ['autodocs'],
});

/** Revenue bars on the left axis, margin as a line on the right axis. */
export const BarsAndLine = meta.story({
  args: { ...base, id: 'frame-bars-line', data: monthly, x: { type: 'band', key: 'month' } },
  render: (args) => (
    <ChartFrame {...args}>
      <BarChart.Marks y={[{ key: 'revenue', className: 'text-blue-400' }]} />
      <LineChart.Marks y={[{ key: 'margin', className: 'text-amber-500', symbol: 'circle', size: 40 }]} yAxis='right' />
      <Axis side='bottom' />
      <Axis side='left' label='Revenue' />
      <Axis side='right' label='Margin' tickFormat='.0%' />
    </ChartFrame>
  ),
});

/** On a time x, bars take their width from the date step and the line sits on the bar centres. */
export const TimeScale = meta.story({
  args: {
    ...base,
    id: 'frame-time',
    data: daily,
    x: { type: 'time', key: 'day', time: { isISO: true } },
  },
  render: (args) => (
    <ChartFrame {...args}>
      <BarChart.Marks y={[{ key: 'signups', className: 'text-emerald-400' }]} />
      <LineChart.Marks y={[{ key: 'average', className: 'text-gray-700', curve: 'rounded' }]} />
      <Axis side='bottom' />
      <Axis side='left' />
    </ChartFrame>
  ),
});

/** A pinned value scale and a labelled reference line. */
export const ReferenceLines = meta.story({
  args: {
    ...base,
    id: 'frame-reference',
    data: monthly,
    x: { type: 'band', key: 'month' },
    y: { left: { type: 'linear', start: 0, end: 250 } },
  },
  render: (args) => (
    <ChartFrame {...args}>
      <BarChart.Marks y={[{ key: 'revenue', className: 'text-blue-400' }]} />
      <ReferenceLine y={150} label='target' className='text-red-500' />
      <Axis side='bottom' />
      <Axis side='left' />
    </ChartFrame>
  ),
});

/** No rows: the axes draw with no marks. */
export const Empty = meta.story({
  args: { ...base, id: 'frame-empty', data: [], x: { type: 'band', key: 'month' } },
  render: (args) => (
    <ChartFrame {...args}>
      <BarChart.Marks y={[{ key: 'revenue' }]} />
      <Axis side='bottom' />
      <Axis side='left' />
    </ChartFrame>
  ),
});
