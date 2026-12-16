/* eslint-disable react-refresh/only-export-components -- the frame's entry: components, its hook and types */
import { ChartFrameBase } from './ChartFrame';
import type { ChartFrameProps } from './types';

export { Axis } from './Axis';
export type { AxisProps } from './Axis';
export { ReferenceLine } from './ReferenceLine';
export type { ReferenceLineProps } from './ReferenceLine';
export { useChartFrame } from './context';
export { ChartFrameBase } from './ChartFrame';
export type { FrameInternals } from './ChartFrame';
export type * from './types';

/**
 * A drawless host for composing marks on shared scales: bars and a line on
 * one x, a second y scale on the right, one tooltip. Cartesian (x/y) charts
 * only — not pies, treemaps or other radial or hierarchical charts.
 *
 * It owns the `<svg>`, its size (it redraws on resize), margins and padding
 * (merged per side), the plot clip, the `x` scale and the named `y.left` /
 * `y.right` scales, the domain union across its children, one tooltip and
 * `drawing`. It draws nothing itself: children (`BarChart.Marks`,
 * `LineChart.Marks`, `Axis`, `ReferenceLine`) paint in JSX order.
 *
 * - Each scale is `{ type: 'band' | 'linear' | 'time', … }`. A value scale's
 *   domain is the union of its layers' extents, with 0 included when a bar
 *   layer is on it; finite `start` / `end` pins win.
 * - On a band x, lines plot at the band centre. On a time x, bars take their
 *   width from the median date step.
 * - The tooltip is on by default: the closest shared x, with every layer's
 *   rows. `tooltip.html` receives `{ x, rows }` ({@link ChartFrameTooltipDatum}).
 * - Marks take an optional `data`, falling back to the frame's `data`.
 *
 * @example
 * ```tsx
 * <ChartFrame id="rev" className="w-full h-64" data={rows}
 *   x={{ type: 'band', key: 'month' }}
 *   y={{ left: { type: 'linear', start: 0 }, right: { type: 'linear' } }}
 *   margin={{ right: 50 }}>
 *   <BarChart.Marks y={[{ key: 'revenue', className: 'text-blue-500' }]} />
 *   <LineChart.Marks y={[{ key: 'margin', className: 'text-amber-500' }]} yAxis="right" />
 *   <Axis side="bottom" /><Axis side="left" /><Axis side="right" tickFormat=".0%" />
 * </ChartFrame>
 * ```
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- matches ChartProps<TData = any>
const ChartFrame = <TData = any,>(props: ChartFrameProps<TData>) => <ChartFrameBase {...props} />;

export default ChartFrame;
