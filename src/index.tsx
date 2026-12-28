import convertToRanks from '@/utils/convertToRanks';
import deepValue from '@/utils/deepValue';
import { mergeTailwindClasses } from '@/utils';

// Linear Charts
export { default as AreaChart } from '@/components/linear/AreaChart';
export type {
  AreaBandConfig,
  AreaChartProps,
  AreaSurplusDeficitBaseline,
  AreaSurplusDeficitConfig,
} from '@/components/linear/AreaChart';
export { default as LineChart } from '@/components/linear/LineChart';
export type { LineChartProps, LineMarksProps, LineMarksSeries } from '@/components/linear/LineChart';
export { default as ColumnChart } from '@/components/linear/ColumnChart';
export { default as ColumnChartStacked } from '@/components/linear/ColumnChartStacked';
export { default as BarChart } from '@/components/linear/BarChart';
export type {
  BarAxisConfig,
  BarCategoryConfig,
  BarChartHorizontalProps,
  BarChartProps,
  BarChartVerticalProps,
  BarDataLabel,
  BarMarksProps,
  BarMarksSeries,
  BarReferenceLine,
  BarSeriesConfig,
  BarStacking,
  BarChartStackedProps,
  ColumnChartGroupedProps,
  ColumnChartProps,
  ColumnChartStackedProps,
} from '@/components/linear/BarChart';
export { default as BarChartStacked } from '@/components/linear/BarChartStacked';

// Composition (#101): one frame, shared scales, several marks
export { default as ChartFrame } from '@/components/ChartFrame';
export { Axis, ReferenceLine, useChartFrame } from '@/components/ChartFrame';
export type {
  AxisProps,
  BandScaleConfig,
  ChartFrameLayer,
  ChartFrameProps,
  ChartFrameTooltipDatum,
  ChartFrameTooltipRow,
  ChartScale,
  ChartScaleType,
  DrawContext,
  FrameScale,
  FrameScales,
  MeasureContext,
  YSide,
  LayerMeasure,
  LayerPaint,
  LinearScaleConfig,
  ReferenceLineProps,
  ScaleAxis,
  TimeScaleConfig,
} from '@/components/ChartFrame';
export { default as LollipopChart } from '@/components/linear/LollipopChart';
export type {
  LollipopChartProps,
  LollipopHChartProps,
  LollipopVChartProps,
  LollipopShape,
  LollipopChartClassNames,
} from '@/components/linear/LollipopChart';
export { default as LollipopHChart } from '@/components/linear/LollipopHChart';
export { default as LollipopVChart } from '@/components/linear/LollipopVChart';
export { default as SpineChart } from '@/components/linear/SpineChart';
export { default as TimeLineChart } from '@/components/linear/TimeLineChart';
export { default as SparklineChart } from '@/components/linear/SparklineChart';
export type {
  SparklineChartProps,
  SparklineSeries,
  SparklineDatum,
} from '@/components/linear/SparklineChart';

// Hooks
export { default as useAxis, drawAxis } from '@/hooks/useAxis';
export { default as useTooltip } from '@/hooks/useTooltip';
export type { UseTooltipResult, TooltipSelection } from '@/hooks/useTooltip';

// Types
export type {
  AxisConfig,
  SeriesAxisConfig,
  TooltipConfig,
  ChartProps,
  GaugeProps,
  ChartOrientation,
} from '@/types';

// Catalog — machine-readable guidance on which chart suits which question.
// See AGENTS.md for the generated decision table.
export {
  chartCatalog,
  catalogRecipes,
  chartTypeIndex,
  chartWrapperIndex,
  getChartMeta,
  getChartsByIntent,
  resolveChartRequest,
  decisionTree,
  globalRules,
} from '@/catalog';
export type { ChartTypeEntry, ChartWrapperEntry, ResolvedChartRequest } from '@/catalog';
export { isNamedChartType, isCatalogRecipe } from '@/catalog/types';
export type {
  ChartMeta,
  CatalogRecipe,
  ChartIntent,
  ChartCategory,
  ChartDataSpec,
  ChartEncoding,
  ChartAlternative,
  ChartVariant,
  ChartWrapper,
  NamedChartType,
  ChartOption,
  Cardinality,
  EncodingRole,
  DecisionBranch,
} from '@/catalog/types';

export { default as BoxPlot } from '@/components/ranges/BoxPlot';
export type {
  BoxPlotProps,
  BoxPlotHProps,
  BoxPlotVProps,
  BoxPlotClassNames,
} from '@/components/ranges/BoxPlot';
export { default as BoxPlotH } from '@/components/ranges/BoxPlotH';
export { default as BoxPlotV } from '@/components/ranges/BoxPlotV';
export { default as CandlestickChart } from '@/components/ranges/CandlestickChart';
export type { CandlestickChartProps, CandleDatum } from '@/components/ranges/CandlestickChart';
export { default as CometPlot } from '@/components/ranges/CometPlot';
export { default as RangePlot } from '@/components/ranges/RangePlot';
export { default as ViolinChart } from '@/components/ranges/ViolinChart';
export type { ViolinChartProps, ViolinDatum } from '@/components/ranges/ViolinChart';

export { default as BeeswarmChart } from '@/components/distribution/BeeswarmChart';
export type { BeeswarmChartProps, BeeswarmDatum } from '@/components/distribution/BeeswarmChart';
export { default as ScatterPlot } from '@/components/distribution/ScatterPlot';
export { default as PieChart } from '@/components/distribution/PieChart';
export { default as WaffleChart } from '@/components/distribution/WaffleChart';
export { default as TreemapChart } from '@/components/distribution/TreemapChart';
export type {
  FlatTreemapChartProps,
  NestedTreemapChartProps,
  TreemapChartProps,
  TreemapTileType,
  FlatGroupNode,
  FlatHierarchyDatum,
  FlatHierarchyFields,
  HierarchyDatum,
  HierarchyFields,
  HierarchyPercentKind,
  NestedHierarchyDatum,
  NestedHierarchyFields,
} from '@/components/distribution/TreemapChart';
export { default as ParallelCoordinatesChart } from '@/components/distribution/ParallelCoordinatesChart';
export type {
  ParallelCoordinatesChartProps,
  PCDimension,
  PCBrushSelection,
  PCDatum,
} from '@/components/distribution/ParallelCoordinatesChart';
export { isFlatHierarchyDatum, isFlatNode } from '@/utils/hierarchy';
export { default as SunburstChart } from '@/components/distribution/SunburstChart';
export type { FlatSunburstChartProps, NestedSunburstChartProps, SunburstChartProps } from '@/components/distribution/SunburstChart';

export { default as RingGauge } from '@/components/gauges/RingGauge';
export { default as BulletChart } from '@/components/gauges/BulletChart';
export { default as LinearGauge } from '@/components/gauges/LinearGauge';
export { default as RadarChart } from '@/components/gauges/RadarChart';
export { default as SpeedometerChart } from '@/components/gauges/SpeedometerChart';
export { default as PizzaChart } from '@/components/gauges/PizzaChart';

export { default as Network } from '@/components/flow/Network';
export { default as FunnelChart } from '@/components/flow/FunnelChart';
export type { FunnelChartProps } from '@/components/flow/FunnelChart';

export { default as SankeyChart } from '@/components/flow/SankeyChart';
export type {
  SankeyChartProps,
  SankeyNodeDatum,
  SankeyLinkDatum,
  SankeyAlign,
} from '@/components/flow/SankeyChart';

export const utils = {
  mergeTailwindClasses,
  convertToRanks,
  deepValue,
};
