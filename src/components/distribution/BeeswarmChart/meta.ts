import { ChartMeta } from '@/catalog/types';

const meta: ChartMeta = {
  name: 'BeeswarmChart',
  // 'beeswarmchart' is not listed: it is the component name, which already
  // resolves case-insensitively (and the integrity test rejects duplicates).
  aliases: ['beeswarm', 'dot strip', 'swarm plot'],
  category: 'distribution',
  summary:
    'One non-overlapping dot per raw value in each group, packed along the category band so every observation stays visible.',
  intents: ['distribution'],
  data: {
    form: 'records',
    encodings: [
      {
        prop: 'category',
        role: 'category',
        required: true,
        description:
          'Grouping key; one swarm per distinct value, in first-appearance order (or `category.order`).',
      },
      {
        prop: 'value',
        role: 'quantitative',
        required: true,
        description:
          'Raw sample key, one row per observation. Non-finite values and sparse-array holes are skipped.',
      },
      {
        prop: 'label',
        role: 'label',
        required: false,
        description: 'Optional key shown in the default tooltip when the cell is non-empty.',
      },
      {
        prop: 'classNameMap',
        role: 'color',
        required: false,
        description: 'Optional class per group. Colour names the group; position is the value.',
      },
    ],
    rowCount: {
      ideal: [8, 200],
      max: 2000,
      note: 'Per group. Past a few hundred points in one group the swarm may exceed the band and later dots are clamped (and may overlap) at the edge.',
    },
  },
  useWhen: [
    'Every raw observation should stay visible as a non-overlapping dot, packed by group',
    'The audience should see clustering, gaps and outliers in the raw values, not only a summary',
    'Sample sizes are modest enough that individual dots can be told apart',
    'Group labels are long or groups should run top → bottom — set `orientation="horizontal"`',
  ],
  avoidWhen: [
    'Only the median and quartiles matter — use BoxPlot',
    'The full density shape (peaks, skew, multimodality) matters more than individual points, and each group has enough samples — use ViolinChart',
    'Both axes are continuous measures — use ScatterPlot',
    'There are so many points that a packed swarm would overflow the band or become unreadable — use ViolinChart, or BarChart with `x.bin`',
    'A barcode / strip plot (dots or ticks on the value axis with no packing) is what is needed — not this component',
  ],
  alternatives: [
    { name: 'ViolinChart', when: 'the full density shape matters more than individual points' },
    { name: 'BoxPlot', when: 'only the five-number summary matters, with orientation="horizontal" for long labels' },
    { name: 'ScatterPlot', when: 'both axes are continuous, or a second numeric dimension should stay visible' },
  ],
  requiredProps: ['id', 'data', 'category', 'value'],
  example: `<BeeswarmChart
  id="salaries"
  className="w-full h-80"
  data={data}
  category={{ key: 'dept', axis: { label: 'Department' } }}
  value={{ key: 'salary', className: 'fill-slate-400 stroke-slate-600', axis: { label: 'Salary' } }}
  classNameMap={{ Eng: 'fill-sky-400', Sales: 'fill-amber-400', Ops: 'fill-emerald-400' }}
  label={{ key: 'name' }}
  tooltip={{}}
  title="Salary by department"
/>`,
  storybook: 'Distribution/BeeswarmChart/Intro',
  variants: [
    { kind: 'option', name: 'Horizontal', how: 'Set `orientation="horizontal"` to run groups top → bottom.' },
    { kind: 'option', name: 'Radius and gap', how: 'Set `radius` (default 4) and `gap` (default 1) in pixels. Centres stay at least `2 * radius + gap` apart within a group, then offsets are clamped to the category band.' },
  ],
};

export default meta;
