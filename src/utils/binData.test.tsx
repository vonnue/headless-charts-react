import { describe, it, expect } from 'vitest';
import { binData, bin1D, binDataStats } from './binData';
import type { AxisConfig } from '@/types';

describe('binData', () => {
  const data = [
    { x: 1, y: 10 },
    { x: 2, y: 10 },
    { x: 3, y: 20 },
    { x: 4, y: 20 },
    { x: 5, y: 30 },
    { x: 6, y: 30 },
    { x: 7, y: 10 },
    { x: 8, y: 20 },
    { x: 9, y: 30 },
    { x: 10, y: 10 },
  ];

  it('bins both axes', () => {
    const result = binData(
      data,
      { key: 'x', bin: { count: 2 } },
      { key: 'y', bin: { count: 2 } },
    );

    expect(result.xValues.length).toBeGreaterThanOrEqual(2);
    expect(result.yValues.length).toBeGreaterThanOrEqual(2);
    expect(result.binnedData.length).toBeGreaterThan(0);

    // Every binned row should have a count
    result.binnedData.forEach((row) => {
      expect(row.count).toBeGreaterThan(0);
    });

    // Total count should equal original data length
    const totalCount = result.binnedData.reduce((sum, r) => sum + r.count, 0);
    expect(totalCount).toBe(data.length);
  });

  it('bins x only, keeps y categorical', () => {
    const result = binData(
      data,
      { key: 'x', bin: { count: 3 } },
      { key: 'y' },
    );

    expect(result.xValues.length).toBeGreaterThanOrEqual(2);
    // y should be the unique string values of y
    expect(result.yValues).toEqual(
      expect.arrayContaining(['10', '20', '30']),
    );

    const totalCount = result.binnedData.reduce((sum, r) => sum + r.count, 0);
    expect(totalCount).toBe(data.length);
  });

  it('bins y only, keeps x categorical', () => {
    const result = binData(
      data,
      { key: 'x' },
      { key: 'y', bin: { count: 2 } },
    );

    expect(result.yValues.length).toBeGreaterThanOrEqual(2);
    // x should be the unique string values of x
    expect(result.xValues).toContain('1');
    expect(result.xValues).toContain('10');

    const totalCount = result.binnedData.reduce((sum, r) => sum + r.count, 0);
    expect(totalCount).toBe(data.length);
  });

  it('uses custom thresholds', () => {
    const result = binData(
      data,
      { key: 'x', bin: { count: 3, thresholds: [3, 7] } },
      { key: 'y', bin: { count: 2, thresholds: [20] } },
    );

    expect(result.binnedData.length).toBeGreaterThan(0);

    const totalCount = result.binnedData.reduce((sum, r) => sum + r.count, 0);
    expect(totalCount).toBe(data.length);
  });

  it('uses custom labelFormat', () => {
    const result = binData(
      data,
      {
        key: 'x',
        bin: {
          count: 2,
          labelFormat: (low, high) => `[${low} to ${high}]`,
        },
      },
      { key: 'y', bin: { count: 2 } },
    );

    // x labels should use custom format
    result.xValues.forEach((label) => {
      expect(label).toMatch(/^\[.+ to .+\]$/);
    });
  });

  it('returns empty result for empty data', () => {
    const result = binData(
      [],
      { key: 'x', bin: { count: 3 } },
      { key: 'y', bin: { count: 3 } },
    );

    expect(result.binnedData).toEqual([]);
    expect(result.xValues).toEqual([]);
    expect(result.yValues).toEqual([]);
  });

  it('handles single data point', () => {
    const result = binData(
      [{ x: 5, y: 10 }],
      { key: 'x', bin: { count: 3 } },
      { key: 'y', bin: { count: 3 } },
    );

    expect(result.binnedData.length).toBe(1);
    expect(result.binnedData[0].count).toBe(1);
  });

  it('skips unassignable rows instead of counting them in the last bin', () => {
    const data = [
      { x: 1, y: 10 },
      { x: 3, y: 10 },
      { x: undefined, y: 10 },
    ];

    const result = binData(
      data,
      { key: 'x', bin: { count: 2, thresholds: [2] } },
      { key: 'y' },
    );

    const totalCount = result.binnedData.reduce((sum, r) => sum + r.count, 0);
    expect(totalCount).toBe(2);
    expect(result.binnedData.map((r) => r.count).sort()).toEqual([1, 1]);
  });

  it('keeps cells distinct when labels contain "__"', () => {
    // ('A__B', 'C') and ('A', 'B__C') used to share the composite key
    // "A__B__C" and collapse to count 2.
    const result = binData(
      [
        { x: 'A__B', y: 'C' },
        { x: 'A', y: 'B__C' },
      ],
      { key: 'x' },
      { key: 'y' },
    );

    expect(result.binnedData).toHaveLength(2);
    expect(result.binnedData).toEqual(
      expect.arrayContaining([
        { x: 'A__B', y: 'C', count: 1 },
        { x: 'A', y: 'B__C', count: 1 },
      ]),
    );
  });

  it('excludes Infinity from a binned axis domain', () => {
    const result = binData(
      [
        { x: 1, y: 'a' },
        { x: 3, y: 'a' },
        { x: Infinity, y: 'a' },
      ],
      { key: 'x', bin: { count: 2, thresholds: [2] } },
      { key: 'y' },
    );

    expect(result.xValues).toEqual(['1–2', '2–3']);
    const totalCount = result.binnedData.reduce((sum, r) => sum + r.count, 0);
    expect(totalCount).toBe(2);
  });

  it('returns no bins when every binned value is non-finite', () => {
    const inf = binData(
      [
        { x: Infinity, y: 'a' },
        { x: -Infinity, y: 'b' },
      ],
      { key: 'x', bin: { count: 2 } },
      { key: 'y' },
    );
    expect(inf.xValues).toEqual([]);
    expect(inf.binnedData).toEqual([]);

    const nan = binData(
      [
        { x: NaN, y: 'a' },
        { x: undefined, y: 'b' },
      ],
      { key: 'x', bin: { count: 2 } },
      { key: 'y' },
    );
    expect(nan.xValues).toEqual([]);
    expect(nan.binnedData).toEqual([]);
  });
});

