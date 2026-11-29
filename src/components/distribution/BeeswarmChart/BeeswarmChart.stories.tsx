import preview from '../../../../.storybook/preview';
import { ResizableBox } from '../../../../.storybook/ResizableContainer';
import BeeswarmChart from '.';
import data from './sample.json';

/**
 * Beeswarm charts place one dot per raw value in each group, packed so the
 * dots do not overlap. Unlike a box or violin, every observation stays visible.
 *
 * To create a beeswarm chart, use the `<BeeswarmChart />` component.
 */
const meta = preview.meta({
  title: 'Distribution/BeeswarmChart/Intro',
  component: BeeswarmChart,
  tags: ['autodocs'],
});

const classNameMap = {
  Eng: 'fill-sky-400 stroke-sky-700',
  Sales: 'fill-amber-400 stroke-amber-700',
  Ops: 'fill-emerald-400 stroke-emerald-700',
};

/** Default: vertical swarms, categories along x, values along y. */
export const Default = meta.story({
  args: {
    id: 'beeswarm-default',
    className: 'w-full h-80',
    data,
    category: { key: 'dept', axis: { label: 'Department' } },
    value: {
      key: 'salary',
      className: 'fill-slate-400 stroke-slate-600',
      axis: { label: 'Salary (k)' },
    },
    label: { key: 'name' },
    tooltip: { className: 'bg-white text-xs p-2 shadow' },
  },
});

/** Horizontal: groups run top → bottom. */
export const Horizontal = meta.story({
  args: {
    ...Default.input.args,
    id: 'beeswarm-horizontal',
    orientation: 'horizontal',
    margin: { left: 60 },
  },
});

/** Per-group colour via `classNameMap`, with a larger radius. */
export const CustomStyling = meta.story({
  args: {
    ...Default.input.args,
    id: 'beeswarm-styled',
    classNameMap,
    radius: 5,
    gap: 1.5,
  },
});

/** Empty data: an empty SVG shell. */
export const Empty = meta.story({
  args: {
    ...Default.input.args,
    id: 'beeswarm-empty',
    data: [],
  },
});

/**
 * Charts follow the size of their container, not only `style.width`/`style.height`.
 * Drag the bottom-right corner of the box to resize it: the chart is sized with
 * `width: 100%; height: 100%` and redraws at the new size, once per animation frame.
 */
export const ResizableContainer = meta.story({
  args: {
    ...Default.input.args,
    id: 'beeswarm-chart-resizable',
    style: { width: '100%', height: '100%' },
  },
  render: (args) => (
    <ResizableBox>
      <BeeswarmChart {...args} />
    </ResizableBox>
  ),
});
