# Choosing a chart in @headless-charts/react

<!-- Generated from src/components/**/meta.ts. Do not edit by hand — run `yarn docs` to regenerate. -->

This file exists so that picking a chart is a lookup, not a guess. Start from the question the data is being used to answer, narrow with the decision table, then read that chart’s entry for its data shape and its limits.

The same information is available programmatically: `import { chartCatalog, catalogRecipes, decisionTree } from "@headless-charts/react"`, or read `catalog.json` from the package root.

## Rules that apply to every chart

- `id` is required on every chart and must be unique in the document — it is the DOM id D3 selects on. Two charts sharing an id will render into the same node.
- Charts read their size from the rendered element. Size them with `className` or `style` (e.g. `className="w-full h-64"`); there are no `width` or `height` props. A container with no height renders an empty chart.
- Styling is headless: pass Tailwind (or any CSS) classes via `className` on the chart and via `className` on each series config. Nothing is coloured by default.
- Use `margin` for space outside the plot area (axis labels live here) and `padding` for space inside it.
- Tooltips are opt-in: pass `tooltip={{}}` for defaults, `tooltip={{ keys: [...] }}` to choose fields, or `tooltip={{ html: (d) => string }}` to take over rendering.
- Animation is opt-in via `drawing={{ duration, delay }}`; charts render instantly by default.
- Axis keys support dot paths into nested objects (e.g. `{ key: "user.score" }`).
- To combine marks on shared scales (bars and a line, a second y axis on the right), compose `BarChart.Marks` and `LineChart.Marks` with `<Axis>` and `<ReferenceLine>` inside `<ChartFrame x={{ type: "band" | "linear" | "time", key }}>`. Cartesian charts only. The frame's tooltip is on by default and shows every layer at the closest shared x.

## If a chart type was named

Requests usually name a chart type ("a waterfall chart", "a streamgraph") rather than a component. Several of these are a base component plus a prop, not a component of their own — look the name up here before reaching for the decision table.

