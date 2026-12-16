import preview from '../../../.storybook/preview';
import BarChart from '@/components/linear/BarChart';
import LineChart from '@/components/linear/LineChart';
import ChartFrame, { Axis } from '.';

const monthly = [
  { month: 'Jan', revenue: 120, margin: 0.18 },
  { month: 'Feb', revenue: 150, margin: 0.22 },
  { month: 'Mar', revenue: 90, margin: 0.15 },
  { month: 'Apr', revenue: 180, margin: 0.27 },
];
const base = { className: 'w-full h-80', data: monthly, x: { type: 'band', key: 'month' } as const, margin: { right: 50 } };

/**
 * `drawing` animates every layer of the frame: bars grow from the baseline
 * and lines draw from left to right.
 */
const meta = preview.meta({
  title: 'Composition/ChartFrame/Drawing',
  component: ChartFrame,
  tags: ['autodocs'],
});

/** Remount the story to replay the animation. */
export const Animated = meta.story({
  args: { ...base, id: 'frame-drawing', drawing: { duration: 1000, delay: 100 } },
  render: (args) => (
    <ChartFrame {...args}>
      <BarChart.Marks y={[{ key: 'revenue', className: 'text-blue-400' }]} />
      <LineChart.Marks y={[{ key: 'margin', className: 'text-amber-500' }]} yAxis='right' />
      <Axis side='bottom' />
      <Axis side='left' />
      <Axis side='right' tickFormat='.0%' />
    </ChartFrame>
  ),
});
