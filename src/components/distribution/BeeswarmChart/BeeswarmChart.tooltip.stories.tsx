import preview from '../../../../.storybook/preview';
import BeeswarmChart, { BeeswarmDatum } from '.';
import data from './sample.json';

/**
 * Hover a dot to see its group, value and optional label. Enable with
 * `tooltip={{}}`; the default HTML is the category, the formatted value,
 * and the `label` key when it is set and non-empty.
 */
const meta = preview.meta({
  title: 'Distribution/BeeswarmChart/Tooltip',
  component: BeeswarmChart,
  tags: ['autodocs'],
});

const classNameMap = {
  Eng: 'fill-sky-400 stroke-sky-700',
  Sales: 'fill-amber-400 stroke-amber-700',
  Ops: 'fill-emerald-400 stroke-emerald-700',
};

const base = {
  className: 'w-full h-80',
  data,
  category: { key: 'dept', axis: { label: 'Department' } },
  value: {
    key: 'salary',
    className: 'fill-slate-400 stroke-slate-600',
    axis: { label: 'Salary (k)' },
  },
  label: { key: 'name' },
  classNameMap,
};

/** Default tooltip HTML. */
export const Tooltip = meta.story({
  args: {
    ...base,
    id: 'beeswarm-tooltip',
    tooltip: {},
  },
});

/** Style the tooltip with `tooltip.className`. */
export const TooltipStyled = meta.story({
  args: {
    ...base,
    id: 'beeswarm-tooltip-styled',
    tooltip: { className: 'bg-white text-xs p-2 shadow' },
  },
});

/**
 * `tooltip.html` replaces the default HTML. The datum is a `BeeswarmDatum`:
 * `category`, `value`, optional `label`, the original `row`, and `index`.
 */
export const TooltipCustomHtml = meta.story({
  args: {
    ...base,
    id: 'beeswarm-tooltip-html',
    tooltip: {
      className: 'bg-slate-800 text-white text-xs p-2 rounded',
      html: (d: BeeswarmDatum) =>
        `<div class="font-medium">${d.category}${d.label ? ` · ${d.label}` : ''}</div><div>${d.value}</div>`,
    },
  },
});
