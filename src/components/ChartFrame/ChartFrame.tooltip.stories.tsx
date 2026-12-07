import { expect, userEvent, waitFor } from 'storybook/test';

import preview from '../../../.storybook/preview';
import BarChart from '@/components/linear/BarChart';
import LineChart from '@/components/linear/LineChart';
import ChartFrame, { Axis, type ChartFrameTooltipDatum } from '.';

const monthly = [
  { month: 'Jan', revenue: 120, margin: 0.18 },
  { month: 'Feb', revenue: 150, margin: 0.22 },
  { month: 'Mar', revenue: 90, margin: 0.15 },
  { month: 'Apr', revenue: 180, margin: 0.27 },
];
const base = { className: 'w-full h-80', data: monthly, x: { type: 'band', key: 'month' } as const, margin: { right: 50 } };
const children = (
  <>
    <BarChart.Marks y={[{ key: 'revenue', className: 'text-blue-400' }]} />
    <LineChart.Marks y={[{ key: 'margin', className: 'text-amber-500' }]} yAxis='right' showGuideLines />
    <Axis side='bottom' />
    <Axis side='left' />
    <Axis side='right' tickFormat='.0%' />
  </>
);

/**
 * The frame's tooltip is on by default: hovering anywhere picks the closest
 * shared x and lists every layer's values there. `tooltip.html` receives
 * `{ x, rows }`; `tooltip={false}` turns it off.
 */
const meta = preview.meta({
  title: 'Composition/ChartFrame/Tooltip',
  component: ChartFrame,
  tags: ['autodocs'],
});

/** The default tooltip: the x value and one row per layer. */
export const Default = meta.story({
  args: { ...base, id: 'frame-tooltip-default' },
  render: (args) => <ChartFrame {...args}>{children}</ChartFrame>,
  play: async ({ canvasElement }) => {
    const id = 'frame-tooltip-default';
    const bar = await waitFor(() => {
      const el = canvasElement.querySelector(`#${id} .marks rect`);
      if (!el) throw new Error(`no bar in #${id}`);
      return el;
    });
    await userEvent.hover(bar);
    await waitFor(() => {
      const tip = document.getElementById(`tooltip-${id}`);
      expect(tip?.className).toContain('opacity-100');
      expect(tip?.textContent).toContain('revenue');
      expect(tip?.textContent).toContain('margin');
    });
  },
});

/** `tooltip.className` and `tooltip.style` style the tooltip element. */
export const Styled = meta.story({
  args: {
    ...base,
    id: 'frame-tooltip-styled',
    tooltip: { className: 'bg-gray-100 rounded p-2 shadow-lg', style: { fontSize: '12px' } },
  },
  render: (args) => <ChartFrame {...args}>{children}</ChartFrame>,
});

/** A custom `tooltip.html` built from the `{ x, rows }` payload. */
export const CustomHtml = meta.story({
  args: {
    ...base,
    id: 'frame-tooltip-html',
    tooltip: {
      className: 'bg-white rounded p-2 shadow',
      html: (d: ChartFrameTooltipDatum) =>
        `<b>${d.x}</b><br/>${d.rows.map((r) => `${r.label}: ${r.value}`).join('<br/>')}`,
    },
  },
  render: (args) => <ChartFrame {...args}>{children}</ChartFrame>,
});