describe('bin1D', () => {
  const data = [
    { score: 10 }, { score: 20 }, { score: 30 },
    { score: 40 }, { score: 50 }, { score: 60 },
    { score: 70 }, { score: 80 }, { score: 90 },
    { score: 55 }, { score: 65 }, { score: 75 },
  ];

  it('bins data into count per bin', () => {
    const result = bin1D(data, { key: 'score', bin: { count: 3 } });

    expect(result.length).toBeGreaterThanOrEqual(2);

    const totalCount = result.reduce((sum, r) => sum + r.count, 0);
    expect(totalCount).toBe(data.length);

    result.forEach((r) => {
      expect(r.count).toBeGreaterThan(0);
      expect(r.label).toBeDefined();
    });
  });

  it('computes sum and mean when valueKey is provided', () => {
    const dataWithValue = [
      { score: 10, amount: 100 },
      { score: 10, amount: 200 },
      { score: 90, amount: 500 },
    ];

    const result = bin1D(
      dataWithValue,
      { key: 'score', bin: { count: 2 } },
      'amount',
    );

    expect(result.length).toBeGreaterThanOrEqual(1);
    // Check that sum and mean are computed
    result.forEach((r) => {
      expect(r.sum).toBeGreaterThanOrEqual(0);
      expect(r.mean).toBeGreaterThanOrEqual(0);
    });
  });

  it('returns empty for empty data', () => {
    const result = bin1D([], { key: 'score', bin: { count: 3 } });
    expect(result).toEqual([]);
  });

  it('uses custom thresholds', () => {
    const result = bin1D(data, { key: 'score', bin: { count: 3, thresholds: [30, 60] } });

    const totalCount = result.reduce((sum, r) => sum + r.count, 0);
    expect(totalCount).toBe(data.length);
  });

  it('leaves unassignable values unassigned instead of dropping them in the last bin', () => {
    // Number(undefined) is NaN, which matches no bin edge. Domain from
    // extent is [1, 3]; thresholds: [2] yields bins [1, 2) and [2, 3].
    const result = bin1D(
      [{ v: 1 }, { v: 3 }, { v: undefined }],
      { key: 'v', bin: { count: 2, thresholds: [2] } },
    );

    expect(result.map((r) => r.count)).toEqual([1, 1]);
  });

  it('still assigns null and empty string as 0', () => {
    // Number(null) === 0 and Number('') === 0. Domain is [-1, 1];
    // thresholds: [0] yields bins [-1, 0) and [0, 1].
    const result = bin1D(
      [{ v: -1 }, { v: 1 }, { v: null }, { v: '' }],
      { key: 'v', bin: { count: 2, thresholds: [0] } },
    );

    expect(result.map((r) => r.count)).toEqual([1, 3]);
  });

  it('excludes Infinity from the domain and does not count it', () => {
    // Infinity used to stretch the last edge to 2–Infinity and get counted.
    const result = bin1D(
      [{ v: 1 }, { v: 3 }, { v: Infinity }],
      { key: 'v', bin: { count: 2, thresholds: [2] } },
    );

    expect(result.map((r) => r.label)).toEqual(['1–2', '2–3']);
    expect(result.map((r) => r.count)).toEqual([1, 1]);
  });

  it('excludes -Infinity from the domain and does not count it', () => {
    const result = bin1D(
      [{ v: 1 }, { v: 3 }, { v: -Infinity }],
      { key: 'v', bin: { count: 2, thresholds: [2] } },
    );

    expect(result.map((r) => r.label)).toEqual(['1–2', '2–3']);
    expect(result.map((r) => r.count)).toEqual([1, 1]);
  });

  it('returns no bins when every value is non-finite', () => {
    // d3.bin()([]) with no domain used to emit a 0-count
    // "undefined–undefined" bin for all-Infinity or all-NaN input.
    expect(
      bin1D(
        [{ v: Infinity }, { v: -Infinity }],
        { key: 'v', bin: { count: 2 } },
      ),
    ).toEqual([]);

    expect(
      bin1D(
        [{ v: NaN }, { v: undefined }, { v: 'x' }],
        { key: 'v', bin: { count: 2 } },
      ),
    ).toEqual([]);
  });
});

