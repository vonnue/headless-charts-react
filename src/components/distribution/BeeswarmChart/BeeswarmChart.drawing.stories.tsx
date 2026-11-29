import preview from '../../../../.storybook/preview';
import BeeswarmChart from '.';
import data from './sample.json';

/**
 * Dots grow from radius 0 when `drawing.duration` is set, staggered by
 * `drawing.delay` in data order within each group. Remount a story to replay.
 */
const meta = preview.meta({
  title: 'Distribution/BeeswarmChart/Drawing',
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
};

/** Vertical swarms. Remount the story to replay the animation. */
export const Vertical = meta.story({
  args: {
    ...base,
    id: 'beeswarm-drawing',
    classNameMap,
    drawing: { duration: 1000, delay: 40 },
  },
});

/** Horizontal swarms, same timing as Vertical. */
export const Horizontal = meta.story({
  args: {
    ...base,
    id: 'beeswarm-drawing-horizontal',
    orientation: 'horizontal',
    classNameMap,
    margin: { left: 60 },
    drawing: { duration: 1000, delay: 40 },
  },
});
