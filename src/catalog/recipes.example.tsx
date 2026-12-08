/**
 * Type-checked fixture for catalog recipe examples. The JSX must stay identical
 * to `BARS_AND_LINE_EXAMPLE` in `./recipes.ts` (enforced by the catalog tests).
 */
import ChartFrame, { Axis } from '@/components/ChartFrame';
import BarChart from '@/components/linear/BarChart';
import LineChart from '@/components/linear/LineChart';

const data = [
  { month: 'Jan', revenue: 120, margin: 0.18 },
  { month: 'Feb', revenue: 150, margin: 0.22 },
];

/** Bars + line recipe (#102). */
export const BarsAndLine = () => (
  <ChartFrame
    id="revenue-vs-margin"
    className="w-full h-64"
    data={data}
    x={{ type: 'band', key: 'month' }}
    y={{ left: { type: 'linear', start: 0 }, right: { type: 'linear' } }}
    margin={{ right: 50 }}
  >
    <BarChart.Marks y={[{ key: 'revenue', className: 'text-blue-500' }]} />
    <LineChart.Marks y={[{ key: 'margin', className: 'text-amber-500' }]} yAxis="right" />
    <Axis side="bottom" />
    <Axis side="left" />
    <Axis side="right" tickFormat=".0%" />
  </ChartFrame>
);
