import { bin as d3bin, extent, quantile, sum, tickIncrement } from 'd3-array';
import { AxisConfig } from '@/types';
import deepValue from './deepValue';

export interface BinResult {
  binnedData: Record<string, any>[];
  xValues: string[];
  yValues: string[];
}

export interface Bin1DResult {
  label: string;
  count: number;
  sum: number;
  mean: number;
}

export interface BinStatsResult {
  label: string;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  count: number;
}

const defaultLabelFormat = (low: number, high: number) => `${low}–${high}`;

export function binAxis(
  data: any[],
  axisConfig: AxisConfig,
): { labels: string[]; assignments: (string | undefined)[] } {
  const binConfig = axisConfig.bin!;
  const values = data.map((d) => Number(deepValue(d, axisConfig.key)));
  // Infinity / -Infinity / NaN must not enter domain or threshold math.
  // null and '' still coerce to 0 and remain assignable.
  const finiteValues = values.filter(Number.isFinite);
  if (finiteValues.length === 0) {
    // d3.bin()([]) with no domain yields one bin whose x0/x1 are
    // undefined, which would be labeled "undefined–undefined".
    return { labels: [], assignments: values.map(() => undefined) };
  }

  const generator = d3bin<number, number>().value((d) => d);

  if (binConfig.thresholds) {
    generator.thresholds(binConfig.thresholds);
  } else {
    generator.thresholds(binConfig.count);
  }

  const [domainMin, domainMax] = extent(finiteValues) as [number, number];
  // With a numeric count, d3 derives tick steps from max - min. When the
  // span overflows (e.g. -MAX_VALUE..MAX_VALUE), or the rounded step
  // itself overflows (e.g. count 1 over 0..MAX_VALUE), the step is
  // Infinity and interior edges become NaN, dropping every value. Bin the
  // values scaled into [-1, 1] instead and scale the edges back. Explicit
  // thresholds and the default count never hit this, and neither does any
  // input whose ticks are finite, so those keep identical results.
  const { count } = binConfig;
  const scale =
    !binConfig.thresholds &&
    count !== undefined &&
    domainMin !== domainMax &&
    (!Number.isFinite(domainMax - domainMin) ||
      Math.abs(tickIncrement(domainMin, domainMax, count)) === Infinity)
      ? Math.max(Math.abs(domainMin), Math.abs(domainMax))
      : 1;
  generator.domain([domainMin / scale, domainMax / scale]);

  const bins = generator(
    scale === 1 ? finiteValues : finiteValues.map((v) => v / scale),
  );

  const labelFn = binConfig.labelFormat ?? defaultLabelFormat;

  // Map each original value to its bin label
  const binEdges = bins.map((b, i) => {
    // Keep d3's outer edges, but never inside the data extent, so
    // rounding in the round trip cannot leave an extreme value unbinned.
    const x0 =
      i === 0 && scale !== 1 ? Math.min(b.x0! * scale, domainMin) : b.x0! * scale;
    const x1 =
      i === bins.length - 1 && scale !== 1
        ? Math.max(b.x1! * scale, domainMax)
        : b.x1! * scale;
    return { x0, x1, label: labelFn(x0, x1) };
  });

  // Subnormal-scale ranges can round several scaled edges to the same
  // value, leaving zero-width bins whose labels repeat; bin1D would then
  // report the same group once per repeat. Drop those empty bins.
  const edges =
    scale === 1 || binEdges.every((e) => e.x0 === e.x1)
      ? binEdges
      : binEdges.filter((e) => e.x0 !== e.x1);

  const labels = edges.map((e) => e.label);

  const assignments = values.map((v) => {
    // Find the bin this value belongs to. Non-finite values and those
    // that match no edge stay unassigned instead of falling through
    // to the last bin.
    if (!Number.isFinite(v)) return undefined;
    for (let i = 0; i < edges.length; i++) {
      const { x0, x1, label } = edges[i];
      // Last bin is inclusive on both ends
      if (i === edges.length - 1) {
        if (v >= x0 && v <= x1) return label;
      } else {
        if (v >= x0 && v < x1) return label;
      }
    }
    return undefined;
  });

  return { labels, assignments };
}

