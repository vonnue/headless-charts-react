import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

import CometPlot from '.';
import { installResizeMocks } from '@/test-utils/resizeObserver';

type Reads = { rows: number; endpoints: number };
const probe = vi.hoisted(() => ({
  read: undefined as undefined | (() => { rows: number; endpoints: number }),
  afterPresent: [] as { rows: number; endpoints: number }[],
  domains: [] as {
    before: { rows: number; endpoints: number };
    after: { rows: number; endpoints: number };
  }[],
}));

vi.mock('@/utils/domain', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/domain')>();
  return {
    ...actual,
    presentRows: ((rows) => {
      const result = actual.presentRows(rows);
      if (probe.read) probe.afterPresent.push(probe.read());
      return result;
    }) as typeof actual.presentRows,
    pinnedExtent: ((...args: Parameters<typeof actual.pinnedExtent>) => {
      const before = probe.read?.();
      const result = actual.pinnedExtent(...args);
      if (before && probe.read) probe.domains.push({ before, after: probe.read() });
      return result;
    }) as typeof actual.pinnedExtent,
  };
});

describe('CometPlot domain reads with pinned axes', () => {
  beforeEach(() => {
    installResizeMocks({ width: 800, height: 500 });
    probe.afterPresent = [];
    probe.domains = [];
  });
  afterEach(() => {
    cleanup();
    probe.read = undefined;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    { name: 'both ends pinned', pins: { start: 0, end: 100 }, lazy: true },
    { name: 'start pinned', pins: { start: 0 }, lazy: false },
    { name: 'end pinned', pins: { end: 100 }, lazy: false },
    { name: 'no pins', pins: {}, lazy: false },
  ])('reads endpoints for the domain only when needed: $name', ({ pins, lazy }) => {
    const reads: Reads = { rows: 0, endpoints: 0 };
    const data = new Proxy(
      [
        [20, 60],
        [100, 0],
      ].map(([a, b], i) => ({
        name: String(i),
        get a() {
          reads.endpoints++;
          return a;
        },
        get b() {
          reads.endpoints++;
          return b;
        },
      })),
      {
        get(target, key, receiver) {
          if (typeof key === 'string' && /^\d+$/.test(key)) reads.rows++;
          return Reflect.get(target, key, receiver);
        },
      }
    );
    probe.read = () => ({ ...reads });

    const { container } = render(
      <CometPlot
        id='comet-pinned-reads'
        data={data}
        y={{ key: 'name' }}
        x={{ fromKey: 'a', toKey: 'b', ...pins }}
      />
    );

    expect(probe.domains.length).toBeGreaterThan(0);
    expect(probe.afterPresent).toHaveLength(probe.domains.length);
    probe.domains.forEach(({ before, after }, i) => {
      const start = probe.afterPresent[i];
      const domainReads = {
        rows: after.rows - start.rows,
        endpoints: after.endpoints - start.endpoints,
      };
      expect(before.endpoints).toBe(start.endpoints + (lazy ? 0 : 4));
      if (lazy) {
        expect(domainReads).toEqual({ rows: 0, endpoints: 0 });
      } else {
        expect(domainReads).toEqual({ rows: 4, endpoints: 4 });
      }
    });
    // Rendering the marks still reads the endpoints.
    expect(reads.endpoints).toBeGreaterThan(lazy ? 0 : 4);
    expect(container.querySelectorAll('.end-dots')).toHaveLength(2);
  });
});