| Asked for | Render | Configuration |
| --- | --- | --- |
| 100% stacked area chart, percentage area chart, normalised area chart, share of total area chart | [`AreaChart`](#areachart) | Set `stacking={{ type: "100%" }}`. The y axis becomes 0–100% of the period total. |
| 100% stacked bar chart, percentage bar chart, percentage column chart, 100% stacked column chart | [`BarChart`](#barchart) | Set `stacking={{ type: '100%' }}`. The axis is [0, 1] with `.0%` ticks (`tickFormat` overrides it); negative values count as 0; pinned `start`/`end` are ignored. Tooltips and labels show the share. |
| AreaChart, area graph, stacked area chart, mountain chart | [`AreaChart`](#areachart) | Base component, no extra configuration |
| BarChart, bar chart, bar graph, column chart, column graph, vertical bar chart, grouped bar chart, grouped column chart, clustered column chart, clustered bar chart | [`BarChart`](#barchart) | Base component, no extra configuration |
| BarChartStacked | [`BarChart`](#barchart) | Wrapper component: same as `<BarChart orientation="horizontal" stacking={{ type: "normal" }}>` (Horizontal stacked bar chart) |
| Bars + line, combo chart, bar and line chart, dual axis bar line | [composition](#bars-line) | Composes a bar series and a line series on shared scales with ChartFrame: one x, a second y on the right, and one tooltip. |
| BeeswarmChart, beeswarm, dot strip, swarm plot | [`BeeswarmChart`](#beeswarmchart) | Base component, no extra configuration |
| Binned 2D histogram, binned heatmap, two-dimensional histogram | [`WaffleChart`](#wafflechart) | Set `bin` on `x` and/or `y`; each cell then shows the count for that (xBin, yBin) pair rather than a value from the data. |
| Binned box plot, box plot from raw data, grouped distribution plot, binned box plot (vertical), vertical box plot from raw data, distribution by band | [`BoxPlot`](#boxplot) | Set `bin` on the category-axis config (`x` in vertical, `y` in horizontal) and pass `valueKey` naming the field to summarise. Both are needed: the statistic keys on the value axis are then computed internally and can be omitted (any given are ignored). `bin` without `valueKey` is ignored, and the value axis still needs `minKey`, `maxKey`, `boxStart`, `boxEnd` and `midKey`. Use `bin.thresholds` for explicit band edges. |
| BoxPlot, box plot, box and whisker plot, box and whisker chart, box chart, quartile plot, vertical box plot | [`BoxPlot`](#boxplot) | Base component, no extra configuration |
| BoxPlotH | [`BoxPlot`](#boxplot) | Deprecated. Use `<BoxPlot orientation="horizontal">`. Will be removed in 0.4.0. |
| BoxPlotV | [`BoxPlot`](#boxplot) | Deprecated. Use `<BoxPlot orientation="vertical">`. Will be removed in 0.4.0. |
| Bubble chart, bubble plot, proportional symbol chart | [`ScatterPlot`](#scatterplot) | Add `size={{ key: "population", min: 2, max: 20 }}`. Values are scaled linearly to symbol areas between `min` and `max` in square pixels (px²), not radii. If either bound is missing or non-finite, points use a constant area (`size.default` or 12 px²). |
| BulletChart, bullet graph, kpi bar, target vs actual chart | [`BulletChart`](#bulletchart) | Base component, no extra configuration |
| Bump chart, rank chart, ranking chart, bump plot, rank over time | [`LineChart`](#linechart) | Convert values to ranks with `utils.convertToRanks(data, y, x)` — it takes the same `y` array and `x` object you pass to the chart — then set `curve: "bumpX"` and `label: { show: true }` on each series, and `reverse` so rank 1 sits at the top. |
| Calendar heatmap, month-year heatmap, seasonality chart, activity heatmap | [`WaffleChart`](#wafflechart) | Map the finer time unit to `y` and the coarser to `x`, then colour by the measure. Use a diverging scale such as `interpolateRdYlGn` for values with a meaningful middle. |
| CandlestickChart, candlestick, candlestick chart, japanese candlestick chart, stock chart, financial chart | [`CandlestickChart`](#candlestickchart) | Base component, no extra configuration |
| ColumnChart | [`BarChart`](#barchart) | Deprecated. Use `<BarChart orientation="vertical">`. Will be removed in 0.4.0. |
| ColumnChartStacked | [`BarChart`](#barchart) | Wrapper component: same as `<BarChart orientation="vertical" stacking={{ type: "normal" }}>` (Stacked bar chart) |
| CometPlot, comet chart, change plot, movement plot, slope chart | [`CometPlot`](#cometplot) | Base component, no extra configuration |
| Connected scatterplot, connected scatter, path plot, trajectory plot | [`ScatterPlot`](#scatterplot) | Set `connect={{ enabled: true, className: "stroke-gray-400" }}`. Points join in the order the data is given, so sort it first. |
| Density heatmap, 2d histogram, binned scatter plot, density plot | [`ScatterPlot`](#scatterplot) | Set `x.bin` and/or `y.bin`. Cells show counts, coloured via `binColor.scale` over `binColor.domain` (default `[0, maxCount]`). An axis without `bin` is grouped too: numeric values into d3's default bin count, other values one band per distinct value in sorted order. Without a `margin` prop, the left and bottom margins grow to fit the bin labels, and x labels wider than their bands are rotated. |
| Diverging area chart, diverging stacked area chart, bidirectional area chart | [`AreaChart`](#areachart) | Set `stacking={{ type: "diverging" }}`. Series order is reversed so positive and negative stacks mirror each other. |
| Diverging bar chart, tornado chart, bidirectional bar chart, deviation chart | [`BarChart`](#barchart) | Supply negative values in the data, set `start`/`end` on the series to pin a symmetric axis, and style with `className` plus `classNameNegative`. The example is horizontal. |
| Diverging stacked bar chart, likert chart, likert scale chart, diverging stacked column chart | [`BarChart`](#barchart) | Set `stacking={{ type: 'diverging', negative: ['strongly_disagree', 'disagree'], neutral: 'neutral' }}`. List series in scale order; the last `negative` key and the first positive key touch 0; `neutral` is split across 0; `percent: true` normalises each row to 100%. The example is horizontal. Use a diverging palette (RdBu, BrBG) with grey for neutral. |
| Donut chart, doughnut chart, ring chart | [`PieChart`](#piechart) | Set `innerRadius` above 0. Values are a fraction of `outerRadius`, so `innerRadius={0.5}` hollows half the radius. |
| Dual-axis line chart, two axis chart, secondary axis chart | [`LineChart`](#linechart) | Give the second series `axis: { location: "right" }` and widen `margin.right`. Label the scales with `yLeftLabel` and `yRightLabel`. |
| Fan chart, forecast bands, projection fan | [`AreaChart`](#areachart) | Set `bands` to an array of `{ low, high, className?, label? }`, outermost first. The central series in `y` is drawn as a line on top of the bands. Stacking is ignored. |
| FunnelChart, funnel, funnel chart, conversion funnel | [`FunnelChart`](#funnelchart) | Base component, no extra configuration |
| Gantt chart, gantt, schedule chart, project timeline, swimlane chart | [`TimeLineChart`](#timelinechart) | Pass both `events.startKey` and `events.endKey` with `events.isTime: true`, and set `y` to the lane key. Spans render as rects; overlapping work in a lane is visible as stacked bars. |
| Histogram, frequency distribution, binned column chart, frequency chart | [`BarChart`](#barchart) | Set `x={{ key: "score", bin: { count: 8 } }}` and `y={[{ key: "count" }]}`. Pass the raw rows as `data` — binning and counting happen internally. Use `bin.thresholds` for explicit edges. |
| Horizontal bar chart, bar chart (horizontal), ranked bar chart, horizontal grouped bar chart | [`BarChart`](#barchart) | Set `orientation="horizontal"`; categories go on `y` and the series array on `x`. |
| Horizontal box plot, box plot (horizontal), horizontal box and whisker plot | [`BoxPlot`](#boxplot) | Set `orientation="horizontal"`; groups go on `y` and statistics on `x`. `BoxPlotH` is a deprecated alias for this form. |
| Horizontal histogram, binned bar chart, horizontal frequency distribution | [`BarChart`](#barchart) | Set `orientation="horizontal"`, `y={{ key, bin }}` and `x={[{ key: "count" }]}`. Legacy `x[0].bin` is still read; if both are set, `y.bin` wins. |
| Horizontal lollipop chart, lollipop chart (horizontal), horizontal stem plot, ranked lollipop chart | [`LollipopChart`](#lollipopchart) | Set `orientation="horizontal"`; categories go on `y` and values on `x`. `LollipopHChart` is a deprecated alias for this form. |
| Horizontal stacked bar chart, stacked bar chart (horizontal) | [`BarChart`](#barchart) | Set `orientation="horizontal"` and `stacking={{ type: 'normal' }}`; categories go on `y`, the series array on `x`. `BarChartStacked` is this form as a wrapper. |
| Horizontal waterfall chart, horizontal bridge chart, horizontal cascade chart | [`BarChart`](#barchart) | Set `orientation="horizontal"` and `waterfall`; categories go on `y`, the series array on `x`. |
| LinearGauge, progress bar chart, linear progress gauge, meter | [`LinearGauge`](#lineargauge) | Base component, no extra configuration |
| LineChart, line graph, multi-line chart, trend line chart | [`LineChart`](#linechart) | Base component, no extra configuration |
| LollipopChart, lollipop chart, lollipop, lollipop plot, stem plot, stem and dot chart, vertical lollipop chart | [`LollipopChart`](#lollipopchart) | Base component, no extra configuration |
| LollipopHChart | [`LollipopChart`](#lollipopchart) | Deprecated. Use `<LollipopChart orientation="horizontal">`. Will be removed in 0.4.0. |
| LollipopVChart | [`LollipopChart`](#lollipopchart) | Deprecated. Use `<LollipopChart orientation="vertical">`. Will be removed in 0.4.0. |
| Network, network graph, node-link diagram, force-directed graph, graph chart, relationship map | [`Network`](#network) | Base component, no extra configuration |
| OHLC chart, ohlc, ohlc bar chart, open-high-low-close chart | [`CandlestickChart`](#candlestickchart) | Set `shape: 'ohlc'`. |
| ParallelCoordinatesChart, parallel coordinates, parallel coordinates plot, parallel coordinates chart, parallel coordinate plot, parallel plot, parallel axes | [`ParallelCoordinatesChart`](#parallelcoordinateschart) | Base component, no extra configuration |
| PieChart, circle chart, part-to-whole chart | [`PieChart`](#piechart) | Base component, no extra configuration |
| PizzaChart, radial bar chart, polar bar chart, sunburst-style profile | [`PizzaChart`](#pizzachart) | Base component, no extra configuration |
| RadarChart, spider chart, web chart, star chart, polar chart, kiviat diagram | [`RadarChart`](#radarchart) | Base component, no extra configuration |
| Raincloud plot, raincloud chart, half violin | [`ViolinChart`](#violinchart) | Set `side: 'start'` and `points: true`. |
| RangePlot, dumbbell chart, dumbbell plot, barbell chart, dot plot, DNA chart, range chart | [`RangePlot`](#rangeplot) | Base component, no extra configuration |
| RingGauge, activity rings, radial progress chart, concentric gauge, donut gauge | [`RingGauge`](#ringgauge) | Base component, no extra configuration |
| SankeyChart, sankey, sankey diagram, sankey chart, flow diagram, alluvial diagram | [`SankeyChart`](#sankeychart) | Base component, no extra configuration |
| ScatterPlot, scatter chart, scatter graph, xy plot, correlation plot | [`ScatterPlot`](#scatterplot) | Base component, no extra configuration |
| Semicircle chart, half donut chart, parliament chart, hemicycle chart, seat chart, gauge donut | [`PieChart`](#piechart) | Set `startAngle={-90}` and `endAngle={90}`. Combine with `innerRadius` for a half donut. |
| SparklineChart, sparkline, sparklines, sparkline chart, tufte sparkline, word-sized line chart | [`SparklineChart`](#sparklinechart) | Base component, no extra configuration |
| SpeedometerChart, gauge chart, dial chart, speedometer, needle gauge | [`SpeedometerChart`](#speedometerchart) | Base component, no extra configuration |
| SpineChart, population pyramid, age-sex pyramid, butterfly chart, back-to-back bar chart | [`SpineChart`](#spinechart) | Base component, no extra configuration |
| Stacked bar chart, stacked column chart, stacked bar chart (vertical) | [`BarChart`](#barchart) | Set `stacking={{ type: 'normal' }}`. Segments stack from 0 in series order; negative values stack below 0. `ColumnChartStacked` is this form as a wrapper. |
| Step chart, step line chart, staircase chart | [`LineChart`](#linechart) | Set `curve: "step"` on each series. |
| Streamgraph, stream graph, theme river, stream chart | [`AreaChart`](#areachart) | Set `stacking={{ type: "streamgraph" }}`. Bands are ordered inside-out and offset by wiggle. |
| SunburstChart, sunburst, sunburst chart, sunburst diagram, radial treemap, multi-level pie chart | [`SunburstChart`](#sunburstchart) | Base component, no extra configuration |
| Surplus/deficit filled line, surplus deficit chart, surplus/deficit, surplus deficit, positive negative area, positive negative area chart, difference chart | [`AreaChart`](#areachart) | Set `surplusDeficit` (baseline 0), `surplusDeficit={{ baseline: 50 }}` for a fixed baseline, or `surplusDeficit={{ baseline: { key: "plan" } }}` to compare with another series. Stacking is turned off and series are drawn at their raw values. |
| Time-scaled area chart, time series area chart | [`AreaChart`](#areachart) | Set `x.scalingFunction: "time"` with `x.time.format`, or `x.time.isISO` for ISO strings. ISO dates are read, placed and labelled in UTC by default, so calendar days (`2025-01-31`) land on the right day in every time zone; set `x.time.utc: false` for the viewer's local time, or `x.time.utc: true` to read `x.time.format` strings in UTC. |
| Time-scaled box plot, time series box plot, time-scaled box plot (vertical) | [`BoxPlot`](#boxplot) | Vertical only. Set `x.scalingFunction: "time"` with `x.time.format`, or `x.time.isISO` for ISO strings. Box width comes from the median gap between dates (one slot per step); `x.time.barWidth` (positive pixels) overrides it but is capped at one slot, so it can narrow boxes but never widen them past their slot. ISO dates are read, placed and labelled in UTC by default, so calendar days (`2025-01-31`) land on the right day in every time zone; set `x.time.utc: false` for the viewer's local time, or `x.time.utc: true` to read `x.time.format` strings in UTC. Pinned `x.start`/`x.end` (epoch ms) get no edge padding, so a box dated exactly on a pinned end is centred on the plot edge and overhangs it by half a box; to keep edge marks inside, pin half a step outside the data (e.g. `start: Date.UTC(2025, 0, 1) - 12 * 3600_000` for daily data starting 1 Jan 2025). With `orientation="horizontal"`, `y.scalingFunction: "time"` is ignored with a dev warning. |
| Time-scaled column chart, time series column chart, time-scaled bar chart | [`BarChart`](#barchart) | Vertical only. Set `x.scalingFunction: "time"` with `x.time.format`, or `x.time.isISO` for ISO strings. Bar width comes from the median gap between dates (one slot per step); `x.time.barWidth` (positive pixels) overrides it but is capped at one slot, so it can narrow bars but never widen them past their slot. ISO dates are read, placed and labelled in UTC by default, so calendar days (`2025-01-31`) land on the right day in every time zone; set `x.time.utc: false` for the viewer's local time, or `x.time.utc: true` to read `x.time.format` strings in UTC. Pinned `x.start`/`x.end` (epoch ms) get no edge padding, so a bar dated exactly on a pinned end is centred on the plot edge and overhangs it by half a bar; to keep edge marks inside, pin half a step outside the data (e.g. `start: Date.UTC(2025, 0, 1) - 12 * 3600_000` for daily data starting 1 Jan 2025). |
| Time-scaled line chart, time series chart, time series line chart | [`LineChart`](#linechart) | Set `x.scalingFunction: "time"` and `x.time.format` (or `x.time.isISO`) to parse date strings. ISO dates are read, placed and labelled in UTC by default, so calendar days (`2025-01-31`) land on the right day in every time zone; set `x.time.utc: false` for the viewer's local time, or `x.time.utc: true` to read `x.time.format` strings in UTC. |
| Time-scaled lollipop chart, time series lollipop chart | [`LollipopChart`](#lollipopchart) | Set `x.scalingFunction: "time"` with `x.time.format`, or `x.time.isISO` for ISO strings. There is no bar width to derive — `x.time.barWidth` is not used by this chart. ISO dates are read, placed and labelled in UTC by default, so calendar days (`2025-01-31`) land on the right day in every time zone; set `x.time.utc: false` for the viewer's local time, or `x.time.utc: true` to read `x.time.format` strings in UTC. |
| Time-scaled stacked column chart, time series stacked column chart | [`BarChart`](#barchart) | Vertical only. Set `stacking={{ type: 'normal' }}` and `x.scalingFunction: "time"` with `x.time.format` or `x.time.isISO`; bar width follows the median gap between dates, as for the time-scaled column chart. |
| TimeLineChart, timeline, event plot, activity timeline | [`TimeLineChart`](#timelinechart) | Base component, no extra configuration |
| TreemapChart, treemap, squarified treemap, rectangular tree map | [`TreemapChart`](#treemapchart) | Base component, no extra configuration |
| ViolinChart, violin, violin plot, violin chart | [`ViolinChart`](#violinchart) | Base component, no extra configuration |
| WaffleChart, heatmap, categorical heatmap, matrix chart, grid chart, tile chart | [`WaffleChart`](#wafflechart) | Base component, no extra configuration |
| Waterfall chart, waterfall, bridge chart, cascade chart, flying bricks chart | [`BarChart`](#barchart) | Set `waterfall` (or `waterfall={{ padding: 4 }}` to narrow the steps). Each series becomes its own step within the category, starting where the previous one ended. `waterfall` wins over `stacking`. |

Also being removed in 0.4.0: `TooltipObjectType`, `useTooltip`'s `tooltipDiv` return, and BoxPlot `y.min` / `y.max` (vertical, replaced by `y.start` / `y.end`) and `x.min` / `x.max` (horizontal, replaced by `x.start` / `x.end`).

## Recipes

These are composition snippets, not a component of their own. Import `ChartFrame`, `Axis`, and the `Marks` you use from `@headless-charts/react`, then copy the example.

<a id="bars-line"></a>
### Bars + line

Composes a bar series and a line series on shared scales with ChartFrame: one x, a second y on the right, and one tooltip.

**Also called:** combo chart, bar and line chart, dual axis bar line

```tsx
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
```

## Decision table

Find the question being asked, then pick among the candidates.

### How does a measure compare across named categories?

| Chart | Choose it when |
| --- | --- |
| [`BarChart`](#barchart) | Up to ~12 categories with short labels — vertical bars, grouped when several measures are passed. Set `orientation="horizontal"` for long category labels or more than ~12 categories. Also the diverging/tornado variant (gains vs losses per category, sign is the message): set `start`/`end` on the series to pin a symmetric zero axis |
| [`LollipopChart`](#lollipopchart) | Values matter more than magnitude-as-area, and bars would look heavy. Set orientation="horizontal" for long category labels |
| [`SpineChart`](#spinechart) | Two opposing measures per category read outward from a shared centre axis, e.g. male/female |
| [`RadarChart`](#radarchart) | Five or more metrics compared across a handful of entities on one shared 0–max scale |

### What is this made of — how do parts add to a whole?

| Chart | Choose it when |
| --- | --- |
| [`PieChart`](#piechart) | One whole split into ~6 or fewer slices at a single point in time |
| [`BarChart`](#barchart) | Composition compared across several categories or periods: set `stacking` (normal, 100% or diverging), or `waterfall` for a running total; `orientation="horizontal"` for long labels |
| [`AreaChart`](#areachart) | Composition changing over a continuous axis; supports 100% and streamgraph stacking |
| [`PizzaChart`](#pizzachart) | Several metrics as radial segments of one entity, each against its own max |
| [`FunnelChart`](#funnelchart) | Ordered conversion / drop-off through fixed stages (visit → signup → paid); length encodes count, colour must not |
| [`TreemapChart`](#treemapchart) | A hierarchical whole where nested group totals and their parts both matter; area encodes value (too many parts for a pie) |
| [`SunburstChart`](#sunburstchart) | A nested part-to-whole as concentric rings, read from the centre outward, with optional drill-down |

### How does a measure change over time or an ordered axis?

| Chart | Choose it when |
| --- | --- |
| [`LineChart`](#linechart) | Trend of one or more series; the default choice for time on x |
| [`AreaChart`](#areachart) | Trend where the volume under the line or the split of a total matters |
| [`BarChart`](#barchart) | Few discrete periods where individual values matter more than the trend line |
| [`TimeLineChart`](#timelinechart) | Discrete events or durations on a date axis rather than a continuous measure |
| [`SparklineChart`](#sparklinechart) | Many series (beyond ~8) whose trends should be compared without overplotting; one axis-free row per series on a shared scale |

### How do two measures relate to each other?

| Chart | Choose it when |
| --- | --- |
| [`ScatterPlot`](#scatterplot) | One point per record; encodes up to two more categorical and one more numeric dimension via color, shape and size |
| [`WaffleChart`](#wafflechart) | Both axes are categorical (or binned) and a third value is encoded as cell colour — a heatmap |

### How are the values of one measure spread out?

| Chart | Choose it when |
| --- | --- |
| [`BarChart`](#barchart) | Histogram of raw continuous values — set `x.bin` (or `orientation="horizontal"` and `y.bin`) and bar lengths become counts |
| [`BoxPlot`](#boxplot) | Compare the spread, median and quartiles of several groups — set `orientation="horizontal"` for long group labels |
| [`ViolinChart`](#violinchart) | Compare the full shape (peaks, skew, multimodality) of a raw measure across groups — not just the five-number summary |
| [`BeeswarmChart`](#beeswarmchart) | Every raw observation should stay visible as a non-overlapping dot packed by group — unlike a box or violin, which summarise |
| [`ScatterPlot`](#scatterplot) | Two-dimensional density — set `x.bin` or `y.bin` for a binned heatmap |

### What is the interval, or the movement between two states?

| Chart | Choose it when |
| --- | --- |
| [`RangePlot`](#rangeplot) | A static min–max interval per category, drawn as a dumbbell |
| [`CometPlot`](#cometplot) | Movement from one value to another per category, with direction shown by a tapered tail |
| [`BoxPlot`](#boxplot) | The interval is a statistical summary (quartiles and median), not a plain min–max |
| [`CandlestickChart`](#candlestickchart) | Each period has open, high, low and close, and both the direction and the intraperiod range matter — not a close-only series or a plain min–max interval |

### How does a single value stand against its target?

| Chart | Choose it when |
| --- | --- |
| [`BulletChart`](#bulletchart) | One metric against base, target, threshold and max — the most information-dense option |
| [`LinearGauge`](#lineargauge) | One value on a plain linear scale, optionally with an error value; compact enough for a table cell |
| [`RingGauge`](#ringgauge) | Several metrics each against their own target, as concentric rings |
| [`SpeedometerChart`](#speedometerchart) | One value where a dial metaphor and coloured regions aid reading |
| [`PizzaChart`](#pizzachart) | Several metrics of one entity against a shared max, as radial slices |

### How do entities compare across many metrics at once?

| Chart | Choose it when |
| --- | --- |
| [`RadarChart`](#radarchart) | Five or more metrics on a shared scale, comparing a few entities by shape |
| [`PizzaChart`](#pizzachart) | A single entity profiled across metrics, no entity-to-entity comparison |
| [`RingGauge`](#ringgauge) | Metrics have individual targets rather than one shared scale |
| [`ParallelCoordinatesChart`](#parallelcoordinateschart) | Many records across many measures with different units; each axis has its own scale (clusters, trade-offs, range filtering) |

### How has ordering changed?

| Chart | Choose it when |
| --- | --- |
| [`LineChart`](#linechart) | Rank over time as a bump chart — convert values with `utils.convertToRanks` and use `curve: "bumpX"` |
| [`BarChart`](#barchart) | A single ranked snapshot, sorted by value |

### When did events happen, and for how long?

| Chart | Choose it when |
| --- | --- |
| [`TimeLineChart`](#timelinechart) | Events or durations per row on a shared time axis, e.g. call logs or Gantt-style spans |

### What is connected to what?

| Chart | Choose it when |
| --- | --- |
| [`Network`](#network) | Nodes and edges, force-directed by default and optionally pinned to x/y scales |
| [`SankeyChart`](#sankeychart) | How much volume flows from where to where through layered nodes — link width equals volume; acyclic only |

## Chart reference

### AreaChart

Plots series as filled bands over a shared axis, showing a trend and the composition of a total at the same time.

**Category:** `linear` · **Answers:** `trend`, `composition` · **Storybook:** Linear/AreaChart/Intro

**Also called:** area graph, stacked area chart, mountain chart

**Use when**

- Both the overall trend and each series’ share of it need to be visible at once
- Series are stacked parts of a meaningful total, e.g. revenue by product line
- Relative share matters more than absolute values — set `stacking.type: "100%"`
- A single series should read as volume or magnitude rather than a bare line

**Do not use when**

- Series need to be compared precisely against each other — stacked bands make all but the bottom one hard to read; use LineChart
- Series can be negative and would overlap confusingly — use LineChart, or `stacking.type: "diverging"`
- The x axis is categorical rather than continuous — use BarChart with `stacking`
- There is a single series and no notion of a total — use LineChart

**Data**

- `data` shape: records
- Series: ideal 2–6, min 1, max 10
- Rows: ideal 4–100, min 2

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `x` | temporal | yes | Single key for the shared axis, typically time or period. |
| `y` | series | yes | Array of series configs, one per band, drawn bottom-up in the order given. |

**Required props:** `id`, `data`, `x`, `y`

```tsx
<AreaChart
  id="revenue-by-product"
  className="w-full h-64"
  data={data}
  x={{ key: 'year' }}
  y={[
    { key: 'iphone', className: 'text-purple-900' },
    { key: 'macbook', className: 'text-purple-700' },
    { key: 'ipad', className: 'text-purple-500' },
  ]}
/>
```

#### Streamgraph (AreaChart)

A stacked area chart with a centred, flowing baseline instead of a flat one, emphasising the shape of each band over its exact value.

**Also called:** stream graph, theme river, stream chart

**Configuration:** Set `stacking={{ type: "streamgraph" }}`. Bands are ordered inside-out and offset by wiggle.

**Use when**

- Many series need showing over a long span and the rise and fall of each is the story
- Relative movement matters more than reading any single value
- The total is large and volatile, so a flat baseline would waste vertical space

**Do not use when**

- Any value must be read off the chart — no band sits on a fixed baseline; use a plain stacked AreaChart
- There are only two or three series — the organic shape adds nothing over a normal stack
- The audience needs the total, which a wiggle baseline obscures
- Series contain negative values — the wiggle baseline only works for positive, cumulative data; use `stacking.type: "diverging"` instead

```tsx
<AreaChart
  id="genre-streamgraph"
  className="w-full h-64"
  data={data}
  x={{ key: 'year' }}
  y={[
    { key: 'iphone', className: 'text-purple-900' },
    { key: 'macbook', className: 'text-purple-700' },
    { key: 'ipad', className: 'text-purple-500' },
  ]}
  stacking={{ type: 'streamgraph' }}
/>
```

#### 100% stacked area chart (AreaChart)

A stacked area chart normalised so every period fills the full height, showing share rather than absolute value.

**Also called:** percentage area chart, normalised area chart, share of total area chart

**Configuration:** Set `stacking={{ type: "100%" }}`. The y axis becomes 0–100% of the period total.

**Use when**

- The mix matters and the absolute total does not
- Totals differ so much between periods that a plain stack would hide the smaller ones
- Showing how composition shifted over time, e.g. market share

**Do not use when**

- The total is part of the story — normalising deletes it; use a plain stacked AreaChart
- A shrinking absolute value could be mistaken for a growing one because its share rose

```tsx
<AreaChart
  id="market-share"
  className="w-full h-64"
  data={data}
  x={{ key: 'year' }}
  y={[
    { key: 'iphone', className: 'text-purple-900' },
    { key: 'macbook', className: 'text-purple-700' },
  ]}
  stacking={{ type: '100%' }}
/>
```

#### Diverging area chart (AreaChart)

A stacked area chart that splits around a zero baseline, stacking positive series upward and negative ones downward.

**Also called:** diverging stacked area chart, bidirectional area chart

**Configuration:** Set `stacking={{ type: "diverging" }}`. Series order is reversed so positive and negative stacks mirror each other.

**Use when**

- Series contain both gains and losses that should stack away from zero
- Net position against zero is the message, e.g. inflows against outflows

**Do not use when**

- All values share a sign — the diverging offset then behaves as a plain stack with confusing ordering

```tsx
<AreaChart
  id="flows"
  className="w-full h-64"
  data={data}
  x={{ key: 'year' }}
  y={[
    { key: 'inflow', className: 'text-green-700' },
    { key: 'outflow', className: 'text-red-700' },
  ]}
  stacking={{ type: 'diverging' }}
/>
```

#### Fan chart (AreaChart)

An area chart that shows a central forecast or median line with nested uncertainty bands around it.

**Also called:** forecast bands, projection fan

**Configuration:** Set `bands` to an array of `{ low, high, className?, label? }`, outermost first. The central series in `y` is drawn as a line on top of the bands. Stacking is ignored.

**Use when**

- Showing a forecast, projection, or estimate with nested confidence or prediction intervals
- A median or mean line needs context from uncertainty bands (e.g. 90% and 50%)

**Do not use when**

- The bands are stacked parts of a total rather than intervals around a central series — use a plain stacked AreaChart
- There is no uncertainty interval, only a single series — use LineChart

```tsx
<AreaChart
  id="forecast-fan"
  className="w-full h-64"
  data={data}
  x={{ key: 'year' }}
  y={[{ key: 'median', className: 'text-blue-800' }]}
  bands={[
    { low: 'p05', high: 'p95', className: 'text-blue-200', label: '90%' },
    { low: 'p25', high: 'p75', className: 'text-blue-400', label: '50%' },
  ]}
/>
```

#### Surplus/deficit filled line (AreaChart)

An area chart that fills between a series and a baseline, or between two series, in one colour where the series is above and another where it is below.

**Also called:** surplus deficit chart, surplus/deficit, surplus deficit, positive negative area, positive negative area chart, difference chart

**Configuration:** Set `surplusDeficit` (baseline 0), `surplusDeficit={{ baseline: 50 }}` for a fixed baseline, or `surplusDeficit={{ baseline: { key: "plan" } }}` to compare with another series. Stacking is turned off and series are drawn at their raw values.

**Use when**

- Whether a measure is above or below zero, a target or another series is the message, e.g. profit and loss, or actual against plan
- The size and timing of surpluses and deficits over a continuous axis both matter

**Do not use when**

- Several series with gains and losses should be stacked around zero — use `stacking.type: "diverging"`
- The values are separate periods rather than a continuous trend — use BarChart with `classNameNegative`
- Several series each need their own surplus/deficit fill — overlapping fills are hard to read; use one chart per series

```tsx
<AreaChart
  id="actual-vs-plan"
  className="w-full h-64"
  data={data}
  x={{ key: 'month' }}
  y={[{ key: 'actual', className: 'text-blue-800' }]}
  surplusDeficit={{ baseline: { key: 'plan' } }}
/>
```

#### Time-scaled area chart (AreaChart)

An area chart whose x axis parses real dates rather than treating the key as a plain number.

**Also called:** time series area chart

**Configuration:** Set `x.scalingFunction: "time"` with `x.time.format`, or `x.time.isISO` for ISO strings. ISO dates are read, placed and labelled in UTC by default, so calendar days (`2025-01-31`) land on the right day in every time zone; set `x.time.utc: false` for the viewer's local time, or `x.time.utc: true` to read `x.time.format` strings in UTC.

**Use when**

- The x values are dates and the spacing between them is uneven
- Axis ticks should fall on real date boundaries

```tsx
<AreaChart
  id="daily-volume"
  className="w-full h-64"
  data={data}
  x={{ key: 'date', scalingFunction: 'time', time: { isISO: true } }}
  y={[{ key: 'volume', className: 'text-blue-500' }]}
/>
```

**Consider instead**

- [`LineChart`](#linechart) — series must be compared precisely, or there is no meaningful total
- [`BarChart`](#barchart) — the x axis is categorical rather than continuous (`stacking`)
- [`PieChart`](#piechart) — showing composition at one point in time only

### BarChart

Vertical or horizontal bars comparing one or more measures across categories, grouped side by side when several measures are passed. Set `orientation="horizontal"` for long category labels.

**Category:** `linear` · **Answers:** `comparison`, `composition`, `distribution`, `ranking` · **Storybook:** Linear/BarChart/Intro

**Also called:** bar chart, bar graph, column chart, column graph, vertical bar chart, grouped bar chart, grouped column chart, clustered column chart, clustered bar chart

**Wrapper components** (exported; same chart with props pinned)

- `ColumnChart` — `<BarChart orientation="vertical">` — **deprecated.** Will be removed in 0.4.0.
- `BarChartStacked` — `<BarChart orientation="horizontal" stacking={{ type: "normal" }}>` (Horizontal stacked bar chart)
- `ColumnChartStacked` — `<BarChart orientation="vertical" stacking={{ type: "normal" }}>` (Stacked bar chart)

Prefer `<BarChart>` with the prop set in new code. `ColumnChart` is deprecated and will be removed in 0.4.0. `BarChartStacked` and `ColumnChartStacked` remain a stable public API.

**Use when**

- Comparing a numeric measure across a modest number of categories with short labels
- Several measures need comparing within each category, side by side
- The categories are periods (years, quarters) and individual values matter more than the trend line
- Category labels are long or there are more than ~12 categories — set `orientation="horizontal"`
- Presenting a ranked list, sorted by value — set `orientation="horizontal"`
- Showing a histogram of raw continuous values — set `bin` on the category config (`x.bin` in vertical, `y.bin` in horizontal)
- Bars should grow leftward from the right edge — set `orientation="horizontal"` and `direction: "left"`

**Do not use when**

- The measures are parts of one whole and the grouped default is used — set `stacking` so the total is readable
- The x axis is continuous time with many points — use LineChart
- The bars would be nearly equal in height, making differences invisible — use LollipopChart or a dot-based chart
- Two measures should read outward from a shared centre — use SpineChart

**Data**

- `data` shape: records
- Series: ideal 1–4, min 1, max 6 — Stacked layouts take 2–8.
- Rows: ideal 2–12, max 20 — Horizontal (orientation="horizontal") holds ~25 ideal, 40 max, with long labels.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `x` | category | yes | Vertical (default): the category axis — key holding the category label, one group per row; set `bin` here for a histogram, or `scalingFunction: "time"` for dates. Horizontal: the series array — one bar per key per category. Each series entry also takes `rx` for rounded corners. |
| `y` | value | yes | Vertical (default): the series array (see `x` in horizontal). Horizontal: the category axis — key holding the category label; set `bin` here for a horizontal histogram (`x[0].bin` is still read, and `y.bin` wins). |
| `orientation` | shape | no | `"vertical"` (default: categories on `x`, series on `y`) or `"horizontal"` (categories on `y`, series on `x`). When omitted it is inferred from which of `x` or `y` is the series array, so existing `<BarChart x={[…]} y={{…}}>` still renders horizontally. |

**Required props:** `id`, `data`, `x`, `y`

```tsx
<BarChart
  id="sales-by-year"
  className="w-full h-64"
  data={data}
  x={{ key: 'year' }}
  y={[
    { key: 'macbook', className: 'fill-purple-800' },
    { key: 'iphone', className: 'fill-purple-600' },
  ]}
/>
```

#### Horizontal bar chart (BarChart)

The same bar chart with categories running down the y axis and values along x, so long category labels fit.

**Also called:** bar chart (horizontal), ranked bar chart, horizontal grouped bar chart

**Configuration:** Set `orientation="horizontal"`; categories go on `y` and the series array on `x`.

**Use when**

- Category labels are long enough that vertical bars would truncate or rotate them
- There are more categories than vertical bars can hold (roughly 12 or more)
- Presenting a ranked list, sorted by value

**Do not use when**

- The x axis is time — a horizontal bar per period breaks the reading order; keep the default orientation or use LineChart
- Labels are short and there are few categories — the vertical default is the more conventional read

```tsx
<BarChart
  id="sales-by-region"
  className="w-full h-64"
  orientation="horizontal"
  data={data}
  y={{ key: 'region' }}
  x={[{ key: 'revenue', className: 'fill-blue-500' }]}
/>
```

#### Histogram (BarChart)

Bins raw continuous values into ranges and plots how many records fall into each, showing the shape of a distribution.

**Also called:** frequency distribution, binned column chart, frequency chart

**Configuration:** Set `x={{ key: "score", bin: { count: 8 } }}` and `y={[{ key: "count" }]}`. Pass the raw rows as `data` — binning and counting happen internally. Use `bin.thresholds` for explicit edges.

**Use when**

- The data is raw measurements and the question is how they are spread, not what each one is
- Skew, spread, gaps or multiple peaks need to be visible
- Bin width should be tuned to reveal structure — adjust `bin.count`

**Do not use when**

- The x values are already categories — a histogram bins continuous data; use a plain BarChart
- Groups need comparing by their summary statistics rather than their full shape — use BoxPlot
- There are too few records for bin heights to mean anything

```tsx
<BarChart
  id="score-histogram"
  className="w-full h-64"
  data={rawRows}
  x={{ key: 'score', bin: { count: 8 }, axis: { label: 'Score' } }}
  y={[{ key: 'count', className: 'text-blue-500' }]}
/>
```

#### Horizontal histogram (BarChart)

Bins raw continuous values and draws the count per bin as horizontal bars, with bin ranges as labels down the y axis.

**Also called:** binned bar chart, horizontal frequency distribution

**Configuration:** Set `orientation="horizontal"`, `y={{ key, bin }}` and `x={[{ key: "count" }]}`. Legacy `x[0].bin` is still read; if both are set, `y.bin` wins.

**Use when**

- A distribution has many bins, which fit better stacked vertically than squeezed across
- Bin range labels are long, e.g. "10,000–20,000"

**Do not use when**

- The conventional histogram orientation is expected — use `x.bin` on the vertical default
- The x values are already categorical rather than continuous

```tsx
<BarChart
  id="score-histogram"
  className="w-full h-64"
  orientation="horizontal"
  data={rawRows}
  y={{ key: 'score', bin: { count: 8 } }}
  x={[{ key: 'count', className: 'fill-blue-500' }]}
/>
```

#### Diverging bar chart (BarChart)

Bars growing left and right of a zero baseline, with negative values styled separately to show direction of change.

**Also called:** tornado chart, bidirectional bar chart, deviation chart

**Configuration:** Supply negative values in the data, set `start`/`end` on the series to pin a symmetric axis, and style with `className` plus `classNameNegative`. The example is horizontal.

**Use when**

- Values are changes against a baseline and the sign is the message, e.g. year-on-year delta
- Gains and losses should be distinguishable at a glance by colour and direction

**Do not use when**

- All values share a sign — nothing diverges, so use a plain BarChart
- The two directions are separate measures rather than one signed measure — use SpineChart

```tsx
<BarChart
  id="yoy-change"
  className="w-full h-64"
  orientation="horizontal"
  data={data}
  x={[{
    key: 'delta',
    className: 'text-green-500',
    classNameNegative: 'text-red-500',
    start: -10,
    end: 10,
    axis: { location: 'top' },
  }]}
  y={{ key: 'year', padding: 10 }}
/>
```

#### Time-scaled column chart (BarChart)

A grouped column chart whose x axis parses real dates and spaces bars proportionally to elapsed time, rather than treating each category as an equal-width slot.

**Also called:** time series column chart, time-scaled bar chart

**Configuration:** Vertical only. Set `x.scalingFunction: "time"` with `x.time.format`, or `x.time.isISO` for ISO strings. Bar width comes from the median gap between dates (one slot per step); `x.time.barWidth` (positive pixels) overrides it but is capped at one slot, so it can narrow bars but never widen them past their slot. ISO dates are read, placed and labelled in UTC by default, so calendar days (`2025-01-31`) land on the right day in every time zone; set `x.time.utc: false` for the viewer's local time, or `x.time.utc: true` to read `x.time.format` strings in UTC. Pinned `x.start`/`x.end` (epoch ms) get no edge padding, so a bar dated exactly on a pinned end is centred on the plot edge and overhangs it by half a bar; to keep edge marks inside, pin half a step outside the data (e.g. `start: Date.UTC(2025, 0, 1) - 12 * 3600_000` for daily data starting 1 Jan 2025).

**Use when**

- The x values are real dates and spacing between bars should be proportional to elapsed time, not category index
- Some periods are missing and the gap should read as whitespace rather than being silently collapsed
- Axis ticks should fall on real date boundaries

**Do not use when**

- Cadence is highly irregular (e.g. mixed daily and monthly points) — width comes from the median gap, so dates closer together than that get overlapping bars; set a smaller `x.time.barWidth` (capped at one slot, so it can only narrow bars) or use LineChart instead
- The categories are ordinal labels rather than true dates, e.g. "Q1"/"Q2" — use a plain BarChart
- A horizontal time axis — `y.scalingFunction: "time"` is ignored; time scaling is vertical only

```tsx
<BarChart
  id="daily-signups"
  className="w-full h-64"
  data={data}
  x={{ key: 'date', scalingFunction: 'time', time: { isISO: true, utc: true } }}
  y={[{ key: 'signups', className: 'fill-purple-600' }]}
/>
```

#### Stacked bar chart (BarChart)

Vertical bars where each measure stacks on the previous one, showing the total per category and its composition.

**Also called:** stacked column chart, stacked bar chart (vertical)

**Configuration:** Set `stacking={{ type: 'normal' }}`. Segments stack from 0 in series order; negative values stack below 0. `ColumnChartStacked` is this form as a wrapper.

**Use when**

- The total per category matters as much as its breakdown
- Segments are genuinely parts of one whole, not independent measures

**Do not use when**

- Individual segments need precise comparison across categories — only the first segment shares a baseline; use the grouped default

```tsx
<BarChart
  id="revenue-split"
  className="w-full h-64"
  data={data}
  stacking={{ type: 'normal' }}
  x={{ key: 'year' }}
  y={[
    { key: 'macbook', className: 'fill-purple-800' },
    { key: 'iphone', className: 'fill-purple-600' },
  ]}
/>
```

#### Horizontal stacked bar chart (BarChart)

Horizontal bars where measures stack end to end, for long category labels.

**Also called:** stacked bar chart (horizontal)

**Configuration:** Set `orientation="horizontal"` and `stacking={{ type: 'normal' }}`; categories go on `y`, the series array on `x`. `BarChartStacked` is this form as a wrapper.

**Use when**

- Composition needs comparing across categories whose labels are long

```tsx
<BarChart
  id="revenue-by-region"
  className="w-full h-64"
  data={data}
  orientation="horizontal"
  stacking={{ type: 'normal' }}
  y={{ key: 'year' }}
  x={[
    { key: 'macbook', className: 'fill-purple-800' },
    { key: 'iphone', className: 'fill-purple-600' },
  ]}
/>
```

#### 100% stacked bar chart (BarChart)

Every bar fills the axis and each segment shows its share of the row total.

**Also called:** percentage bar chart, percentage column chart, 100% stacked column chart

**Configuration:** Set `stacking={{ type: '100%' }}`. The axis is [0, 1] with `.0%` ticks (`tickFormat` overrides it); negative values count as 0; pinned `start`/`end` are ignored. Tooltips and labels show the share.

**Use when**

- Composition (shares) is compared across categories and totals do not matter

**Do not use when**

- Absolute totals matter — use `stacking={{ type: 'normal' }}` or show the total separately

```tsx
<BarChart
  id="share-split"
  className="w-full h-64"
  data={data}
  stacking={{ type: '100%' }}
  x={{ key: 'year' }}
  y={[
    { key: 'macbook', className: 'fill-purple-800' },
    { key: 'iphone', className: 'fill-purple-600' },
  ]}
/>
```

#### Diverging stacked bar chart (BarChart)

Survey or sentiment responses split around 0: the negative answers extend one way and the positive answers the other.

**Also called:** likert chart, likert scale chart, diverging stacked column chart

**Configuration:** Set `stacking={{ type: 'diverging', negative: ['strongly_disagree', 'disagree'], neutral: 'neutral' }}`. List series in scale order; the last `negative` key and the first positive key touch 0; `neutral` is split across 0; `percent: true` normalises each row to 100%. The example is horizontal. Use a diverging palette (RdBu, BrBG) with grey for neutral.

**Use when**

- Showing agreement scales (Likert) or positive versus negative sentiment per category

```tsx
<BarChart
  id="survey"
  className="w-full h-64"
  data={data}
  orientation="horizontal"
  stacking={{ type: 'diverging', negative: ['disagree'], neutral: 'neutral', percent: true }}
  y={{ key: 'question' }}
  x={[
    { key: 'disagree', className: 'fill-red-600' },
    { key: 'neutral', className: 'fill-gray-400' },
    { key: 'agree', className: 'fill-blue-600' },
  ]}
/>
```

#### Waterfall chart (BarChart)

Each series is a step of a running total, so gains and losses read as floating bars.

**Also called:** waterfall, bridge chart, cascade chart, flying bricks chart

**Configuration:** Set `waterfall` (or `waterfall={{ padding: 4 }}` to narrow the steps). Each series becomes its own step within the category, starting where the previous one ended. `waterfall` wins over `stacking`.

**Use when**

- Showing a walk of running gains and losses to a total

```tsx
<BarChart
  id="revenue-bridge"
  className="w-full h-64"
  data={data}
  waterfall
  x={{ key: 'year' }}
  y={[
    { key: 'macbook', className: 'fill-purple-800' },
    { key: 'iphone', className: 'fill-purple-600' },
  ]}
/>
```

#### Horizontal waterfall chart (BarChart)

A waterfall with the steps running left to right, for long category labels.

**Also called:** horizontal bridge chart, horizontal cascade chart

**Configuration:** Set `orientation="horizontal"` and `waterfall`; categories go on `y`, the series array on `x`.

**Use when**

- A waterfall whose category labels are long

```tsx
<BarChart
  id="profit-walk"
  className="w-full h-64"
  data={data}
  orientation="horizontal"
  waterfall
  y={{ key: 'year' }}
  x={[
    { key: 'macbook', className: 'fill-purple-800' },
    { key: 'iphone', className: 'fill-purple-600' },
  ]}
/>
```

#### Time-scaled stacked column chart (BarChart)

Stacked columns on a real date axis, spaced by elapsed time.

**Also called:** time series stacked column chart

**Configuration:** Vertical only. Set `stacking={{ type: 'normal' }}` and `x.scalingFunction: "time"` with `x.time.format` or `x.time.isISO`; bar width follows the median gap between dates, as for the time-scaled column chart.

**Use when**

- Composition per dated period, where gaps between periods should show

```tsx
<BarChart
  id="daily-revenue-split"
  className="w-full h-64"
  data={data}
  stacking={{ type: 'normal' }}
  x={{ key: 'date', scalingFunction: 'time', time: { isISO: true, utc: true } }}
  y={[
    { key: 'macbook', className: 'fill-purple-800' },
    { key: 'iphone', className: 'fill-purple-600' },
  ]}
/>
```

**Options**

- **Data labels** — Pass `dataLabel={{ className: "fill-white text-xs" }}` to print values on the bars, or `dataLabel.text` to override the text.
- **Right-to-left** — Set `orientation="horizontal"` and `direction="left"` to anchor bars at the right edge.
- **Reference lines** — Pass `referenceLines={[{ y: 50, className: "stroke-red-500" }]}` in vertical, or `{ x: 50 }` in horizontal. A line at 0 is drawn.
- **Whole numbers** — Set `wholeNumbers` to force integer ticks on the value axis.
- **Rounded corners** — Set `rx` on a series, e.g. `y={[{ key: "revenue", rx: 3 }]}`.
- **Tick format** — Pass `tickFormat` as a d3-format specifier for value-axis ticks.

**Consider instead**

- [`LollipopChart`](#lollipopchart) — bars look heavy and the value point is the focus
- [`SpineChart`](#spinechart) — two opposing measures per category
- [`LineChart`](#linechart) — the axis is continuous time with many points
- [`BoxPlot`](#boxplot) — groups should be compared by summary statistics rather than the full distribution
- [`Bars + line`](#bars-line) — a line should be overlaid on the bars, e.g. a rate against a volume

### LineChart

Plots one or more numeric series against a shared ordered or time axis to show how values move.

**Category:** `linear` · **Answers:** `trend`, `ranking` · **Storybook:** Linear/LineChart/Intro

**Also called:** line graph, multi-line chart, trend line chart

**Use when**

- The x axis is time or another continuous ordered dimension and the shape of the movement is the point
- Several series must be compared against each other over the same axis
- Two measures on different scales need separate left and right axes (set `axis.location: "right"` on the second series)
- Gaps in the data should break the line — missing keys are skipped rather than zeroed

**Do not use when**

- The x axis is categorical with no inherent order — use BarChart, since a line implies continuity that is not there
- The split of a total matters as much as the trend — use AreaChart
- There are only two or three points per series — use BarChart, where individual values are easier to read
- The data is discrete events or durations rather than a measured value — use TimeLineChart

**Data**

- `data` shape: records
- Series: ideal 1–5, min 1, max 8 — Beyond ~8 lines the chart becomes a hairball; use SparklineChart instead.
- Rows: ideal 5–200, min 2, max 1000

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `x` | temporal | yes | Single key for the shared axis. Set `scalingFunction: "time"` with `time.format` for dates; otherwise treated as linear. |
| `y` | series | yes | Array of series configs, one per line. Each takes `className`, `curve`, `symbol` and an optional `axis.location: "right"` for a second scale. |

**Required props:** `id`, `data`, `x`, `y`

```tsx
<LineChart
  id="revenue-trend"
  className="w-full h-64"
  data={data}
  x={{ key: 'month' }}
  y={[
    { key: 'revenue', className: 'text-blue-500' },
    { key: 'forecast', className: 'text-gray-400', curve: 'step' },
  ]}
/>
```

#### Bump chart (LineChart)

Plots rank rather than value over time, so lines cross when entities overtake one another.

**Also called:** rank chart, ranking chart, bump plot, rank over time

**Configuration:** Convert values to ranks with `utils.convertToRanks(data, y, x)` — it takes the same `y` array and `x` object you pass to the chart — then set `curve: "bumpX"` and `label: { show: true }` on each series, and `reverse` so rank 1 sits at the top.

**Use when**

- Changes in ordering are the story, not the size of the underlying values
- Entities are closely bunched, so a value chart would be an unreadable tangle
- Overtaking events should be visible as line crossings

**Do not use when**

- The size of the gap between entities matters — ranking discards magnitude entirely; use a plain LineChart
- There are too many entities for the crossings to be followable

```tsx
import { utils } from '@headless-charts/react';

const x = { key: 'year' };
const y = [
  { key: 'macbook', curve: 'bumpX', label: { show: true } },
  { key: 'iphone', curve: 'bumpX', label: { show: true } },
];

<LineChart
  id="rank-over-time"
  className="w-full h-64"
  data={utils.convertToRanks(data, y, x)}
  x={x}
  y={y}
  reverse
  yLeftLabel="rank"
/>
```

#### Step chart (LineChart)

Joins points with horizontal and vertical segments rather than diagonals, showing a value that holds constant then jumps.

**Also called:** step line chart, staircase chart

**Configuration:** Set `curve: "step"` on each series.

**Use when**

- The value genuinely holds constant between readings, e.g. a price or a rate that changes at discrete moments
- Interpolating between points would imply change that did not happen

**Do not use when**

- The underlying quantity varies continuously — a step then misrepresents it; use the default line

```tsx
<LineChart
  id="rate-changes"
  className="w-full h-64"
  data={data}
  x={{ key: 'date' }}
  y={[{ key: 'rate', curve: 'step', className: 'text-blue-500' }]}
/>
```

#### Dual-axis line chart (LineChart)

Plots two series against independent left and right scales so measures in different units can share one plot.

**Also called:** two axis chart, secondary axis chart

**Configuration:** Give the second series `axis: { location: "right" }` and widen `margin.right`. Label the scales with `yLeftLabel` and `yRightLabel`.

**Use when**

- Two related measures use different units or magnitudes, e.g. revenue and conversion rate
- The correlation in shape between the two is the point

**Do not use when**

- The two scales could be made comparable — independent axes let any two series be made to look correlated by choosing scales
- More than two measures are involved; a third scale is unreadable

```tsx
<LineChart
  id="revenue-vs-rate"
  className="w-full h-64"
  data={data}
  margin={{ right: 40 }}
  yLeftLabel="Revenue"
  yRightLabel="Conversion"
  x={{ key: 'month' }}
  y={[
    { key: 'revenue', className: 'text-green-500' },
    { key: 'conversion', className: 'text-blue-500', axis: { location: 'right' } },
  ]}
/>
```

#### Time-scaled line chart (LineChart)

A line chart whose x axis parses real dates rather than treating the key as a plain number.

**Also called:** time series chart, time series line chart

**Configuration:** Set `x.scalingFunction: "time"` and `x.time.format` (or `x.time.isISO`) to parse date strings. ISO dates are read, placed and labelled in UTC by default, so calendar days (`2025-01-31`) land on the right day in every time zone; set `x.time.utc: false` for the viewer's local time, or `x.time.utc: true` to read `x.time.format` strings in UTC.

**Use when**

- The x values are dates and the gaps between them are uneven
- Ticks should land on real date boundaries rather than arbitrary numbers

```tsx
<LineChart
  id="daily-signups"
  className="w-full h-64"
  data={data}
  x={{ key: 'date', scalingFunction: 'time', time: { isISO: true } }}
  y={[{ key: 'signups', className: 'text-blue-500' }]}
/>
```

**Options**

- **Curved lines** — Set `curve: "rounded"` for Catmull-Rom smoothing, or `"line"` for plain straight segments.
- **Reference lines** — Pass `referenceLines={[{ yLeft: 100, className: "stroke-red-500" }]}`.

**Consider instead**

- [`AreaChart`](#areachart) — volume under the curve or composition of a total matters
- [`BarChart`](#barchart) — few discrete periods, individual values matter more than the trend
- [`TimeLineChart`](#timelinechart) — plotting events and durations rather than a continuous measure
- [`ScatterPlot`](#scatterplot) — the x axis is a measure rather than time, and points should not be joined
- [`SparklineChart`](#sparklinechart) — more than ~8 series would overplot; one comparable row per series
- [`Bars + line`](#bars-line) — one series is a volume or count that should be drawn as bars, not a second line

### LollipopChart

Vertical stems ending in a symbol, marking one value per category with far less ink than a bar or column. Set `orientation="horizontal"` for long category labels.

**Category:** `linear` · **Answers:** `comparison`, `ranking` · **Storybook:** Linear/LollipopChart/Intro

**Also called:** lollipop chart, lollipop, lollipop plot, stem plot, stem and dot chart, vertical lollipop chart

**Wrapper components** (exported; same chart with props pinned)

- `LollipopHChart` — `<LollipopChart orientation="horizontal">` (Horizontal lollipop chart) — **deprecated.** Will be removed in 0.4.0. Accepts the props it always has, and draws in over 1 s unless `drawing` is given.
- `LollipopVChart` — `<LollipopChart orientation="vertical">` — **deprecated.** Will be removed in 0.4.0. Accepts the props it always has, and draws in over 1 s unless `drawing` is given.

Prefer `<LollipopChart>` with the prop set in new code. `LollipopHChart` and `LollipopVChart` are deprecated and will be removed in 0.4.0.

**Use when**

- A bar or column chart would look heavy but the value point should stay visible
- The exact value point matters more than the magnitude-as-area a bar implies
- Category labels are long or there are many categories — set `orientation="horizontal"`

**Do not use when**

- Several measures need comparing per category — a lollipop carries one value; use BarChart
- The magnitude should read as accumulated quantity — bars encode that better
- The axis is dense continuous time and the trend matters more than individual values — use LineChart; for a modest number of dated values use the time-scaled variant (`x.scalingFunction: "time"`)
- Values cluster far from zero and only their differences matter — a zero-based stem hides them; use RangePlot/ScatterPlot or pin `start`

**Data**

- `data` shape: records
- Series: min 1, max 1 — One value per category; use BarChart for multiple measures.
- Rows: ideal 5–20, max 30 — Horizontal (orientation="horizontal") holds ~30 ideal, 50 max, with long labels.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `x` | category | yes | Vertical (default): the category axis — key holding the category label, or dates when `scalingFunction: "time"`. Horizontal: the value axis — a single numeric key; set `start`/`end` to pin the domain. |
| `y` | value | yes | Vertical (default): the value axis — a single numeric key; set `start`/`end` to pin the domain. Horizontal: the category axis (see `x`). |
| `orientation` | shape | no | `"vertical"` (default: categories on `x`, values on `y`) or `"horizontal"` (categories on `y`, values on `x`). When omitted the chart is always vertical; the configs never show an orientation. |
| `shape` | shape | no | Symbol at the end of each stem: circle (default), diamond, triangle, square, cross, star or wye. |

**Required props:** `id`, `data`, `x`, `y`

```tsx
<LollipopChart
  id="readings-by-name"
  className="w-full h-64"
  data={data}
  x={{ key: 'name', axis: { location: 'bottom' } }}
  y={{ key: 'reading', start: 0, axis: { location: 'left' } }}
/>
```

#### Horizontal lollipop chart (LollipopChart)

The same lollipop chart with categories running down the y axis and values along x, so long category labels fit.

**Also called:** lollipop chart (horizontal), horizontal stem plot, ranked lollipop chart

**Configuration:** Set `orientation="horizontal"`; categories go on `y` and values on `x`. `LollipopHChart` is a deprecated alias for this form.

**Use when**

- Category labels are long
- There are many categories
- A ranked list is being shown

**Do not use when**

- The axis is time — time scaling is vertical only; use LineChart or the vertical time-scaled variant

```tsx
<LollipopChart
  id="scores-by-team"
  className="w-full h-64"
  orientation="horizontal"
  data={data}
  y={{ key: 'name' }}
  x={{ key: 'value', start: 0 }}
/>
```

#### Time-scaled lollipop chart (LollipopChart)

A vertical lollipop chart whose x axis parses real dates and positions each stem proportionally to elapsed time, rather than as an equal-width slot.

**Also called:** time series lollipop chart

**Configuration:** Set `x.scalingFunction: "time"` with `x.time.format`, or `x.time.isISO` for ISO strings. There is no bar width to derive — `x.time.barWidth` is not used by this chart. ISO dates are read, placed and labelled in UTC by default, so calendar days (`2025-01-31`) land on the right day in every time zone; set `x.time.utc: false` for the viewer's local time, or `x.time.utc: true` to read `x.time.format` strings in UTC.

**Use when**

- Values are one-per-date and spacing between stems should be proportional to elapsed time
- Category labels are dates rather than names

**Do not use when**

- Multiple rows can share the exact same date — their stems are drawn at the same x and overlap; aggregate to one row per date first (a time-scaled BarChart overlaps the same way)
- The axis is continuous time with many points and the trend matters more than individual values — use LineChart

```tsx
<LollipopChart
  id="weekly-readings"
  className="w-full h-64"
  data={data}
  x={{ key: 'date', scalingFunction: 'time', time: { isISO: true, utc: true } }}
  y={{ key: 'reading', start: 0 }}
/>
```

**Options**

- **Custom symbol** — Pass `shape="diamond"` (or star, triangle, square, cross, wye). The default is `circle`.
- **Styling** — Use `classNames.points` for stems and symbols together, `classNames.lines` for stems only, and `classNames.symbols` for symbols only.
- **Fixed value range** — Set `start` and `end` on the value config (`y` when vertical, `x` when horizontal) to pin the domain. Pin `start` to leave zero out deliberately.

**Consider instead**

- [`BarChart`](#barchart) — multiple measures per category, or magnitude should read as area
- [`RangePlot`](#rangeplot) — each category has an interval rather than a single value
- [`ScatterPlot`](#scatterplot) — both axes are numeric rather than one being categorical
- [`LineChart`](#linechart) — the axis is dense continuous time and the trend matters more than individual values

### SparklineChart

One small axis-free line per series, stacked as equal-height rows on one shared y scale, so trends and relative levels compare across many series.

**Category:** `linear` · **Answers:** `trend`, `comparison` · **Storybook:** Linear/SparklineChart/Intro

**Also called:** sparkline, sparklines, sparkline chart, tufte sparkline, word-sized line chart

**Use when**

- Many series (beyond ~8) whose trends should be compared without overplotting
- A compact trend summary per series, where shape and relative level matter more than exact values
- Dashboard rows of KPIs on a common scale

**Do not use when**

- Exact values or axis reading matter — use LineChart
- Series are on different units or scales, so a shared y would flatten some — use separate SparklineCharts or LineChart
- There are only one or two series — use LineChart

**Data**

- `data` shape: records
- Series: ideal 3–20, min 1, max 50 — Rows shrink as series are added; past ~30 they may be under 10px tall.
- Rows: ideal 10–200, max 1000

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `x` | temporal | yes | Single key for the shared ordered axis (temporal or ordinal). Set `scalingFunction: "time"` with `time.isISO` or `time.format` for dates; numbers use a linear scale, anything else a point scale in data order. |
| `y` | series | yes | Array of quantitative series, one row each, top to bottom. All rows share one y domain (min..max, not niced, zero not forced); pin it with the top-level `domain`. |
| `y[].className` | color | no | Row class for the line and its dots (`text-*` / `stroke-*`). Nothing is coloured by default. |

**Required props:** `id`, `data`, `x`, `y`

```tsx
<SparklineChart
  id="kpis"
  className="w-64 h-48"
  data={data}
  x={{ key: 'date', scalingFunction: 'time', time: { isISO: true } }}
  y={[
    { key: 'revenue', label: 'Revenue', className: 'text-blue-500' },
    { key: 'users', label: 'Users', className: 'text-emerald-500' },
  ]}
  margin={{ left: 64, right: 40, top: 4, bottom: 4 }}
  markers={{ last: true, min: { className: 'text-red-500' }, max: { className: 'text-blue-700' } }}
  labels={{ name: true, last: true }}
/>
```

**Options**

- **End, min and max markers** — Set `markers.last`, `markers.min` and/or `markers.max` to `true` or `{ className }`; min/max mark the first occurrence.
- **Name and last-value labels** — Set `labels.name` and/or `labels.last` (with an optional `format`), and widen `margin.left` / `margin.right` to fit them; the chart does not measure text.
- **Time x** — Set `x.scalingFunction: "time"` with `x.time.isISO` or `x.time.format`; ISO dates are read in UTC unless `x.time.utc: false`.
- **Pinned domain** — Set `domain.start` / `domain.end` to pin the shared y domain; values outside are clipped to their row.

**Consider instead**

- [`LineChart`](#linechart) — axes and exact reading matter, with few series
- [`AreaChart`](#areachart) — cumulative magnitude under the line matters

### SpineChart

Bars growing outward in both directions from a shared centre axis, comparing opposing measures per category.

**Category:** `linear` · **Answers:** `comparison`, `composition` · **Storybook:** Linear/SpineChart

**Also called:** population pyramid, age-sex pyramid, butterfly chart, back-to-back bar chart

**Use when**

- Two groups are being contrasted on the same measure, e.g. a population pyramid by sex or this year against last
- The symmetry of the split is itself the message
- Categories share a scale and both sides should be read against the same axis

**Do not use when**

- There is no natural opposition between the measures — the mirrored layout implies one; use BarChart
- More than a few measures per side are needed — the spine gets crowded; use BarChart grouped
- The measures are parts of one whole rather than two sides — use BarChart with `stacking`

**Data**

- `data` shape: records
- Series: ideal 2–4, min 2, max 6
- Rows: ideal 3–20, max 30

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `y` | category | yes | Single key for the category label. Set `axis.location: "middle"` to put labels on the spine itself, or "left"/"right" to move them aside. |
| `x` | series | yes | Array of numeric keys, each with `direction: "left" | "right"` deciding which side of the spine it grows toward. |

**Required props:** `id`, `data`, `x`, `y`

```tsx
<SpineChart
  id="population-pyramid"
  className="w-full h-64"
  data={data}
  y={{ key: 'ageGroup', axis: { location: 'middle' } }}
  x={[
    { key: 'male', direction: 'left', className: 'fill-blue-700' },
    { key: 'female', direction: 'right', className: 'fill-pink-500' },
  ]}
/>
```

**Options**

- **Labels aside** — Set `y.axis.location` to "left" or "right" to move category labels off the spine.
- **Centre gap** — Use `margin.middle` to widen the gap between the two sides.
- **Axis on top** — Set `xAxis="top"` to move the value axis above the plot.

**Consider instead**

- [`BarChart`](#barchart) — the measures are not naturally opposed
- [`BarChart`](#barchart) — the measures are parts of one whole (`stacking`)
- [`CometPlot`](#cometplot) — showing movement between two states rather than two independent measures

### TimeLineChart

Places discrete events and durations on a shared time axis, one lane per category.

**Category:** `linear` · **Answers:** `schedule`, `trend` · **Storybook:** Linear/TimeLineChart/Intro

**Also called:** timeline, event plot, activity timeline

**Use when**

- The data is events with timestamps rather than a measured value sampled over time
- Durations need to be visible as spans — pass both `startKey` and `endKey`
- Activity should be compared across lanes, e.g. calls per line, jobs per worker
- Building a Gantt-style view of overlapping work

**Do not use when**

- A continuous quantity is being tracked over time — use LineChart or AreaChart
- Only counts per period matter, not individual events — aggregate and use BarChart
- There is no time dimension at all — this chart has no meaning without one

**Data**

- `data` shape: records
- Rows: ideal 1–30, max 60 — One lane per distinct y value.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `y` | category | no | Key whose values become the lanes (rows) of the timeline. |
| `events.startKey` | temporal | yes | Key holding the event start. Set `events.isTime` when the values are dates. |
| `events.endKey` | temporal | no | Key holding the event end. Omit for point events rather than spans. |
| `events.shapeKey` | shape | no | Key selecting the mark per event via `shapeMapping` — circle, rect or line. |

**Required props:** `id`, `data`, `events`

```tsx
<TimeLineChart
  id="call-timeline"
  className="w-full h-64"
  data={data}
  y={{ key: 'agent' }}
  events={{
    startKey: 'callStartTime',
    endKey: 'callEndTime',
    isTime: true,
  }}
/>
```

#### Gantt chart (TimeLineChart)

Draws each row’s work as a horizontal bar spanning its start and end dates, one lane per resource or task.

**Also called:** gantt, schedule chart, project timeline, swimlane chart

**Configuration:** Pass both `events.startKey` and `events.endKey` with `events.isTime: true`, and set `y` to the lane key. Spans render as rects; overlapping work in a lane is visible as stacked bars.

**Use when**

- Work has a start and an end and the overlap between items is the question
- Scheduling, capacity or utilisation needs to be read per lane
- Durations differ enough that their relative length carries meaning

**Do not use when**

- Items are instants rather than spans — omit `endKey` for a point-event timeline instead
- Dependencies between tasks are the real subject; this chart draws no links between bars

```tsx
<TimeLineChart
  id="project-gantt"
  className="w-full h-64"
  data={tasks}
  y={{ key: 'owner' }}
  events={{
    startKey: 'start',
    endKey: 'end',
    isTime: true,
    classNameKey: 'status',
    classNameMapping: { done: 'fill-green-500', active: 'fill-blue-500' },
  }}
/>
```

**Options**

- **Point events** — Omit `events.endKey` and set `events.sizeKey` to size circular markers.
- **Mixed marks** — Set `events.shapeKey` with `events.shapeMapping` to draw circle, rect or line per event type.
- **Colour by type** — Set `events.classNameKey` with `events.classNameMapping`.

**Consider instead**

- [`LineChart`](#linechart) — tracking a measured value over time rather than discrete events
- [`BarChart`](#barchart) — event counts per period are enough
- [`RangePlot`](#rangeplot) — intervals are numeric ranges rather than moments in time
- [`AreaChart`](#areachart) — a continuous quantity is being tracked over time

### BeeswarmChart

One non-overlapping dot per raw value in each group, packed along the category band so every observation stays visible.

**Category:** `distribution` · **Answers:** `distribution` · **Storybook:** Distribution/BeeswarmChart/Intro

**Also called:** beeswarm, dot strip, swarm plot

**Use when**

- Every raw observation should stay visible as a non-overlapping dot, packed by group
- The audience should see clustering, gaps and outliers in the raw values, not only a summary
- Sample sizes are modest enough that individual dots can be told apart
- Group labels are long or groups should run top → bottom — set `orientation="horizontal"`

**Do not use when**

- Only the median and quartiles matter — use BoxPlot
- The full density shape (peaks, skew, multimodality) matters more than individual points, and each group has enough samples — use ViolinChart
- Both axes are continuous measures — use ScatterPlot
- There are so many points that a packed swarm would overflow the band or become unreadable — use ViolinChart, or BarChart with `x.bin`
- A barcode / strip plot (dots or ticks on the value axis with no packing) is what is needed — not this component

**Data**

- `data` shape: records
- Rows: ideal 8–200, max 2000 — Per group. Past a few hundred points in one group the swarm may exceed the band and later dots are clamped (and may overlap) at the edge.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `category` | category | yes | Grouping key; one swarm per distinct value, in first-appearance order (or `category.order`). |
| `value` | quantitative | yes | Raw sample key, one row per observation. Non-finite values and sparse-array holes are skipped. |
| `label` | label | no | Optional key shown in the default tooltip when the cell is non-empty. |
| `classNameMap` | color | no | Optional class per group. Colour names the group; position is the value. |

**Required props:** `id`, `data`, `category`, `value`

```tsx
<BeeswarmChart
  id="salaries"
  className="w-full h-80"
  data={data}
  category={{ key: 'dept', axis: { label: 'Department' } }}
  value={{ key: 'salary', className: 'fill-slate-400 stroke-slate-600', axis: { label: 'Salary' } }}
  classNameMap={{ Eng: 'fill-sky-400', Sales: 'fill-amber-400', Ops: 'fill-emerald-400' }}
  label={{ key: 'name' }}
  tooltip={{}}
  title="Salary by department"
/>
```

**Options**

- **Horizontal** — Set `orientation="horizontal"` to run groups top → bottom.
- **Radius and gap** — Set `radius` (default 4) and `gap` (default 1) in pixels. Centres stay at least `2 * radius + gap` apart within a group, then offsets are clamped to the category band.

**Consider instead**

- [`ViolinChart`](#violinchart) — the full density shape matters more than individual points
- [`BoxPlot`](#boxplot) — only the five-number summary matters, with orientation="horizontal" for long labels
- [`ScatterPlot`](#scatterplot) — both axes are continuous, or a second numeric dimension should stay visible

### ParallelCoordinatesChart

One axis per measure, each with its own scale, and one line per record across them, showing clusters, trade-offs and outliers across many measures.

**Category:** `distribution` · **Answers:** `profile`, `correlation`, `distribution` · **Storybook:** Distribution/ParallelCoordinatesChart/Intro

**Also called:** parallel coordinates, parallel coordinates plot, parallel coordinates chart, parallel coordinate plot, parallel plot, parallel axes

**Use when**

- Many records need comparing across 3–12 measures with different units
- Clusters or trade-offs (crossing lines between adjacent axes) are the pattern to find
- Records should be filtered interactively by ranges on several measures — set `brushing`

**Do not use when**

- A few entities on one shared scale — use RadarChart
- Only two measures — use ScatterPlot
- One measure's distribution per group — use BoxPlot or ViolinChart
- Colour is wanted to encode a value — the axes already encode values; colour names categories only
- The audience needs exact values — use a table

**Data**

- `data` shape: records
- Series: ideal 3–8, max 12 — Dimensions (axes). Past ~12 axes the spacing gets too tight to read crossings.
- Rows: ideal 10–500, max 5000 — Records (lines). Stroke opacity drops automatically past 50 lines, floored at 0.1.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `dimensions` | quantitative | yes | Ordered list of keys (or per-axis configs) — at least 2. Each gets its own axis and independent scale; numeric by default, categorical when values are strings. |
| `label` | label | no | Record identity shown first in the tooltip, e.g. `{ key: "model" }`. |
| `color.key` | color | no | Categorical field mapped to line classes via `color.classNameMap`. Colour names a category, never a magnitude. |

**Required props:** `id`, `data`, `dimensions`

```tsx
const [selected, setSelected] = React.useState<number[]>([]);
<ParallelCoordinatesChart
  id="cars"
  className="w-full h-96"
  data={data}
  label={{ key: 'model' }}
  dimensions={[
    'mpg',
    { key: 'hp', label: 'Horsepower' },
    { key: 'weight', format: (v) => `${v} kg` },
    { key: 'origin', type: 'point', order: ['US', 'EU', 'JP'] },
  ]}
  color={{ key: 'origin', classNameMap: { US: 'stroke-slate-600', EU: 'stroke-sky-600', JP: 'stroke-amber-600' } }}
  line={{ className: 'stroke-slate-400' }}
  brushing={{ onChange: (s) => setSelected(s.indices) }}
  tooltip={{ className: 'bg-white text-xs p-2 shadow' }}
  title="Cars by economy, power and weight"
/>
```

**Options**

- **Brushing** — Set `brushing` (or `{ onChange, className }`) for a 1-D brush per axis; filtering is AND across axes, unselected lines get `data-filtered="true"`, and `onChange` fires on brush end and clear.
- **Colour by category** — Set `color={{ key, classNameMap }}`; a lookup miss falls back to `line.className`.
- **Gaps vs dropping missing values** — `missing: "gap"` (default) breaks a line around a missing value and draws an isolated value as a dot; `missing: "drop"` removes any record with a missing value.
- **Horizontal orientation** — Set `orientation: "horizontal"` for horizontal axes stacked top to bottom.
- **Bump curve** — Set `line.curve: "bump"` for smooth lines that still cross each axis at its value.
- **Reversed axis** — Set `reverse: true` on a dimension to put high values at the bottom (or left).
- **Categorical (point) axes** — String values are inferred as a point axis; set `type: "point"` and `order` to fix the category order.

**Consider instead**

- [`RadarChart`](#radarchart) — a few entities compared on one shared scale
- [`ScatterPlot`](#scatterplot) — only two measures are being related
- [`BoxPlot`](#boxplot) — one measure's distribution per group
- [`ViolinChart`](#violinchart) — one measure's distribution per group, as a density

### PieChart

Divides a circle into slices sized by value, showing how much each category contributes to one whole.

**Category:** `distribution` · **Answers:** `composition` · **Storybook:** Distribution/PieChart/Intro

**Also called:** circle chart, part-to-whole chart

**Use when**

- The values are parts of a single whole and sum to something meaningful
- There are roughly six or fewer categories
- The rough share of one or two dominant slices is the message, not precise comparison
- A seating or parliament metaphor fits — set `startAngle`/`endAngle` for a semicircle

**Do not use when**

- Slices need precise comparison — angles are read far less accurately than lengths; use BarChart
- The values do not sum to a meaningful whole, e.g. independent metrics or averages
- Composition must be compared across categories or over time — use BarChart with `stacking` or AreaChart
- Any value is negative — a slice cannot represent it

**Data**

- `data` shape: records
- Rows: ideal 2–6, max 8 — Beyond ~8 slices, angles stop being distinguishable.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `nameKey` | category | yes | Key holding the slice label. |
| `valueKey` | quantitative | yes | Key holding the slice size. Values are summed to form the whole. |
| `classNameMap` | color | no | Maps each name value to a fill class; nothing is coloured by default. |

**Required props:** `id`, `data`, `nameKey`, `valueKey`

```tsx
<PieChart
  id="revenue-share"
  className="w-full h-64"
  data={data}
  nameKey="product"
  valueKey="revenue"
  classNameMap={{ macbook: 'fill-purple-300', iphone: 'fill-purple-800' }}
/>
```

#### Donut chart (PieChart)

A pie chart with a hollow centre, which reads share by arc length rather than by wedge area and frees the middle for a total.

**Also called:** doughnut chart, ring chart

**Configuration:** Set `innerRadius` above 0. Values are a fraction of `outerRadius`, so `innerRadius={0.5}` hollows half the radius.

**Use when**

- The same part-to-whole story as a pie, but the centre should carry a headline figure or label
- Slices are thin and the reduced centre clutter helps

**Do not use when**

- Precise comparison is needed — a donut is no more accurate than a pie; use BarChart
- There are many slices, which a donut makes harder to read rather than easier

```tsx
<PieChart
  id="revenue-donut"
  className="w-full h-64"
  data={data}
  nameKey="product"
  valueKey="revenue"
  innerRadius={0.5}
  cornerRadius={4}
  paddingAngle={2}
/>
```

#### Semicircle chart (PieChart)

A pie swept through 180° rather than 360°, echoing a parliamentary seating plan.

**Also called:** half donut chart, parliament chart, hemicycle chart, seat chart, gauge donut

**Configuration:** Set `startAngle={-90}` and `endAngle={90}`. Combine with `innerRadius` for a half donut.

**Use when**

- Showing seat shares, poll results or any split with a parliamentary metaphor
- The chart must sit in a wide, short space where a full circle would not fit

**Do not use when**

- There is no seating or directional metaphor — the half circle then just halves the resolution for no reason

```tsx
<PieChart
  id="seat-share"
  className="w-full h-64"
  data={data}
  nameKey="party"
  valueKey="seats"
  startAngle={-90}
  endAngle={90}
/>
```

**Options**

- **Rounded slices** — Set `cornerRadius` and `paddingAngle` to separate and round the slices.
- **Unsorted** — Set `sort={false}` to keep data order instead of sorting by value descending.

**Consider instead**

- [`BarChart`](#barchart) — composition compared across several categories or periods (`stacking`)
- [`BarChart`](#barchart) — slices need precise comparison
- [`WaffleChart`](#wafflechart) — part-to-whole shown as countable cells rather than angles
- [`AreaChart`](#areachart) — composition compared over time

### ScatterPlot

One point per record positioned by two measures, revealing correlation, clusters and outliers.

**Category:** `distribution` · **Answers:** `correlation`, `distribution` · **Storybook:** Distribution/ScatterPlot/Intro

**Also called:** scatter chart, scatter graph, xy plot, correlation plot

**Use when**

- The question is whether and how two measures move together
- Outliers or clusters need to be visible as individual records
- Up to five dimensions must share one plot — x, y, size, colour and shape
- Points should be joined in data order to show a path over time — set `connect.enabled`
- Point density matters more than individual records — set `x.bin` or `y.bin` for a binned heatmap

**Do not use when**

- One axis is categorical rather than numeric — use BeeswarmChart when every raw point should stay visible, or BarChart or LollipopChart for a summary
- There are only a handful of records — a table or bar chart communicates more directly
- Overplotting hides the pattern — switch to the binned heatmap mode or use WaffleChart
- The x axis is time and the sequence is the point — use LineChart
- More than two or three numeric dimensions need comparing at once — use ParallelCoordinatesChart

**Data**

- `data` shape: records
- Rows: ideal 20–2000, max 10000 — Past a few thousand points, bin into a heatmap.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `x` | quantitative | yes | Numeric key for the horizontal position. |
| `y` | quantitative | yes | Numeric key for the vertical position. |
| `color` | color | no | Categorical key plus a `classNameMap` to colour points by group. |
| `size` | size | no | Numeric key plus finite `min` and `max` symbol areas in square pixels (px²) to encode a third measure. Either bound can be `0`. |
| `shape` | shape | no | Second categorical key plus a `shapeMap`, useful for accessibility alongside colour. |

**Required props:** `id`, `data`, `x`, `y`

```tsx
<ScatterPlot
  id="gdp-vs-power"
  className="w-full h-64"
  data={data}
  x={{ key: 'gdp' }}
  y={{ key: 'purchasing_power' }}
  color={{ key: 'continent', classNameMap: { Asia: 'fill-red-600', Europe: 'fill-blue-600' } }}
/>
```

#### Bubble chart (ScatterPlot)

A scatter plot whose point area encodes a third measure, showing three quantities at once.

**Also called:** bubble plot, proportional symbol chart

**Configuration:** Add `size={{ key: "population", min: 2, max: 20 }}`. Values are scaled linearly to symbol areas between `min` and `max` in square pixels (px²), not radii. If either bound is missing or non-finite, points use a constant area (`size.default` or 12 px²).

**Use when**

- A third numeric dimension matters — classically GDP against life expectancy sized by population
- The relative weight of each point should temper how the x/y pattern is read

**Do not use when**

- The third measure needs reading precisely — area is judged poorly; use colour or a second chart
- Points are dense enough that large bubbles would occlude each other

```tsx
<ScatterPlot
  id="gdp-bubbles"
  className="w-full h-64"
  data={data}
  x={{ key: 'gdp' }}
  y={{ key: 'life_expectancy' }}
  size={{ key: 'population', min: 3, max: 24 }}
  color={{ key: 'continent', classNameMap: { Asia: 'fill-red-600' } }}
/>
```

#### Connected scatterplot (ScatterPlot)

A scatter plot whose points are joined in data order, tracing the path two measures took together.

**Also called:** connected scatter, path plot, trajectory plot

**Configuration:** Set `connect={{ enabled: true, className: "stroke-gray-400" }}`. Points join in the order the data is given, so sort it first.

**Use when**

- Two measures evolve together over time and the trajectory is the story
- Loops or reversals in the relationship should be visible, which a plain scatter hides

**Do not use when**

- The data has no meaningful order — the connecting line invents a sequence that does not exist
- Only one measure changes over time; use LineChart

```tsx
<ScatterPlot
  id="phillips-curve"
  className="w-full h-64"
  data={sortedByYear}
  x={{ key: 'unemployment' }}
  y={{ key: 'inflation' }}
  connect={{ enabled: true, className: 'stroke-gray-400' }}
/>
```

#### Density heatmap (ScatterPlot)

Bins points into a grid and colours each cell by how many fell into it, revealing density where individual points would overplot.

**Also called:** 2d histogram, binned scatter plot, density plot

**Configuration:** Set `x.bin` and/or `y.bin`. Cells show counts, coloured via `binColor.scale` over `binColor.domain` (default `[0, maxCount]`). An axis without `bin` is grouped too: numeric values into d3's default bin count, other values one band per distinct value in sorted order. Without a `margin` prop, the left and bottom margins grow to fit the bin labels, and x labels wider than their bands are rotated.

**Use when**

- There are too many points to plot individually without them merging into a solid mass
- Where the data concentrates matters more than any individual record

**Do not use when**

- Outliers are the point — binning buries a single distant record in a pale cell; use a plain ScatterPlot
- There are few enough points to show individually

```tsx
<ScatterPlot
  id="density"
  className="w-full h-64"
  data={data}
  x={{ key: 'gdp', bin: { count: 12 } }}
  y={{ key: 'purchasing_power', bin: { count: 12 } }}
  binColor={{ scale: interpolateBlues }}
/>
```

**Options**

- **Zooming** — Set `zooming={{ enabled: true, min: 1, max: 8 }}` for scroll-to-zoom.
- **Click handling** — Pass `onClick={(event, d) => …}` to react to point selection.

**Consider instead**

- [`BeeswarmChart`](#beeswarmchart) — one axis is categorical and every raw value should stay visible as a packed, non-overlapping dot
- [`WaffleChart`](#wafflechart) — both axes are categorical or binned and density is the message
- [`LineChart`](#linechart) — x is time and the sequence matters
- [`BoxPlot`](#boxplot) — comparing the spread of a measure across groups rather than two measures
- [`ParallelCoordinatesChart`](#parallelcoordinateschart) — more than two or three numeric dimensions need comparing at once
- [`BarChart`](#barchart) — one axis is categorical rather than numeric
- [`LollipopChart`](#lollipopchart) — one axis is categorical and the value point should stand out

### SunburstChart

Concentric rings for a hierarchical part-to-whole: each depth is a ring and each node’s angle encodes its value, from the root at the centre to the leaves.

**Category:** `distribution` · **Answers:** `composition` · **Storybook:** Distribution/SunburstChart/Intro

**Also called:** sunburst, sunburst chart, sunburst diagram, radial treemap, multi-level pie chart

**Use when**

- A hierarchical part-to-whole with 2–4 levels, where the path from the centre outward is the story
- There are too many parts for a pie, and the nesting itself is what explains them
- Readers should drill down into deeper levels — set `zoom`
- The data is a flat table with category columns and one measure

**Do not use when**

- Sizes of many leaves must be compared precisely — use TreemapChart; area reads better than angle
- A flat whole with about 6 or fewer parts — use PieChart
- One entity’s metrics on a radial profile — use PizzaChart; do not stretch it into a sunburst
- Composition changes over time — use AreaChart

**Data**

- `data` shape: hierarchy, records
- Rows: ideal 4–40, max 100 — Leaves. Deep or wide trees need `rings` or click-to-zoom.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `data` | link | yes | Either one nested root object or a forest (children under `children.key`, default `"children"`), or flat rows grouped by `levels` (category keys, outer to inner) with `value.key` summed per group. |
| `value` | quantitative | yes | Leaf size key. Internal nodes are the sum of their leaves; their own values are ignored. |
| `name` | label | no | Display-name key. Default `"name"`. |
| `children` | link | no | Nested children key (default `"children"`). Ignored when `levels` is set. |
| `levels` | category | no | Flat mode: outer-to-inner category keys. Rows sharing a path are summed; rows with a missing category are grouped under `(missing)`. |
| `classNameMap` | color | no | Optional class per top-level group (see `colorBy`). Colour names the group; angle encodes magnitude. |

**Required props:** `id`, `data`, `value`

```tsx
<SunburstChart
  id="files"
  className="w-full h-96"
  data={data}
  value={{ key: 'size', className: 'fill-slate-300 stroke-white' }}
  classNameMap={{ src: 'fill-sky-400', docs: 'fill-amber-300' }}
  labels={{ name: true }}
  title="Repository size by folder"
/>
```

**Options**

- **Donut hole** — Set `innerRadius` (a fraction of the outer radius, e.g. `0.3`) to drop the centre disc. Values are clamped to `[0, 0.9]`.
- **Partial angle** — Set `startAngle` / `endAngle` in radians, clockwise from 12 o’clock, e.g. `-Math.PI / 2` to `Math.PI / 2` for a half sunburst.
- **Click-to-zoom** — Set `zoom` (or `zoom={{ onChange }}`) to drill into an arc; click the centre (or the donut hole) or press Escape to zoom out.
- **Visible rings** — Set `rings` to show that many levels below the focus; deeper levels still exist and appear when zoomed. This is not `maxDepth`, which rolls deeper mass into an ancestor.
- **Percent labels** — Set `labels.percent` to `"ofParent"`, `"ofRoot"` or `"both"`.
- **Flat rows (`levels`)** — Set `levels` to the category keys, outer to inner (e.g. `["region", "country", "city"]`), and pass an array of rows; `value.key` is summed per path.

**Consider instead**

- [`PieChart`](#piechart) — a flat part-to-whole with few slices
- [`TreemapChart`](#treemapchart) — sizes of many leaves must be compared precisely — area reads better than angle
- [`PizzaChart`](#pizzachart) — one entity's metrics on a radial profile, not a hierarchy
- [`AreaChart`](#areachart) — composition changes over time

### TreemapChart

Nested rectangles whose area encodes value, showing a hierarchical part-to-whole with groups as labelled blocks.

**Category:** `distribution` · **Answers:** `composition` · **Storybook:** Distribution/TreemapChart/Intro

**Also called:** treemap, squarified treemap, rectangular tree map

**Use when**

- A whole splits into nested groups and both the group totals and their parts matter
- There are too many parts for a pie, and the hierarchy is what explains them
- Leaf areas should be comparable at a glance — set `leavesOnly` if group headers are noise
- The data is a flat table with category columns and one measure

**Do not use when**

- A flat whole with about 6 or fewer parts — use PieChart
- Individual units should be countable cells — use WaffleChart
- A flat ranked comparison of leaves with no nesting — use BarChart
- Composition changes over time — use AreaChart or BarChart with `stacking`
- Colour is used to encode magnitude — area already encodes value; keep `classNameMap` as group identity only
- Volume moves between categories rather than a static nested split — use SankeyChart
- A radial hierarchy is preferred — use SunburstChart; do not stretch PizzaChart (`sunburst-style profile`) into that role

**Data**

- `data` shape: hierarchy, records
- Rows: ideal 4–30, max 50 — Leaves. Past ~50 cells labels drop out and areas get hard to compare.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `data` | link | yes | Either one nested root object or a forest (children under `children.key`, default `"children"`), or flat rows grouped by `levels` (category keys, outer to inner) with `value.key` summed per group. |
| `children` | link | no | Optional override for the nested-children key. Default `{ key: "children" }`. Ignored when `levels` is set. |
| `levels` | category | no | Flat mode: outer-to-inner category keys. Rows sharing a path are summed; rows with a missing category are grouped under `(missing)`. |
| `value` | quantitative | yes | Leaf size key. Internal nodes are the sum of their descendant leaves; a value on an internal node is ignored. |
| `name` | label | no | Display-name key. Default `"name"`. |
| `classNameMap` | color | no | Optional class per group (see `colorBy`, default top-level). Colour names the group; area encodes magnitude — do not map colour to size. |

**Required props:** `id`, `data`, `value`

```tsx
<TreemapChart
  id="budget"
  className="w-full h-96"
  data={data}
  value={{ key: 'amount', className: 'fill-slate-300 stroke-white stroke-1' }}
  classNameMap={{ Ops: 'fill-slate-500', Growth: 'fill-slate-400' }}
  labels={{ name: true, value: true, percent: 'ofParent' }}
  title="Budget by group"
/>
```

**Options**

- **Leaves only** — Set `leavesOnly` to drop the group headers and paint leaf cells only (`paddingTop` then defaults to 0).
- **Tiling** — Set `tile.type` to `squarify` (default), `binary`, `slice`, `dice`, `sliceDice` or `resquarify`; `tile.ratio` applies to squarify/resquarify.
- **Percent labels** — Set `labels.percent` to `"ofParent"`, `"ofRoot"` or `"both"`; a zero or missing divisor prints `n/a`.
- **Flat rows (`levels`)** — Set `levels` to the category keys, outer to inner (e.g. `["region", "country", "city"]`), and pass an array of rows; `value.key` is summed per path.

**Consider instead**

- [`PieChart`](#piechart) — a flat part-to-whole with few slices
- [`WaffleChart`](#wafflechart) — cells should be countable units
- [`BarChart`](#barchart) — a flat ranked comparison of the leaves with no nesting
- [`SankeyChart`](#sankeychart) — volume moves between categories rather than a static nested split
- [`AreaChart`](#areachart) — composition changes over time
- [`SunburstChart`](#sunburstchart) — a radial hierarchy is preferred
- [`PizzaChart`](#pizzachart) — a single-entity radial profile, not a hierarchy

### WaffleChart

A grid of cells indexed by two categorical axes, with a third value encoded as cell colour — a heatmap.

**Category:** `distribution` · **Answers:** `correlation`, `distribution`, `composition` · **Storybook:** Distribution/WaffleChart/Intro

**Also called:** heatmap, categorical heatmap, matrix chart, grid chart, tile chart

**Use when**

- Two categorical dimensions cross and a magnitude sits at each intersection, e.g. month by year
- The pattern across the whole grid matters more than any single value
- Cyclical structure should be visible, such as seasonality down rows and drift across columns
- Raw continuous data needs binning on one or both axes — set `x.bin`/`y.bin` and cells show counts

**Do not use when**

- Precise values must be read off — colour is the least precise encoding; use a table or BarChart
- One axis is continuous and unbinned — use ScatterPlot
- There are only a few categories, where a grid is overkill — use BarChart
- The grid would be mostly empty — sparse heatmaps read as noise

**Data**

- `data` shape: records
- Rows: ideal 20–500, max 2000 — One record per (x, y) cell.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `x` | category | yes | Key whose unique values become columns. Set `bin` to group a continuous field instead. |
| `y` | category | yes | Key whose unique values become rows. Set `bin` to group a continuous field instead. |
| `color` | color | yes | Key holding the cell value, plus a D3 sequential `scale` (e.g. `interpolateBlues`) or a `classNameMap` for discrete colours. |

**Required props:** `id`, `data`, `x`, `y`, `color`

```tsx
<WaffleChart
  id="temps-by-month"
  className="w-full h-64"
  data={data}
  x={{ key: 'year', axis: { location: 'bottom', label: 'Year' } }}
  y={{ key: 'month', axis: { location: 'left', label: 'Month' } }}
  color={{ key: 'temperature', scale: interpolateRdYlGn }}
/>
```

#### Calendar heatmap (WaffleChart)

A heatmap with time units on both axes — months down, years across — so seasonal cycles and long-run drift are visible at once.

**Also called:** month-year heatmap, seasonality chart, activity heatmap

**Configuration:** Map the finer time unit to `y` and the coarser to `x`, then colour by the measure. Use a diverging scale such as `interpolateRdYlGn` for values with a meaningful middle.

**Use when**

- The data is one value per period over several cycles, e.g. monthly temperature across years
- Both the within-year pattern and the across-year trend need to be readable in one view

**Do not use when**

- Only the trend matters, with no cyclical structure — use LineChart
- Periods are missing, which leaves holes that read as data rather than absence

```tsx
<WaffleChart
  id="temps-calendar"
  className="w-full h-64"
  data={data}
  x={{ key: 'year', axis: { location: 'bottom', label: 'Year' } }}
  y={{ key: 'month', axis: { location: 'left', label: 'Month' } }}
  color={{ key: 'temperature', scale: interpolateRdYlGn }}
/>
```

#### Binned 2D histogram (WaffleChart)

Groups raw continuous values into ranges on both axes and colours each cell by how many records fall in it.

**Also called:** binned heatmap, two-dimensional histogram

**Configuration:** Set `bin` on `x` and/or `y`; each cell then shows the count for that (xBin, yBin) pair rather than a value from the data.

**Use when**

- Both axes are continuous and the joint distribution is the question
- Point-level detail is unnecessary or would overplot

**Do not use when**

- Individual records must stay identifiable — use ScatterPlot
- One axis is already categorical, in which case bin only the other

```tsx
<WaffleChart
  id="joint-distribution"
  className="w-full h-64"
  data={rawRows}
  x={{ key: 'height', bin: { count: 8 } }}
  y={{ key: 'weight', bin: { count: 8 } }}
  color={{ key: 'count', scale: interpolateBlues }}
/>
```

**Options**

- **Discrete colours** — Use `color.classNameMap` instead of `color.scale` to map values to CSS classes.
- **Rounded cells** — Set `rx` for rounded corners and `gap` for spacing between cells.

**Consider instead**

- [`ScatterPlot`](#scatterplot) — axes are continuous measures rather than categories
- [`BarChart`](#barchart) — only one categorical dimension is involved
- [`PieChart`](#piechart) — showing part-to-whole for a single set of categories
- [`LineChart`](#linechart) — only the trend matters, with no cyclical structure

### BoxPlot

Box-and-whisker marks summarising the spread of a measure per group — min, quartiles, median and max — drawn vertically by default or horizontally with `orientation="horizontal"`.

**Category:** `ranges` · **Answers:** `distribution`, `range` · **Storybook:** Ranges/BoxPlot/Intro

**Also called:** box plot, box and whisker plot, box and whisker chart, box chart, quartile plot, vertical box plot

**Wrapper components** (exported; same chart with props pinned)

- `BoxPlotH` — `<BoxPlot orientation="horizontal">` (Horizontal box plot) — **deprecated.** Will be removed in 0.4.0. Accepts the props it always has, and draws in over 1 s unless `drawing` is given.
- `BoxPlotV` — `<BoxPlot orientation="vertical">` — **deprecated.** Will be removed in 0.4.0. Accepts the props it always has, and draws in over 1 s unless `drawing` is given.

Prefer `<BoxPlot>` with the prop set in new code. `BoxPlotH` and `BoxPlotV` are deprecated and will be removed in 0.4.0.

**Use when**

- The spread of a measure needs comparing across groups, not just its average
- Median and quartiles matter — skew and outliers would make a mean alone mislead
- Groups are ordered periods and the change in spread over them is the message
- Group labels are long or there are many groups — set `orientation="horizontal"`
- Statistics should be derived from raw rows — set `bin` on the category axis with `valueKey`

**Do not use when**

- Every underlying point should be visible — use BeeswarmChart
- The interval is a plain min–max rather than a statistical summary — use RangePlot
- The audience will not read quartiles; a histogram via BarChart with `x.bin` is more intuitive
- Only the central value matters — use BarChart

**Data**

- `data` shape: records
- Rows: ideal 2–15, max 25 — Horizontal (orientation="horizontal") holds up to ~30 groups with long labels.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `x` | category | yes | Vertical (default): the category axis — key holding the group label, one box per group; set `bin` here to group a continuous field into bands, or `scalingFunction: "time"` for dates. Horizontal: the value axis — config naming the statistic keys (see `y`). |
| `y` | value | yes | Vertical (default): the value axis — config naming the statistic keys `minKey`, `maxKey`, `midKey`, `boxStart` and `boxEnd`; no `key` is needed. `start`/`end` pin the domain (`min`/`max` are deprecated aliases and will be removed in 0.4.0). When the category axis has `bin` and `valueKey` is set the statistics are computed and these keys can be omitted. Horizontal: the category axis (see `x`). |
| `orientation` | shape | no | `"vertical"` (default: groups on `x`, statistics on `y`) or `"horizontal"` (groups on `y`, statistics on `x`). When omitted it is inferred from where the statistic keys or `bin` sit. |
| `valueKey` | quantitative | no | Names the raw continuous field the box statistics are computed from. Required for binned mode — without it `bin` on the category axis is ignored. |

**Required props:** `id`, `data`, `x`, `y`

```tsx
<BoxPlot
  id="salary-by-band"
  className="w-full h-64"
  data={data}
  x={{ key: 'name' }}
  y={{
    minKey: 'min',
    maxKey: 'max',
    midKey: 'mid',
    boxStart: 'firstQuartile',
    boxEnd: 'lastQuartile',
    start: 0,
  }}
/>
```

#### Horizontal box plot (BoxPlot)

The same box plot with groups running down the y axis and statistics along x, so long group labels fit.

**Also called:** box plot (horizontal), horizontal box and whisker plot

**Configuration:** Set `orientation="horizontal"`; groups go on `y` and statistics on `x`. `BoxPlotH` is a deprecated alias for this form.

**Use when**

- Group labels are long
- There are more than ~15 groups

**Do not use when**

- Groups are dates — time scaling is vertical only; keep the default orientation

```tsx
<BoxPlot
  id="scores-by-team"
  className="w-full h-64"
  orientation="horizontal"
  data={data}
  y={{ key: 'name' }}
  x={{
    minKey: 'min',
    maxKey: 'max',
    midKey: 'mid',
    boxStart: 'firstQuartile',
    boxEnd: 'lastQuartile',
    start: 0,
  }}
/>
```

#### Binned box plot (BoxPlot)

Bins a continuous field into groups and computes each group’s min, quartiles and median from the raw rows, rather than taking pre-aggregated statistics.

**Also called:** box plot from raw data, grouped distribution plot, binned box plot (vertical), vertical box plot from raw data, distribution by band

**Configuration:** Set `bin` on the category-axis config (`x` in vertical, `y` in horizontal) and pass `valueKey` naming the field to summarise. Both are needed: the statistic keys on the value axis are then computed internally and can be omitted (any given are ignored). `bin` without `valueKey` is ignored, and the value axis still needs `minKey`, `maxKey`, `boxStart`, `boxEnd` and `midKey`. Use `bin.thresholds` for explicit band edges.

**Use when**

- The data is raw observations and the statistics have not been computed upstream
- The grouping field is continuous, e.g. distribution of salary by age band
- Bin boundaries need tuning to see how the distribution shifts across groups

**Do not use when**

- Groups are already categorical — pass them directly with a plain category key instead of binning
- The statistics are already computed, in which case name the keys directly

```tsx
<BoxPlot
  id="salary-by-age"
  className="w-full h-64"
  data={rawRows}
  valueKey="salary"
  x={{ key: 'age', bin: { count: 5 }, axis: { label: 'Age Group' } }}
  y={{ start: 0, axis: { label: 'Salary' } }}
/>
```

#### Time-scaled box plot (BoxPlot)

A vertical box plot whose x axis parses real dates and spaces boxes proportionally to elapsed time.

**Also called:** time series box plot, time-scaled box plot (vertical)

**Configuration:** Vertical only. Set `x.scalingFunction: "time"` with `x.time.format`, or `x.time.isISO` for ISO strings. Box width comes from the median gap between dates (one slot per step); `x.time.barWidth` (positive pixels) overrides it but is capped at one slot, so it can narrow boxes but never widen them past their slot. ISO dates are read, placed and labelled in UTC by default, so calendar days (`2025-01-31`) land on the right day in every time zone; set `x.time.utc: false` for the viewer's local time, or `x.time.utc: true` to read `x.time.format` strings in UTC. Pinned `x.start`/`x.end` (epoch ms) get no edge padding, so a box dated exactly on a pinned end is centred on the plot edge and overhangs it by half a box; to keep edge marks inside, pin half a step outside the data (e.g. `start: Date.UTC(2025, 0, 1) - 12 * 3600_000` for daily data starting 1 Jan 2025). With `orientation="horizontal"`, `y.scalingFunction: "time"` is ignored with a dev warning.

**Use when**

- Groups are periods (weeks, months) with real dates and spacing should reflect elapsed time
- Some periods have no data and that gap should be visible rather than silently skipped

**Do not use when**

- Cadence is highly irregular — width comes from the median gap, so dates closer together than that get overlapping boxes; set a smaller `x.time.barWidth` (capped at one slot, so it can only narrow boxes)
- Raw rows need binning — `x.bin` and `valueKey` are ignored on a time axis (with a dev warning) and summary mode is used, so `y` must name all five stat keys; pre-compute per-period statistics or drop `scalingFunction: "time"`

```tsx
<BoxPlot
  id="weekly-latency-spread"
  className="w-full h-64"
  data={data}
  x={{ key: 'weekStart', scalingFunction: 'time', time: { isISO: true, utc: true } }}
  y={{
    minKey: 'min',
    maxKey: 'max',
    midKey: 'mid',
    boxStart: 'firstQuartile',
    boxEnd: 'lastQuartile',
    start: 0,
  }}
/>
```

**Options**

- **Per-row colours** — Put a `className` field on each row to colour its box.
- **Per-group colours** — Set `classNameMap` on the value-axis config, keyed by category, to colour every mark of that group (through `currentColor`).

**Consider instead**

- [`RangePlot`](#rangeplot) — showing a plain min–max interval rather than quartiles
- [`BeeswarmChart`](#beeswarmchart) — every raw observation should stay visible as a packed, non-overlapping dot
- [`ScatterPlot`](#scatterplot) — two continuous measures should stay visible
- [`BarChart`](#barchart) — a histogram of one group is enough — set `x.bin`
- [`ViolinChart`](#violinchart) — the full density, not just the five-number summary, matters

### CandlestickChart

Draws each period's open, high, low and close as a wick and a body, coloured by direction, to show price movement and intraperiod range over time.

**Category:** `ranges` · **Answers:** `range`, `trend` · **Storybook:** Ranges/CandlestickChart/Intro

**Also called:** candlestick, candlestick chart, japanese candlestick chart, stock chart, financial chart

**Use when**

- Each period has an open, high, low and close, and both the open/close direction and the intraperiod range matter
- The series is prices, rates, or a sensor min/max with start and end values over time

**Do not use when**

- Only the closing value matters — use LineChart
- Each category has a plain min–max interval — use RangePlot
- The data is a distribution summary — use BoxPlot
- Colour would be the only cue for direction — use `shape: 'ohlc'` or hollow up bodies (`fill-transparent`)

**Data**

- `data` shape: records
- Rows: ideal 20–250, max 1000 — Periods. Beyond a few hundred, bodies get thinner than a pixel.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `x` | temporal | yes | Date key (`time.isISO` or `time.format`; Date objects and epoch ms also work). ISO dates are UTC by default; `time.utc: false` keeps local time. Default axis is a gap-free band over the dates present; `scalingFunction: "time"` gives elapsed-time spacing. |
| `open` | quantitative | yes | Opening value key, `{ key }`. |
| `high` | quantitative | yes | High value key, `{ key }`. |
| `low` | quantitative | yes | Low value key, `{ key }`. |
| `close` | quantitative | yes | Closing value key, `{ key }`. |
| `classNames` | color | no | `up` / `down` / `flat` classes. Colour names the direction only; nothing is coloured by default. |

**Required props:** `id`, `data`, `x`, `open`, `high`, `low`, `close`

```tsx
<CandlestickChart
  id="btc"
  className="w-full h-96"
  data={data}
  x={{ key: 'date', time: { isISO: true } }}
  open={{ key: 'o' }}
  high={{ key: 'h' }}
  low={{ key: 'l' }}
  close={{ key: 'c' }}
  classNames={{ up: 'fill-sky-500 stroke-sky-500', down: 'fill-orange-500 stroke-orange-500' }}
/>
```

#### OHLC chart (CandlestickChart)

Draws each period as a high–low stem with a left tick at the open and a right tick at the close, so direction reads without colour.

**Also called:** ohlc, ohlc bar chart, open-high-low-close chart

**Configuration:** Set `shape: 'ohlc'`.

**Use when**

- Direction must be readable without colour (print, colour-blind readers)
- Many periods are shown and filled bodies would be too heavy

**Do not use when**

- Colour can be used and filled bodies stay readable — use the default candle shape
- Only the closing value matters — use LineChart

```tsx
<CandlestickChart
  id="ohlc"
  className="w-full h-96"
  data={data}
  x={{ key: 'date', time: { isISO: true } }}
  open={{ key: 'o' }}
  high={{ key: 'h' }}
  low={{ key: 'l' }}
  close={{ key: 'c' }}
  shape="ohlc"
/>
```

**Options**

- **Continuous time axis** — Set `x.scalingFunction: 'time'` for elapsed-time spacing: weekends and holidays show as gaps and ticks fall on calendar boundaries. Body width comes from the median gap between dates; `x.time.barWidth` overrides it, capped at one slot.
- **Crosshair** — Set `crosshair` (or `{ className }`) for a crosshair that snaps to the hovered candle.
- **Local time** — Set `x.time.utc: false` to place and label ISO dates in the viewer’s local time zone instead of UTC.
- **Wick-reveal** — Set `drawing.motion: 'wick-reveal'` (with `drawing.duration`) for a two-phase enter: the body expands from open out to high and low, then shrinks to open and close, leaving the tails. The wick extends with the body and stays at the range. `duration` is the total, split in halves. Candle shape only; `shape: 'ohlc'` uses the default `'grow'`.

**Consider instead**

- [`LineChart`](#linechart) — only the closing value over time matters
- [`RangePlot`](#rangeplot) — a plain min–max interval per category
- [`BoxPlot`](#boxplot) — a distribution summary per period

### CometPlot

A tapered mark per category running from one value to another, where the widening head shows the direction of movement.

**Category:** `ranges` · **Answers:** `range`, `comparison` · **Storybook:** Ranges/CometPlot

**Also called:** comet chart, change plot, movement plot, slope chart

**Use when**

- A value moved between two states and the direction of that move matters
- Comparing before-and-after across categories, e.g. score with and without a change
- The magnitude of change should read at a glance from the shape rather than from a computed delta

**Do not use when**

- The two values are an unordered interval with no direction — use RangePlot
- The interval is a quartile summary — use BoxPlot
- More than two states are involved — use LineChart with one line per category

**Data**

- `data` shape: records
- Rows: ideal 3–20, max 30

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `y` | category | yes | Key holding the category label; one comet per row. |
| `x` | value | yes | Config naming the endpoints: `fromKey` (tail) and `toKey` (head). The taper runs from tail to head. No `key` is needed on `x`. |

**Required props:** `id`, `data`, `x`, `y`

```tsx
<CometPlot
  id="score-change"
  className="w-full h-56"
  data={data}
  y={{ key: 'name' }}
  x={{ fromKey: 'before', toKey: 'after', className: 'fill-green-800 stroke-green-800' }}
/>
```

**Options**

- **Custom head** — Set `shape` to diamond, triangle, square, cross, star or wye, and `size` to scale it.
- **Tail styling** — Use `x.classNameTail` to style the tail separately from the head.

**Consider instead**

- [`RangePlot`](#rangeplot) — the interval has no direction
- [`LineChart`](#linechart) — more than two points in the sequence
- [`SpineChart`](#spinechart) — contrasting two independent measures rather than a movement
- [`BoxPlot`](#boxplot) — the interval is a quartile summary

### RangePlot

A dumbbell per category: two endpoints joined by a bar, showing the interval between a low and a high value.

**Category:** `ranges` · **Answers:** `range`, `comparison` · **Storybook:** Ranges/RangePlot

**Also called:** dumbbell chart, dumbbell plot, barbell chart, dot plot, DNA chart, range chart

**Use when**

- Each category has a low and a high value and the gap between them is the message
- Comparing spans across categories, e.g. min and max temperature per city
- Showing a before-and-after pair where direction does not need emphasis
- A box plot would overstate the statistical rigour of the data

**Do not use when**

- Direction of movement matters — use CometPlot, whose tapered tail shows which way the value moved
- The interval is a statistical summary with quartiles — use BoxPlot
- Only one value per category exists — use LollipopChart
- The endpoints are times rather than numbers — use TimeLineChart

**Data**

- `data` shape: records
- Rows: ideal 3–25, max 40

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `y` | category | yes | Key holding the category label; one range per row. |
| `x` | value | yes | Config naming the interval endpoints: `minKey` and `maxKey`. No `key` is needed on `x`. Pin the axis with `start` and `end`. |

**Required props:** `id`, `data`, `x`, `y`, `shape`

```tsx
<RangePlot
  id="temp-range"
  className="w-full h-64"
  data={data}
  shape="circle"
  y={{ key: 'label', axis: { location: 'left' } }}
  x={{ minKey: 'minTemp', maxKey: 'maxTemp', start: 0, end: 100 }}
/>
```

**Options**

- **Styling** — Use `classNameData` to style the connecting bar and endpoints.
- **Fixed axis** — Set `x.start` and `x.end` to keep the scale stable across renders.

**Consider instead**

- [`CometPlot`](#cometplot) — the direction of movement between the two values matters
- [`BoxPlot`](#boxplot) — the interval is a quartile summary
- [`LollipopChart`](#lollipopchart) — there is a single value per category
- [`TimeLineChart`](#timelinechart) — the endpoints are times rather than numbers

### ViolinChart

Mirrored kernel-density shapes, one per group, showing the full distribution of a raw numeric measure — including multimodality and skew that a five-number summary hides.

**Category:** `ranges` · **Answers:** `distribution`, `comparison` · **Storybook:** Ranges/ViolinChart/Intro

**Also called:** violin, violin plot, violin chart

**Use when**

- The full shape of a distribution (peaks, skew, multimodality or gaps) matters across groups, and a five-number summary would hide it
- Each group has enough raw samples (about 20 or more) for a stable density

**Do not use when**

- Only the median and quartiles matter, or the audience will not read densities — use BoxPlot
- The five-number summary is already computed and there are no raw samples — use BoxPlot
- Groups have very few samples (well under 20) — use BeeswarmChart, or BoxPlot if a summary is enough
- Only one group's distribution is shown — use BarChart with `x.bin`
- Densities are already precomputed — use AreaChart; ViolinChart always estimates from raw rows
- Colour would encode magnitude — colour names the group; density is width only

**Data**

- `data` shape: records
- Rows: ideal 2–8, max 20 — Groups. Each group needs roughly 20+ samples for a meaningful density.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `category` | category | yes | Grouping key; one violin per distinct value, in first-appearance order (or `category.order`). |
| `value` | quantitative | yes | Raw sample key, one row per observation. Non-finite values are excluded. Precomputed densities or summaries are not accepted. |
| `classNameMap` | color | no | Optional class per group. Colour names the group; density is width only. |

**Required props:** `id`, `data`, `category`, `value`

```tsx
<ViolinChart
  id="salaries"
  className="w-full h-80"
  data={data}
  category={{ key: 'dept' }}
  value={{ key: 'salary', className: 'fill-slate-300 stroke-slate-500', axis: { label: 'Salary' } }}
  classNameMap={{ Eng: 'fill-slate-400', Sales: 'fill-slate-300' }}
  inner="box"
  title="Salary distribution by department"
/>
```

#### Raincloud plot (ViolinChart)

A half violin with the raw samples jittered on the empty side, showing density and every observation together.

**Also called:** raincloud chart, half violin

**Configuration:** Set `side: 'start'` and `points: true`.

**Use when**

- Readers should see both the density and the individual samples
- Sample sizes are modest, so the points do not overplot

**Do not use when**

- Samples number in the thousands — the points overplot; use a plain violin
- Only the density matters — use a plain violin (`side: "both"`, `points` off)

```tsx
<ViolinChart
  id="raincloud"
  className="w-full h-80"
  data={data}
  category={{ key: 'dept' }}
  value={{ key: 'salary', className: 'fill-slate-300' }}
  side="start"
  points
/>
```

**Options**

- **Horizontal** — Set `orientation="horizontal"` to run groups top → bottom.
- **Count scaling** — Set `density={{ scale: 'count' }}` so violin area is proportional to sample count.
- **Tails** — Set `density={{ extent: 'tails' }}` to extend each violin 3 bandwidths past its data.
- **Quartile lines** — Set `inner="quartiles"` for dashed Q1/Q3 and a solid median line.
- **Points** — Set `points` (or `{ radius, jitter, className }`) to overlay the raw samples.

**Consider instead**

- [`BoxPlot`](#boxplot) — only the five-number summary matters, with orientation="horizontal" for long labels
- [`BarChart`](#barchart) — one group's distribution as a histogram — set `x.bin`
- [`BeeswarmChart`](#beeswarmchart) — every raw observation should stay visible as a packed, non-overlapping dot
- [`ScatterPlot`](#scatterplot) — two continuous measures, or a second numeric axis, should stay visible
- [`AreaChart`](#areachart) — densities are already precomputed

### BulletChart

A compact linear gauge showing one measure against a base, a target, a threshold and a maximum.

**Category:** `gauges` · **Answers:** `progress` · **Storybook:** Gauge/BulletChart/Intro

**Also called:** bullet graph, kpi bar, target vs actual chart

**Use when**

- One KPI needs showing against a goal plus qualitative bands, in little vertical space
- Several KPIs will be stacked in a dashboard column and must align on a common layout
- A speedometer would waste space for the same information

**Do not use when**

- There is no target or threshold to compare against — use LinearGauge
- Several metrics each have their own target and should read as one unit — use RingGauge
- The value changes over time and the history matters — use LineChart
- The data is an array of records rather than a single number — gauges take one value

**Data**

- `data` shape: scalar

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `data` | value | yes | The single measured value. |
| `base` | value | yes | Lower qualitative band, e.g. last period’s result. |
| `target` | value | yes | The goal, drawn as a marker. |
| `threshold` | value | yes | The point past which performance counts as good. |
| `max` | value | yes | Top of the scale. |
| `label` | label | no | Text naming the metric. |

**Required props:** `id`, `data`, `base`, `target`, `threshold`, `max`

```tsx
<BulletChart
  id="sales-vs-target"
  className="w-full h-24"
  data={85}
  label="Sales"
  min={0}
  base={50}
  target={80}
  threshold={90}
  max={100}
/>
```

**Options**

- **Styled bands** — Style each element with `classNameData`, `classNameTarget`, `classNameThreshold`, `classNameBase` and `classNameMax`.
- **Live updates** — Change `data` on an interval; the bar animates when `drawing.duration` is set.

**Consider instead**

- [`LinearGauge`](#lineargauge) — there is no target or threshold, just a value on a scale
- [`RingGauge`](#ringgauge) — several metrics each against their own target
- [`SpeedometerChart`](#speedometerchart) — a dial metaphor suits the audience better
- [`LineChart`](#linechart) — the value changes over time and the history matters

### LinearGauge

A single value drawn as a filled bar on a linear scale, with an optional error band.

**Category:** `gauges` · **Answers:** `progress` · **Storybook:** Gauge/LinearGauge/Intro

**Also called:** progress bar chart, linear progress gauge, meter

**Use when**

- A single value needs showing as a share of a total, with no target to compare against
- The gauge must fit in a table cell, list row or card — it is the most compact chart here
- An error or shortfall portion should be visible alongside the value

**Do not use when**

- There is a target, threshold or qualitative band to compare against — use BulletChart, which encodes all of them
- Several related metrics should read as one unit — use RingGauge
- History or trend matters — use LineChart

**Data**

- `data` shape: scalar

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `data` | value | yes | The value to display. The scale runs 0 to `max`, which defaults to 1 — so pass a fraction unless `max` is set. |
| `label` | label | yes | Text naming the metric; also accepts a D3 value function. |
| `max` | value | no | Top of the scale. Defaults to 1. |
| `error` | value | no | `{ data, className }` drawing an error or shortfall band at the top of the scale. |

**Required props:** `id`, `data`, `label`

```tsx
<LinearGauge
  id="disk-usage"
  className="h-12"
  label="Disk usage"
  data={0.47}
/>
```

**Options**

- **Absolute scale** — Set `max={100}` and pass the raw value instead of a fraction.
- **Error band** — Pass `error={{ data: 0.1, className: "fill-red-500" }}`.
- **Styling** — Use `classNameGauge` for the fill and `classNameGaugeBg` for the track.

**Consider instead**

- [`BulletChart`](#bulletchart) — there is a target and threshold to show
- [`RingGauge`](#ringgauge) — several metrics each with their own target
- [`SpeedometerChart`](#speedometerchart) — a dial metaphor with coloured regions suits better
- [`LineChart`](#linechart) — history or trend matters

### PizzaChart

Equal-angle radial slices, one per metric, each extending from the centre in proportion to its value.

**Category:** `gauges` · **Answers:** `profile`, `progress` · **Storybook:** Gauge/PizzaChart

**Also called:** radial bar chart, polar bar chart, sunburst-style profile

**Use when**

- One entity is being profiled across several metrics that share a scale
- The overall silhouette matters more than reading individual values
- Slices have a natural order, so the shape is comparable between renders

**Do not use when**

- Several entities need comparing — a pizza shows one; use RadarChart, which overlays many
- The metrics are parts of one whole — use PieChart, where angle encodes share
- A true hierarchical sunburst is needed — PizzaChart is a flat profile; use SunburstChart
- Precise values matter — radius is read poorly; use BarChart
- Each metric has its own target rather than a shared max — use RingGauge

**Data**

- `data` shape: records
- Series: ideal 5–10, min 3, max 12

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `data` | value | yes | A single record — one object, not an array — holding every metric as a field. |
| `metrics` | series | yes | Array of `{ key, className, classNameBackground }`, one slice per entry, in the order given. |

**Required props:** `id`, `data`, `metrics`

```tsx
<PizzaChart
  id="quality-profile"
  className="w-full h-64"
  data={record}
  max={100}
  metrics={[
    { key: 'metric1', className: 'fill-purple-900' },
    { key: 'metric2', className: 'fill-purple-700' },
    { key: 'metric3', className: 'fill-purple-500' },
  ]}
/>
```

**Options**

- **Scale bounds** — Set `min` and `max` so slice radius is comparable across renders.
- **Slice shaping** — Set `paddingAngle` and `cornerRadius` to separate and round slices.
- **Backdrop** — Use `classNameBackground` per metric to show the unfilled remainder.

**Consider instead**

- [`RadarChart`](#radarchart) — several entities must be compared across the same metrics
- [`RingGauge`](#ringgauge) — each metric has its own target
- [`PieChart`](#piechart) — the values are parts of one whole
- [`SunburstChart`](#sunburstchart) — a hierarchical part-to-whole, not a single-entity profile
- [`BarChart`](#barchart) — values must be read precisely

### RadarChart

Plots several metrics on spokes radiating from a centre and joins them into a polygon per entity, comparing profiles by shape.

**Category:** `gauges` · **Answers:** `profile`, `comparison` · **Storybook:** Gauge/RadarChart/Intro

**Also called:** spider chart, web chart, star chart, polar chart, kiviat diagram

**Use when**

- Five or more metrics are compared across a few entities on one shared scale, such as 0–100
- The profile shape is the message — which entity is strong or weak where
- Metrics have a natural cyclical or grouped order that makes the shape meaningful

**Do not use when**

- Metrics use different units or ranges — one shared radial scale would misrepresent them; use a grouped BarChart
- More than about five entities need overlaying — the polygons become unreadable
- Many records, or more than about eight dimensions, need comparing — use ParallelCoordinatesChart
- Precise values must be compared — radial position is read poorly; use BarChart
- Only one entity is being shown — use PizzaChart

**Data**

- `data` shape: records
- Series: ideal 5–8, min 3, max 12 — Spokes; fewer than 5 makes a shape too crude to compare.
- Rows: ideal 2–4, min 1, max 5 — Overlapping polygons; past ~5 entities they obscure each other.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `label` | label | yes | `{ key }` naming the entity each polygon represents. |
| `metrics` | series | yes | Array of `{ key }`, one spoke per entry. All metrics must share the `min`–`max` scale. |
| `classNameMap` | color | no | Maps each entity label to stroke and fill classes. |

**Required props:** `id`, `data`, `label`, `metrics`

```tsx
<RadarChart
  id="team-profile"
  className="w-full h-64"
  data={data}
  label={{ key: 'name' }}
  min={0}
  max={100}
  metrics={[
    { key: 'attack' },
    { key: 'defense' },
    { key: 'midfield' },
    { key: 'goalkeeper' },
    { key: 'overall' },
  ]}
/>
```

**Options**

- **Per-entity colours** — Pass `classNameMap={{ Arsenal: "stroke-red-500 fill-red-500" }}`.
- **Fixed scale** — Always set `min` and `max` so shapes stay comparable across renders.

**Consider instead**

- [`PizzaChart`](#pizzachart) — profiling a single entity
- [`BarChart`](#barchart) — metrics have different units, or values must be read precisely
- [`RingGauge`](#ringgauge) — each metric has its own target rather than a shared scale
- [`ParallelCoordinatesChart`](#parallelcoordinateschart) — many records, or more than about eight dimensions, especially with different units

### RingGauge

Concentric arcs, one per metric, each filled to its own target — the Apple Watch activity rings pattern.

**Category:** `gauges` · **Answers:** `progress`, `profile` · **Storybook:** Gauge/RingGauge/Intro

**Also called:** activity rings, radial progress chart, concentric gauge, donut gauge

**Use when**

- Several metrics each have their own target and should read as a single glanceable unit
- Completion against goal is the message rather than absolute values
- The set of metrics is stable and small, so ring order can be learned

**Do not use when**

- Metrics share one scale and their shape should be compared — use RadarChart
- There is only one metric — use BulletChart or LinearGauge
- Absolute values must be compared across metrics — arc lengths at different radii are not comparable; use BarChart
- Metrics have no target, only a raw value — use PizzaChart

**Data**

- `data` shape: records
- Rows: ideal 2–5, min 1, max 6 — One ring per row; inner rings get short quickly past ~6.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `labelKey` | label | yes | Key naming each metric. |
| `dataKey` | value | yes | Key holding the achieved value for each metric. |
| `targetKey` | value | yes | Key holding each metric’s own target; the ring fills to data ÷ target. |
| `errorKey` | value | no | Key holding an error or shortfall value drawn on the ring. |

**Required props:** `id`, `data`, `labelKey`, `dataKey`, `targetKey`

```tsx
<RingGauge
  id="activity-rings"
  className="w-full h-64"
  data={metrics}
  labelKey="name"
  dataKey="score"
  targetKey="target"
/>
```

**Options**

- **Per-ring colours** — Put a `className` field on each row of `data`.
- **Label placement** — Set `labels={{ position: "bottom" }}`.
- **Arc geometry** — Tune `startAngle`, `endAngle`, `cornerRadius`, `minRadius` and `padding.arc`.

**Consider instead**

- [`BulletChart`](#bulletchart) — a single metric, with qualitative bands
- [`RadarChart`](#radarchart) — metrics share one scale and profile shape matters
- [`PizzaChart`](#pizzachart) — metrics have a shared maximum rather than individual targets
- [`LinearGauge`](#lineargauge) — there is only one metric
- [`BarChart`](#barchart) — absolute values must be compared across metrics

### SpeedometerChart

A dial with a needle showing one value against a scale that can be split into coloured regions.

**Category:** `gauges` · **Answers:** `progress` · **Storybook:** Gauge/Speedometer/Intro

**Also called:** gauge chart, dial chart, speedometer, needle gauge

**Use when**

- The audience expects a dial metaphor, e.g. an operational or health readout
- The scale divides into qualitative bands — good, warning, critical — that should be visible at a glance
- One value stands alone on a card and the layout has room for a wide mark

**Do not use when**

- Space is tight or several gauges will be stacked — use LinearGauge or BulletChart, which pack far denser
- Precise reading matters — needle angle is read less accurately than a bar length
- Several metrics need comparing — use RingGauge or RadarChart
- The trend over time is the real question — use LineChart

**Data**

- `data` shape: scalar

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `data` | value | yes | The value the needle points to. The scale runs 0 to the largest `regions` limit, or 0 to 1 when no regions are given. |
| `label` | label | no | `{ text, className }` naming the metric under the dial. |
| `regions` | color | no | Bands of the arc as `{ limit, className }`; the largest limit also sets the top of the scale. |

**Required props:** `id`, `data`

```tsx
<SpeedometerChart
  id="coverage"
  className="w-full h-48"
  data={0.7}
  label={{ text: 'Coverage' }}
/>
```

**Options**

- **Coloured regions** — Pass `regions={[{ limit: 50, className: "fill-red-500" }, { limit: 100, className: "fill-green-500" }]}`; the largest limit becomes the scale maximum.
- **Axis ticks** — Set `axisTicks={10}` to print values around the arc.
- **Needle length** — Set `needleRadius` to change how far the needle reaches.

**Consider instead**

- [`BulletChart`](#bulletchart) — the same information is needed in a fraction of the space
- [`LinearGauge`](#lineargauge) — a plain value on a scale, no bands
- [`RingGauge`](#ringgauge) — several metrics each against their own target
- [`RadarChart`](#radarchart) — several metrics need comparing
- [`LineChart`](#linechart) — the trend over time is the real question

### FunnelChart

Ordered conversion stages drawn as centred bars or connected trapezoids whose length encodes each stage value, so drop-off along the path is the story.

**Category:** `flow` · **Answers:** `composition`, `comparison` · **Storybook:** Flow/FunnelChart/Intro

**Also called:** funnel, funnel chart, conversion funnel

**Use when**

- Counts move through a fixed ordered path and the drop-off between stages is the message, e.g. visit → signup → paid
- Each stage should be read as a share of the first stage or of the previous one — set `labels.percent` to `"ofFirst"`, `"ofPrevious"` or `"both"`
- Stages should stay in the given order rather than being sorted by value

**Do not use when**

- The parts are an unordered split of one whole — use PieChart
- It is a ranked snapshot with no stage-to-stage drop-off story — use BarChart
- The steps are additive bridge steps to a total — use BarChart with `waterfall`
- Colour is used to encode magnitude (darker = larger) — length already encodes value; keep `classNameMap` / `value.className` as stage identity only
- Flows that branch or merge between stages, or volume between arbitrary nodes rather than one ordered path — use SankeyChart

**Data**

- `data` shape: records
- Rows: ideal 3–8, min 1, max 12 — Past ~12 stages the bands get thin and labels collide.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `stage` | category | yes | Key holding the stage label. Array order is stage order; the chart does not sort. |
| `value` | quantitative | yes | Key holding the stage count; mark length grows from 0. `value.end` pins the upper domain; a finite `value.start` is ignored. |
| `classNameMap` | color | no | Optional class per stage label (overrides `value.className`). Colour names the stage; it must not encode magnitude — length does that. |

**Required props:** `id`, `data`, `stage`, `value`

```tsx
<FunnelChart
  id="signup"
  className="w-full h-80"
  data={data}
  stage={{ key: 'name' }}
  value={{ key: 'count', className: 'fill-slate-400' }}
  classNameMap={{ Visit: 'fill-slate-500', Signup: 'fill-slate-400', Paid: 'fill-slate-300' }}
  shape="trapezoid"
  labels={{ stage: true, value: true, percent: 'ofFirst' }}
  title="Signup conversion"
/>
```

**Options**

- **Trapezoid** — Set `shape="trapezoid"` to connect stages; the last stage tapers to a point.
- **Horizontal** — Set `orientation="horizontal"` to run stages left → right.
- **Percent of first** — Set `labels.percent: "ofFirst"` (or `{ of: "first" }`); a zero or missing first stage prints `n/a`.
- **Percent of previous** — Set `labels.percent: "ofPrevious"` (or `{ of: "previous" }` / `"both"`); the first stage prints `n/a`.

**Consider instead**

- [`BarChart`](#barchart) — a ranked snapshot with no stage-to-stage drop-off
- [`BarChart`](#barchart) — additive steps to a total (`waterfall`)
- [`PieChart`](#piechart) — an unordered part-to-whole split
- [`SankeyChart`](#sankeychart) — flows that branch or merge between stages, or volume between arbitrary nodes

### Network

Draws nodes and the edges between them, laid out by force simulation or pinned to x/y scales.

**Category:** `flow` · **Answers:** `connection` · **Storybook:** Flow/Network/Intro

**Also called:** network graph, node-link diagram, force-directed graph, graph chart, relationship map

**Use when**

- The relationships between entities are the subject, not the entities’ values
- Clusters, hubs or isolated nodes should emerge from the layout
- Nodes should be positioned by real measures rather than the simulation — set `nodeDef.x` and `nodeDef.y`
- The graph is small enough to be explored interactively — enable `dragging` and `zooming`

**Do not use when**

- The relationships are strictly hierarchical — a tree layout communicates depth better than a force graph
- The data has no explicit edges; a network cannot be inferred from records alone
- Node values are the real question — use BarChart or ScatterPlot
- How much volume flows between layered stages — use SankeyChart
- The graph is dense enough to become a hairball — aggregate or filter first

**Data**

- `data` shape: graph
- Rows: ideal 10–300, max 1000 — Nodes. Large graphs need filtering or aggregation first.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `nodes` | category | yes | Array of node records. Passed separately from `data`. |
| `edges` | link | yes | Array of edge records referencing nodes by id. |
| `nodeDef.idKey` | label | yes | Field on each node holding its unique id; edges reference this value. |
| `edgeDef.sourceKey` | link | yes | Field on each edge holding the source node id. |
| `edgeDef.targetKey` | link | yes | Field on each edge holding the target node id. |

**Required props:** `id`, `nodes`, `edges`, `nodeDef`, `edgeDef`

```tsx
<Network
  id="team-graph"
  className="w-full h-96"
  nodes={nodes}
  edges={edges}
  nodeDef={{ idKey: 'name' }}
  edgeDef={{ sourceKey: 'from', targetKey: 'to' }}
/>
```

**Options**

- **Fixed positions** — Set `nodeDef.x` and `nodeDef.y` to place nodes on real scales instead of by simulation.
- **Dragging** — Set `dragging={{ enabled: true, snapToNewPosition: true }}` to let nodes be repositioned and pinned.
- **Encoding** — Use `nodeDef.size`, `nodeDef.shape` and `nodeDef.classNameKey` with `classNameMap` to encode node attributes.
- **Curved edges** — Set `edgeDef.curve` and size edges with `edgeDef.size`.

**Consider instead**

- [`ScatterPlot`](#scatterplot) — entities have two measures and no meaningful links
- [`WaffleChart`](#wafflechart) — the relationships form a matrix better read as a heatmap
- [`SankeyChart`](#sankeychart) — how much volume flows between layered stages
- [`BarChart`](#barchart) — node values are the question, not the links

### SankeyChart

Weighted flows between nodes arranged in layered columns; node size and link width share one scale, showing how much moves from where to where.

**Category:** `flow` · **Answers:** `connection`, `composition` · **Storybook:** Flow/SankeyChart/Intro

**Also called:** sankey, sankey diagram, sankey chart, flow diagram, alluvial diagram

**Use when**

- Volume moves between stages or categories and both the totals and the splits matter — e.g. energy, budget or user-journey flows
- Flows pass through intermediate nodes in layered steps (source → conversion → use)
- Imbalance at a node (inflow ≠ outflow) should stay visible — node size is max(in, out)

**Do not use when**

- One ordered path with drop-off — use FunnelChart
- Relationships without volumes — use Network
- Flows that loop back (cycles) — the chart draws nothing; use Network, or aggregate the data into an acyclic graph first
- More than ~30 nodes — aggregate first
- Parts of one whole with no flow between them — use TreemapChart or PieChart

**Data**

- `data` shape: graph
- Rows: ideal 4–20, max 30 — Nodes. Past ~30 nodes columns get crowded and labels collide; aggregate first.

| Prop | Role | Required | Notes |
| --- | --- | --- | --- |
| `links` | link | yes | Array of flow records with source, target and value (keys set by `linkDef`). Duplicate source/target pairs are summed; the graph must be acyclic. |
| `linkDef.valueKey` | quantitative | no | Field holding the flow volume (default `value`). Link width and node size encode it on one shared scale; zero flows are skipped, negative ones dropped. |
| `nodes` | category | no | Optional node records for labels and tooltip data. When omitted, nodes are inferred from link endpoints; when given, links to unknown ids are dropped. |
| `nodeDef.idKey` | label | no | Field on each node holding its id (default `id`); links reference this value. |
| `classNameMap` | color | no | `nodeDef.classNameMap` (fill) and `linkDef.classNameMap` (stroke), keyed by node id. Colour names the node; it never encodes the flow value. |

**Required props:** `id`, `links`

```tsx
<SankeyChart
  id="energy"
  className="w-full h-96"
  links={data}
  nodes={nodes}
  nodeDef={{ idKey: 'id', labelKey: 'name', className: 'fill-slate-500',
             classNameMap: { Coal: 'fill-stone-600', Solar: 'fill-amber-400' } }}
  linkDef={{ valueKey: 'twh', className: 'stroke-slate-300 [stroke-opacity:0.5]',
             classNameMap: { Coal: 'stroke-stone-400', Solar: 'stroke-amber-300' } }}
  labels={{ name: true, value: true }}
  tooltip={{ className: 'bg-white text-xs p-2 shadow' }}
  title="Energy flows, 2025 (TWh)"
/>
```

**Options**

- **Vertical** — Set `orientation="vertical"` to run columns top → bottom.
- **Alignment** — Set `align` to `"justify"` (default, sinks in the last column), `"left"`, `"right"` or `"center"`.
- **Input order** — Set `nodeSort="input"` to keep node input order in each column instead of relaxing the layout.
- **Path highlighting** — Set `highlight="path"` to mark every upstream and downstream node and link on hover through `data-highlighted` / `data-dimmed`; `false` turns highlighting off.
- **Value labels** — Set `labels.value: true` to append each node value; the chart `format` prop sets the number format.

**Consider instead**

- [`FunnelChart`](#funnelchart) — one ordered path with drop-off
- [`Network`](#network) — topology without volumes, or flows with cycles
- [`TreemapChart`](#treemapchart) — a hierarchical part-to-whole with no flow between parts
- [`PieChart`](#piechart) — a flat part-to-whole with no flow between its parts
