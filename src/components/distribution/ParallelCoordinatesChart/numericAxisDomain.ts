import { extent } from 'd3-array';

import { niceDomain, zeroSpread, type NiceScale } from '@/utils/domain';

/**
 * Numeric domain for a Parallel Coordinates axis: niced data extent,
 * then optional start/end pins.
 *
 * Uses {@link extent} rather than a `Math.min` / `Math.max` spread so large
 * arrays do not overflow the call stack (#137). An empty or all-NaN list
 * uses both pins when they are set, otherwise the empty default (`[0, 1]`
 * linear, `[1, 10]` log). A pin that would invert the niced domain is
 * ignored (`pinIgnored`).
 */
export const numericAxisDomain = (
  values: readonly number[],
  options: { start?: number; end?: number; scale?: NiceScale } = {}
): { domain: [number, number]; empty: boolean; pinIgnored: boolean } => {
  const { start, end, scale = 'linear' } = options;
  const [lo, hi] = extent(values);
  if (lo === undefined || hi === undefined) {
    if (start !== undefined && end !== undefined) {
      return {
        domain: start === end ? zeroSpread(start, scale) : [start, end],
        empty: false,
        pinIgnored: false,
      };
    }
    return {
      domain: scale === 'log' ? [1, 10] : [0, 1],
      empty: true,
      pinIgnored: false,
    };
  }
  let domain = niceDomain(lo, hi, { start, end, scale });
  let pinIgnored = false;
  if (domain[0] > domain[1]) {
    pinIgnored = true;
    domain = niceDomain(lo, hi, { scale });
  }
  return { domain, empty: false, pinIgnored };
};
