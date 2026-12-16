import { twMerge } from 'tailwind-merge';

import { isFiniteNumber } from '@/utils/domain';
import { useChartFrame } from './context';
import type { DrawContext, YSide } from './types';

export interface ReferenceLineProps {
  /** A value on the frame's x: a number, a category, or a date (string or epoch ms on a time x) */
  x?: number | string | Date;
  /** A value on the y scale named by `yAxis` */
  y?: number;
  /** Which y scale `y` is read on. Default `left`. */
  yAxis?: YSide;
  /** Text at the end of the line, drawn outside the plot clip */
  label?: string;
  className?: string;
}

/**
 * A straight line across the plot of the enclosing `<ChartFrame>` at one
 * `x` or one `y` value. Cartesian charts only. Clipped to the plot; its
 * `label` is not.
 *
 * @example
 * ```tsx
 * <ChartFrame id="rev" data={rows} x={{ type: 'band', key: 'month' }}>
 *   <BarChart.Marks y={[{ key: 'revenue' }]} />
 *   <ReferenceLine y={100} label="target" className="text-red-500" />
 * </ChartFrame>
 * ```
 */
export const ReferenceLine = (props: ReferenceLineProps) => {
  const ref = useChartFrame(
    {
      name: 'ReferenceLine',
      draw: (ctx: DrawContext) => {
        const { plot, scales } = ctx;
        const horizontal = isFiniteNumber(props.y);
        const s = horizontal ? scales[props.yAxis ?? 'left'] : props.x != null ? scales.x : undefined;
        if (!s) return;
        const at = () => {
          const v = horizontal ? props.y : props.x;
          if (s.type === 'band') return s.position({ [String((s.config as { key: string }).key)]: v });
          if (s.type === 'time' && !(v instanceof Date)) return s.position({ [String((s.config as { key: string }).key)]: v });
          return (s.scale as unknown as (v: unknown) => number)(v);
        };
        const line = ctx.g
          .append('line')
          .attr('class', twMerge('reference-line line stroke-current', props.className))
          .attr('stroke', '#dddddd')
          .attr('clip-path', `url(#${ctx.clipId})`);
        const text = props.label
          ? ctx.g
              .append('text')
              .attr('class', twMerge('reference-label fill-current', props.className))
              .attr('font-size', '0.7em')
              .text(props.label)
          : null;
        const place = () => {
          const pos = at();
          if (horizontal) {
            line.attr('x1', plot.left).attr('x2', plot.right).attr('y1', pos).attr('y2', pos);
            text?.attr('x', plot.right).attr('y', pos - 5).attr('text-anchor', 'end');
          } else {
            line.attr('x1', pos).attr('x2', pos).attr('y1', plot.top).attr('y2', plot.bottom);
            text?.attr('x', pos + 4).attr('y', plot.top + 10);
          }
        };
        place();
        return { zoom: place };
      },
    },
    props,
  );
  return <g ref={ref} data-layer='reference-line' />;
};

export default ReferenceLine;