export function binData(
  data: any[],
  xConfig: AxisConfig,
  yConfig: AxisConfig,
): BinResult {
  if (!data || data.length === 0) {
    return { binnedData: [], xValues: [], yValues: [] };
  }

  const xBinned = xConfig.bin != null;
  const yBinned = yConfig.bin != null;

  // Get assignments for each axis
  let xAssignments: (string | undefined)[];
  let xLabels: string[];
  if (xBinned) {
    const result = binAxis(data, xConfig);
    xAssignments = result.assignments;
    xLabels = result.labels;
  } else {
    const raw = data.map((d) => String(deepValue(d, xConfig.key)));
    xAssignments = raw;
    // Preserve unique order
    const seen = new Set<string>();
    xLabels = [];
    raw.forEach((v) => {
      if (!seen.has(v)) {
        seen.add(v);
        xLabels.push(v);
      }
    });
  }

  let yAssignments: (string | undefined)[];
  let yLabels: string[];
  if (yBinned) {
    const result = binAxis(data, yConfig);
    yAssignments = result.assignments;
    yLabels = result.labels;
  } else {
    const raw = data.map((d) => String(deepValue(d, yConfig.key)));
    yAssignments = raw;
    const seen = new Set<string>();
    yLabels = [];
    raw.forEach((v) => {
      if (!seen.has(v)) {
        seen.add(v);
        yLabels.push(v);
      }
    });
  }

  // Count occurrences per (xLabel, yLabel) pair. Nested maps keep cells
  // distinct when a label itself contains the former "__" separator.
  const countMap = new Map<string, Map<string, number>>();
  for (let i = 0; i < data.length; i++) {
    const xLabel = xAssignments[i];
    const yLabel = yAssignments[i];
    if (xLabel === undefined || yLabel === undefined) continue;
    let yCounts = countMap.get(xLabel);
    if (!yCounts) {
      yCounts = new Map();
      countMap.set(xLabel, yCounts);
    }
    yCounts.set(yLabel, (yCounts.get(yLabel) ?? 0) + 1);
  }

  // Build output rows
  const binnedData: Record<string, any>[] = [];
  yLabels.forEach((yLabel) => {
    xLabels.forEach((xLabel) => {
      const count = countMap.get(xLabel)?.get(yLabel);
      if (count != null && count > 0) {
        binnedData.push({
          [xConfig.key]: xLabel,
          [yConfig.key]: yLabel,
          count,
        });
      }
    });
  });

  return { binnedData, xValues: xLabels, yValues: yLabels };
}

/**
 * 1D binning: bins a single continuous field and returns count/sum/mean per bin.
 * Used by BarChart for histogram mode.
 */
export function bin1D(
  data: any[],
  axisConfig: AxisConfig,
  valueKey?: string,
): Bin1DResult[] {
  if (!data || data.length === 0) return [];

  const { labels, assignments } = binAxis(data, axisConfig);

  // Group data by bin label
  const groups = new Map<string, number[]>();
  labels.forEach((l) => groups.set(l, []));

  for (let i = 0; i < data.length; i++) {
    const label = assignments[i];
    if (label === undefined) continue;
    const value = valueKey ? Number(deepValue(data[i], valueKey)) || 0 : 1;
    groups.get(label)!.push(value);
  }

  return labels.map((label) => {
    const values = groups.get(label)!;
    const s = sum(values);
    return {
      label,
      count: values.length,
      sum: s,
      mean: values.length > 0 ? s / values.length : 0,
    };
  });
}

/**
 * Bins a grouping field and computes box-plot statistics (min, Q1, median, Q3, max)
 * from a value field per bin. Used by BoxPlot.
 */
export function binDataStats(
  data: any[],
  groupConfig: AxisConfig,
  valueKey: string,
): BinStatsResult[] {
  if (!data || data.length === 0) return [];

  const { labels, assignments } = binAxis(data, groupConfig);

  // Group values by bin label
  const groups = new Map<string, number[]>();
  labels.forEach((l) => groups.set(l, []));

  for (let i = 0; i < data.length; i++) {
    const label = assignments[i];
    if (label === undefined) continue;
    const value = Number(deepValue(data[i], valueKey));
    if (!isNaN(value)) {
      groups.get(label)!.push(value);
    }
  }

  return labels
    .map((label) => {
      const values = groups.get(label)!.sort((a, b) => a - b);
      if (values.length === 0) return null;
      return {
        label,
        min: values[0],
        q1: quantile(values, 0.25)!,
        median: quantile(values, 0.5)!,
        q3: quantile(values, 0.75)!,
        max: values[values.length - 1],
        count: values.length,
      };
    })
    .filter((r): r is BinStatsResult => r !== null);
}

export default binData;
