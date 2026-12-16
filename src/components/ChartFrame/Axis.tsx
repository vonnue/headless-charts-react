import { format as d3format } from 'd3-format';

import { drawAxis, type AxisScale } from '@/hooks/useAxis';
import { isFiniteNumber } from '@/utils/domain';
import { warnOnceInDev } from '@/utils/devEnvironment';
import { useChartFrame } from './context';
import type { DrawContext } from './types';

const PERCENT = d3format('.0%');

export interface AxisProps {
  /** `bottom`/`top` draw the frame's `x`; `left` draws `y.left`; `right` draws `y.right`. */
  side: 'bottom' | 'top' | 'left' | 'right';
  /** Title. Default: the scale's `axis.label`, then the layers' series names. */
  label?: string;
  /** Tick count. Default: the scale's `axis.ticks`, then 5. */
  ticks?: number;
  /** d3-format specifier or a function for tick labels */
  tickFormat?: string | ((value: any) => string); // eslint-disable-line @typescript-eslint/no-explicit-any -- d3 tick values
  /** Integer ticks: below 10, one tick per whole number */
  wholeNumbers?: boolean;
  className?: string;
  /** @internal Where a y-axis title sits; `bottom` when the x axis is on top (LineChart). */
  titleAt?: 'top' | 'bottom';
}

const CLASS = {
  bottom: 'axis axis--x',
  top: 'axis axis--x',
  left: 'axis axis--y axis--left-y',
  right: 'axis axis--y axis--right-y',
};

/**
 * An axis for one scale of the enclosing `<ChartFrame>`. Cartesian charts
 * only. Unlike the imperative `drawAxis` / `useAxis` helpers, `Axis` is a
 * frame child: it reads the frame's scale, follows zoom, and paints in JSX
 * order (written after the marks, it draws on top of them).
 *
 * @example
 * ```tsx
 * <ChartFrame id="rev" data={rows} x={{ type: 'band', key: 'month' }}>
 *   <BarChart.Marks y={[{ key: 'revenue' }]} />
 *   <Axis side="bottom" />
 *   <Axis side="left" tickFormat="~s" />
 * </ChartFrame>
 * ```
 */
export const Axis = (props: AxisProps) => {
  const { side } = props;
  const ref = useChartFrame(
    {
      name: 'Axis',
      draw: (ctx: DrawContext) => {
        const s = side === 'bottom' || side === 'top' ? ctx.scales.x : ctx.scales[side];
        if (!s) {
          warnOnceInDev(
            `ChartFrame#${ctx.id}:axis-${side}`,
            `[headless-charts] ChartFrame#${ctx.id}: <Axis side="${side}"> has no ${side} scale (no layer uses yAxis="${side}"); it draws nothing.`,
          );
          return;
        }
        const d = s.defaults?.(s) ?? {};
        const label = props.label ?? s.config.axis?.label ?? d.label;
        const tickMax = d.tickMax;
        const ticks =
          props.ticks ??
          s.config.axis?.ticks ??
          d.ticks ??
          (props.wholeNumbers && isFiniteNumber(tickMax) && tickMax < 10 ? tickMax : undefined);
        const vertical = side === 'left' || side === 'right';
        const { axisG, axis } = drawAxis({
          g: ctx.g,
          scale: s.scale as AxisScale,
          config: { axis: { location: side, ticks, label } },
          dimensions: { width: ctx.width, height: ctx.height },
          margin: ctx.margin,
          padding: ctx.padding,
          orientation: vertical ? 'vertical' : 'horizontal',
          labelText: label,
          labelY: vertical && props.titleAt === 'bottom' ? ctx.height - ctx.margin.bottom + 20 : undefined,
          className: props.className ? `${CLASS[side]} ${props.className}` : CLASS[side],
        });
        if (d.centerTitle && vertical) {
          // #99: centre the title over the plot rather than on the axis line.
          const axisX = side === 'right' ? ctx.width - ctx.margin.right : ctx.margin.left;
          const title = axisG.node()?.querySelector(':scope > text');
          title?.setAttribute('x', String(ctx.width / 2 - axisX));
          title?.setAttribute('text-anchor', 'middle');
        }
        const base =
          typeof props.tickFormat === 'string'
            ? d3format(props.tickFormat)
            : props.tickFormat ?? (d.percent ? PERCENT : undefined);
        if (base) {
          const format = d.absTicks ? (v: number) => base(Math.abs(v)) : base;
          axisG.call(axis.tickFormat(format as (v: unknown) => string));
        }
        if (s.placeholder) axisG.call(axis.tickValues([]));
        return { zoom: () => axisG.call(axis) };
      },
    },
    props,
  );
  return <g ref={ref} data-layer='axis' />;
};

export default Axis;