describe('binDataStats', () => {
  const data = [
    { age: 22, salary: 30000 }, { age: 24, salary: 35000 },
    { age: 25, salary: 32000 }, { age: 27, salary: 40000 },
    { age: 35, salary: 55000 }, { age: 36, salary: 53000 },
    { age: 37, salary: 58000 }, { age: 38, salary: 60000 },
    { age: 50, salary: 80000 }, { age: 52, salary: 82000 },
    { age: 54, salary: 85000 }, { age: 55, salary: 78000 },
  ];

  it('computes box stats per bin', () => {
    const result = binDataStats(
      data,
      { key: 'age', bin: { count: 3 } },
      'salary',
    );

    expect(result.length).toBeGreaterThanOrEqual(2);

    result.forEach((r) => {
      expect(r.min).toBeLessThanOrEqual(r.q1);
      expect(r.q1).toBeLessThanOrEqual(r.median);
      expect(r.median).toBeLessThanOrEqual(r.q3);
      expect(r.q3).toBeLessThanOrEqual(r.max);
      expect(r.count).toBeGreaterThan(0);
      expect(r.label).toBeDefined();
    });
  });

  it('returns empty for empty data', () => {
    const result = binDataStats(
      [],
      { key: 'age', bin: { count: 3 } },
      'salary',
    );
    expect(result).toEqual([]);
  });

  it('handles single data point', () => {
    const result = binDataStats(
      [{ age: 30, salary: 50000 }],
      { key: 'age', bin: { count: 3 } },
      'salary',
    );

    expect(result.length).toBe(1);
    expect(result[0].min).toBe(50000);
    expect(result[0].max).toBe(50000);
    expect(result[0].median).toBe(50000);
  });

  it('uses custom thresholds', () => {
    const result = binDataStats(
      data,
      { key: 'age', bin: { count: 3, thresholds: [30, 45] } },
      'salary',
    );

    const totalCount = result.reduce((sum, r) => sum + r.count, 0);
    expect(totalCount).toBe(data.length);
  });

  it('skips unassignable rows instead of counting them in the last bin', () => {
    const result = binDataStats(
      [
        { age: 1, salary: 10 },
        { age: 3, salary: 30 },
        { age: undefined, salary: 999 },
      ],
      { key: 'age', bin: { count: 2, thresholds: [2] } },
      'salary',
    );

    const totalCount = result.reduce((sum, r) => sum + r.count, 0);
    expect(totalCount).toBe(2);
    expect(result.map((r) => r.count)).toEqual([1, 1]);
    expect(result.some((r) => r.max === 999 || r.min === 999)).toBe(false);
  });
});

