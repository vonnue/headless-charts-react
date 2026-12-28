import { max, min } from 'd3-array';
import { scaleBand, scaleLinear } from 'd3-scale';

import { isFiniteNumber, pinnedExtent, presentRows } from '@/utils/domain';
import { warnOnceInDev } from '@/utils/devEnvironment';
import { createTimeBarLayout, createTimeScale, makeDateParser } from '@/utils/timeScale';
import type { ChartScale, FrameOrientation, FrameScale, LayerMeasure, YSide } from './types';

type Row = Record<string, unknown>;

/** A layer after `measure`, as the scale builder sees it. */
export interface Measured {
  name: string;
  side: YSide;
  orientation: FrameOrientation;
  data: unknown[];
  measure: LayerMeasure;
}

const field = (key: string | undefined) => (d: unknown) =>
  key === undefined ? undefined : (d as Row | null | undefined)?.[key];

/** `[lo, hi]` of a value axis: union, zero baseline, pins (P11). */
const valueDomain = (
  id: string,
  name: string,
  config: { start?: unknown; end?: unknown },
  members: Measured[],
) => {
  const values = members.map((m) => m.measure.value ?? {});
  const lo = min(values, (v) => v.lo);
  const hi = max(values, (v) => v.hi);
  const zero = values.some((v) => v.zeroBaseline);
  const share = values.some((v) => v.share);
  if (share && members.length > 1) {
    warnOnceInDev(
      `ChartFrame#${id}:share-mix:${name}`,
      `[headless-charts] ChartFrame#${id}: a 100% layer mixes a 0–1 share axis with absolute values on ${name}; put one layer on yAxis="right".`,
    );
  }
  const pinStart = share || !isFiniteNumber(config.start) ? undefined : config.start;
  const pinEnd = share || !isFiniteNumber(config.end) ? undefined : config.end;
  const start = pinStart ?? (lo === undefined ? (zero ? 0 : undefined) : zero ? Math.min(lo, 0) : lo);
  const end =
    pinEnd ??
    (hi === undefined
      ? zero
        ? Math.max(isFiniteNumber(start) ? start : 0, 0) + 1
        : undefined
      : zero
        ? Math.max(hi, 0)
        : hi);
  return { domain: [start, end], placeholder: zero && hi === undefined && pinEnd === undefined };
};

/**
 * Builds one frame scale. `members` are the layers on it; each is a
 * category member (rows placed by key) or a value member (reports an extent)
 * depending on its orientation and whether this is the x scale.
 */
export const buildScale = (
  id: string,
  name: 'x' | YSide,
  config: ChartScale,
  baseRange: [number, number],
  members: Measured[],
): FrameScale => {
  const isX = name === 'x';
  const categoryMembers = members.filter((m) => (m.orientation === 'vertical') === isX);
  const valueMembers = members.filter((m) => (m.orientation === 'vertical') !== isX);
  const rows = categoryMembers.map((m) => presentRows((m.measure.rows ?? m.data) as unknown[]) as unknown[]);
  const range: [number, number] =
    'reverse' in config && config.reverse ? [baseRange[1], baseRange[0]] : baseRange;
  const valueAxis = valueMembers.find((m) => m.measure.valueAxis)?.measure.valueAxis;
  const base = { config, defaults: valueAxis, placeholder: false, timeBar: undefined };

  if (config.type === 'band') {
    if ('start' in config || 'end' in config) {
      warnOnceInDev(
        `ChartFrame#${id}:band-pins:${name}`,
        `[headless-charts] ChartFrame#${id}: start/end are ignored on the band scale ${name}.`,
      );
    }
    const value = field(config.key);
    const categories = new Set<string>();
    const walked = new Set<unknown>();
    categoryMembers.forEach((m, i) => {
      // Layers sharing one rows array are walked once.
      if (!m.measure.categories && walked.has(rows[i])) return;
      walked.add(rows[i]);
      (m.measure.categories ?? rows[i].map((d) => String(value(d) ?? ''))).forEach((c) =>
        categories.add(c),
      );
    });
    const scale = scaleBand<string>()
      .domain([...categories])
      .range(range)
      .padding(config.bandPadding ?? 0.2);
    const bandwidth = scale.bandwidth();
    const bandStart = (d: unknown) => scale(String(value(d) ?? '')) ?? Number.NaN;
    return {
      ...base,
      type: 'band',
      scale,
      value,
      bandStart,
      position: (d) => bandStart(d) + bandwidth / 2,
      bandwidth,
      slot: bandwidth,
    };
  }

  if (config.type === 'time') {
    const parse = makeDateParser(config);
    const read = field(config.key);
    const value = (d: unknown) => parse(read(d));
    if (categoryMembers.some((m) => m.measure.barLike)) {
      const layout = createTimeBarLayout(
        rows.flat(),
        { key: config.key, time: config.time, start: config.start, end: config.end },
        value,
        range,
        config.bandPadding ?? 0.2,
        config.time?.barWidth,
      );
      const position = (d: unknown) => {
        const date = value(d);
        return date ? layout.scale(date) : Number.NaN;
      };
      return {
        ...base,
        type: 'time',
        scale: layout.scale,
        value,
        position,
        bandStart: (d) => position(d) - layout.width / 2,
        bandwidth: layout.width,
        slot: layout.slotPx,
        timeBar: layout,
      };
    }
    const [lo, hi] = pinnedExtent(rows, value, config.start, config.end);
    const scale = createTimeScale(config)
      .domain([lo, hi] as [Date, Date])
      .range(range);
    const position = (d: unknown) => scale(value(d) as Date);
    return { ...base, type: 'time', scale, value, position, bandStart: position, bandwidth: 0, slot: 0 };
  }

  const read = field(config.key);
  // As LineChart's x.convert: the extent reads convert; positions read key when set.
  const extentOf = config.convert ? (d: unknown) => config.convert?.(d) : read;
  const value = config.key === undefined ? extentOf : read;
  let domain: unknown[];
  let placeholder = false;
  if (categoryMembers.length > 0) {
    domain = pinnedExtent(rows, extentOf as (d: unknown) => number, config.start, config.end);
  } else {
    ({ domain, placeholder } = valueDomain(id, name, config, valueMembers));
  }
  const scale = scaleLinear()
    .domain(domain as [number, number])
    .range(range);
  const position = (d: unknown) => scale(value(d) as number);
  return { ...base, type: 'linear', scale, value, position, bandStart: position, bandwidth: 0, slot: 0, placeholder };
};