describe('extreme finite values (±Number.MAX_VALUE)', () => {
  const M = Number.MAX_VALUE;
  const datasets: [string, number[]][] = [
    ['[-MAX, MAX]', [-M, M]],
    ['[-1e308, 1e308]', [-1e308, 1e308]],
    ['[MAX, MAX]', [M, M]],
    ['[-MAX, 0, MAX]', [-M, 0, M]],
    ['[0, MAX]', [0, M]],
    ['[-MAX, 0]', [-M, 0]],
  ];
  const binConfigs: [string, AxisConfig['bin']][] = [
    ['default thresholds', {} as AxisConfig['bin']],
    ['count 1', { count: 1 }],
    ['count 4', { count: 4 }],
    ['count 10', { count: 10 }],
    ['thresholds [0]', { thresholds: [0] } as AxisConfig['bin']],
    [
      'thresholds [-MAX/2, MAX/2]',
      { thresholds: [-M / 2, M / 2] } as AxisConfig['bin'],
    ],
  ];
  const edgesAreFinite = (label: string) =>
    label.split('–').every((edge) => Number.isFinite(Number(edge)));

  for (const [dataName, values] of datasets) {
    for (const [binName, bin] of binConfigs) {
      it(`bins every value of ${dataName} into finite bins with ${binName}`, () => {
        const rows = values.map((v) => ({ v, w: 1 }));

        const hist = bin1D(rows, { key: 'v', bin });
        expect(hist.length).toBeGreaterThan(0);
        hist.forEach((b) => expect(edgesAreFinite(b.label)).toBe(true));
        expect(hist.reduce((sum, b) => sum + b.count, 0)).toBe(values.length);

        const stats = binDataStats(rows, { key: 'v', bin }, 'w');
        stats.forEach((b) => expect(edgesAreFinite(b.label)).toBe(true));
        expect(stats.reduce((sum, b) => sum + b.count, 0)).toBe(values.length);

        const grid = binData(
          rows.map((r) => ({ ...r, g: 'a' })),
          { key: 'v', bin },
          { key: 'g' },
        );
        grid.xValues.forEach((label) =>
          expect(edgesAreFinite(label)).toBe(true),
        );
        expect(grid.binnedData.reduce((sum, r) => sum + r.count, 0)).toBe(
          values.length,
        );
      });
    }
  }

  it('still excludes non-finite values mixed with ±MAX_VALUE', () => {
    const result = bin1D(
      [{ v: -M }, { v: M }, { v: Infinity }, { v: -Infinity }, { v: NaN }],
      { key: 'v', bin: { count: 4 } },
    );

    result.forEach((b) => expect(edgesAreFinite(b.label)).toBe(true));
    expect(result.reduce((sum, b) => sum + b.count, 0)).toBe(2);
  });
});

describe('tiny and subnormal ranges', () => {
  const datasets: [string, number[]][] = [
    ['[1e-308, 2e-308]', [1e-308, 2e-308]],
    ['[1e-320, 2e-320]', [1e-320, 2e-320]],
    ['[-5e-324, 5e-324]', [-5e-324, 5e-324]],
    ['[0, 5e-324]', [0, 5e-324]],
  ];

  for (const [dataName, values] of datasets) {
    for (const count of [1, 4, 10]) {
      it(`bins every value of ${dataName} once with count ${count}`, () => {
        const result = bin1D(
          values.map((v) => ({ v })),
          { key: 'v', bin: { count } },
        );

        expect(result.length).toBeGreaterThan(0);
        result.forEach((b) => {
          const [x0, x1] = b.label.split('–').map(Number);
          expect(Number.isFinite(x0) && Number.isFinite(x1)).toBe(true);
        });
        // Repeated labels would make bin1D report one group twice.
        const labels = result.map((b) => b.label);
        expect(new Set(labels).size).toBe(labels.length);
        expect(result.reduce((sum, b) => sum + b.count, 0)).toBe(
          values.length,
        );
      });
    }
  }
});

