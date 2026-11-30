import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';

import convertToRanks from './convertToRanks';
import { chartClassName, defaultChartClassNames, deepValue } from '.';
import mergeTailwindClasses from './mergeTailwindClasses';
import { twMerge } from 'tailwind-merge';

describe('mergeTailwindClasses', () => {
  it('should merge tailwind classes', () => {
    // When multiple classes are given, only last one should be taken
    const classes = mergeTailwindClasses('text-red-500', 'text-blue-500');
    expect(classes).toBe('text-blue-500');
  });

  it(`div should not have 'text-red-500' class`, () => {
    render(
      <div
        data-testid='test-div'
        className={mergeTailwindClasses('text-red-500', 'text-blue-500')}
      />
    );
    const testDiv = screen.getByTestId('test-div');
    expect(testDiv).toHaveClass('text-blue-500');
    expect(testDiv).not.toHaveClass('text-red-500');
  });
  it(`undefined should not come in final string`, () => {
    const classes = mergeTailwindClasses('text-red-500', undefined);
    expect(classes).toBe('text-red-500');
  });

  it(`null should not come in final string`, () => {
    const classes = mergeTailwindClasses('text-red-500', null);
    expect(classes).toBe('text-red-500');
  });

  it(`Empty string should not come in final string`, () => {
    const classes = mergeTailwindClasses('text-red-500', '');
    expect(classes).toBe('text-red-500');
  });

  it(`Stroke-width and stroke should be treated separately`, () => {
    const classes = mergeTailwindClasses('stroke-2', 'stroke-red-500');
    expect(classes).toBe('stroke-2 stroke-red-500');
  });
});

describe('chartClassName', () => {
  it('matches twMerge(defaultChartClassNames, ...classes) byte-for-byte', () => {
    expect(chartClassName()).toBe(twMerge(defaultChartClassNames));
    expect(chartClassName(undefined)).toBe(twMerge(defaultChartClassNames, undefined));
    expect(chartClassName('')).toBe(twMerge(defaultChartClassNames, ''));
    expect(chartClassName('text-red-500')).toBe(
      twMerge(defaultChartClassNames, 'text-red-500')
    );
    expect(chartClassName('h-12', undefined, 'text-red-500')).toBe(
      twMerge(defaultChartClassNames, 'h-12', undefined, 'text-red-500')
    );
  });

  it('lets a later class win over a conflicting default (e.g. h-12 vs h-64)', () => {
    const merged = chartClassName('h-12');
    expect(merged).toBe(twMerge(defaultChartClassNames, 'h-12'));
    expect(merged.split(/\s+/)).toContain('h-12');
    expect(merged.split(/\s+/)).not.toContain('h-64');
  });
});

describe('convertToRanks', () => {
  const data = [{ name: 'calories', john: 151, walter: 513, shane: 144 }];
  const y = [{ key: 'john' }, { key: 'walter' }, { key: 'shane' }];
  const x = { key: 'name' };

  it(`Convert an array of object to ranks based on a series of Y`, () => {
    const rankedData = convertToRanks(data, y, x);

    expect(rankedData).toEqual([
      { name: 'calories', john: 2, walter: 1, shane: 3 },
    ]);
  });

  it(`Convert an array of object to ranks based on a series of Y in ascending order`, () => {
    const rankedData2 = convertToRanks(data, y, x, true);

    expect(rankedData2).toEqual([
      { name: 'calories', john: 2, walter: 3, shane: 1 },
    ]);
  });

  const anotherDataSet = [
    {
      year: '2011',
      'Manchester United': 80,
      Chelsea: 71,
      'Manchester City': 71,
      Arsenal: 68,
      Tottenham: 62,
      Liverpool: 58,
      Everton: 54,
    },
    {
      year: '2012',
      'Manchester United': 89,
      'Manchester City': 90,
      Chelsea: 64,
      Arsenal: 70,
      Tottenham: 69,
      Liverpool: 52,
      Everton: 56,
    },

    {
      year: '2013',
      'Manchester United': 89,
      'Manchester City': 78,
      Chelsea: 75,
      Arsenal: 73,
      Liverpool: 61,
      Tottenham: 72,
      Everton: 63,
    },
    {
      year: '2014',
      'Manchester City': 86,
      Chelsea: 82,
      Arsenal: 79,
      'Manchester United': 64,
      Tottenham: 69,
      Liverpool: 84,
      Everton: 72,
    },
  ];

  const x2 = { key: 'year' };
  const y2 = [
    {
      key: 'Manchester United',
      className: 'text-slate-400 hover:text-red-300 hover:stroke-2',
    },
    {
      key: 'Chelsea',
      className: 'text-slate-400 hover:text-blue-500  hover:stroke-2',
    },
    {
      key: 'Manchester City',
      className: 'text-slate-400 hover:text-blue-100  hover:stroke-2',
    },
    {
      key: 'Arsenal',
      className: 'text-slate-400 hover:text-green-100  hover:stroke-2',
    },
    {
      key: 'Tottenham',
      className: 'text-slate-400 hover:text-green-100  hover:stroke-2',
    },
    {
      key: 'Liverpool',
      className: 'text-slate-400 hover:text-green-100  hover:stroke-2',
    },
    {
      key: 'Everton',
      className: 'text-slate-400 hover:text-green-100  hover:stroke-2',
    },
  ];

  it(`Ranking in array of objects (Key order is immaterial)`, () => {
    const rankedData3 = convertToRanks(anotherDataSet, y2, x2);

    expect(rankedData3).toEqual([
      {
        year: '2011',
        'Manchester United': 1,
        Chelsea: 2,
        'Manchester City': 2,
        Arsenal: 4,
        Tottenham: 5,
        Liverpool: 6,
        Everton: 7,
      },
      {
        year: '2012',
        'Manchester United': 2,
        'Manchester City': 1,
        Chelsea: 5,
        Arsenal: 3,
        Tottenham: 4,
        Liverpool: 7,
        Everton: 6,
      },
      {
        year: '2013',
        'Manchester United': 1,
        'Manchester City': 2,
        Chelsea: 3,
        Arsenal: 4,
        Liverpool: 7,
        Tottenham: 5,
        Everton: 6,
      },
      {
        year: '2014',

        Chelsea: 3,
        Arsenal: 4,
        'Manchester United': 7,
        Tottenham: 6,
        Liverpool: 2,
        Everton: 5,
        'Manchester City': 1,
      },
    ]);
  });

  it('assigns ranks by series key when a middle series is absent', () => {
    const ranked = convertToRanks(
      [{ name: 'row', a: 10, c: 20 }],
      [{ key: 'a' }, { key: 'b' }, { key: 'c' }],
      { key: 'name' }
    );

    expect(ranked).toEqual([{ name: 'row', a: 2, c: 1 }]);
  });

  it('assigns ranks by series key when the first series is absent', () => {
    const ranked = convertToRanks(
      [{ name: 'row', b: 10, c: 20 }],
      [{ key: 'a' }, { key: 'b' }, { key: 'c' }],
      { key: 'name' }
    );

    expect(ranked).toEqual([{ name: 'row', b: 2, c: 1 }]);
  });

  it('assigns ranks by series key when the last series is absent', () => {
    const ranked = convertToRanks(
      [{ name: 'row', a: 10, b: 20 }],
      [{ key: 'a' }, { key: 'b' }, { key: 'c' }],
      { key: 'name' }
    );

    expect(ranked).toEqual([{ name: 'row', a: 2, b: 1 }]);
  });

  it('assigns ranks by series key when a middle series is absent in ascending order', () => {
    const ranked = convertToRanks(
      [{ name: 'row', a: 10, c: 20 }],
      [{ key: 'a' }, { key: 'b' }, { key: 'c' }],
      { key: 'name' },
      true
    );

    expect(ranked).toEqual([{ name: 'row', a: 1, c: 2 }]);
  });

  it('treats an explicitly undefined series the same as a missing key', () => {
    const ranked = convertToRanks(
      [{ name: 'row', a: 10, b: undefined, c: 20 }],
      [{ key: 'a' }, { key: 'b' }, { key: 'c' }],
      { key: 'name' }
    );

    expect(ranked).toEqual([{ name: 'row', a: 2, c: 1 }]);
  });

  it('leaves no ranks when every series is absent', () => {
    const ranked = convertToRanks(
      [{ name: 'row' }],
      [{ key: 'a' }, { key: 'b' }, { key: 'c' }],
      { key: 'name' }
    );

    expect(ranked).toEqual([{ name: 'row' }]);
  });

  it('assigns rank 1 when only one series is present', () => {
    const ranked = convertToRanks(
      [{ name: 'row', b: 10 }],
      [{ key: 'a' }, { key: 'b' }, { key: 'c' }],
      { key: 'name' }
    );

    expect(ranked).toEqual([{ name: 'row', b: 1 }]);
  });

  it('ranks 0 as a present value when a neighbour is absent', () => {
    const ranked = convertToRanks(
      [{ name: 'row', a: 0, c: 20 }],
      [{ key: 'a' }, { key: 'b' }, { key: 'c' }],
      { key: 'name' }
    );

    expect(ranked).toEqual([{ name: 'row', a: 2, c: 1 }]);
  });

  it('ranks remaining series correctly when a tied pair is split by an absent series', () => {
    const ranked = convertToRanks(
      [{ name: 'row', a: 10, c: 10, d: 20 }],
      [{ key: 'a' }, { key: 'b' }, { key: 'c' }, { key: 'd' }],
      { key: 'name' }
    );

    expect(ranked).toEqual([{ name: 'row', a: 2, c: 2, d: 1 }]);
  });

  it('keeps null and NaN in the rank list while still omitting undefined', () => {
    const ranked = convertToRanks(
      [{ name: 'row', a: 10, b: null, c: NaN, e: 20 }],
      [{ key: 'a' }, { key: 'b' }, { key: 'c' }, { key: 'd' }, { key: 'e' }],
      { key: 'name' }
    );

    expect(ranked).toEqual([{ name: 'row', a: 2, b: NaN, c: NaN, e: 1 }]);
  });

  it('ranks each row independently when different series are absent', () => {
    const ranked = convertToRanks(
      [
        { year: '2011', a: 10, c: 20 },
        { year: '2012', a: 30, b: 10 },
      ],
      [{ key: 'a' }, { key: 'b' }, { key: 'c' }],
      { key: 'year' }
    );

    expect(ranked).toEqual([
      { year: '2011', a: 2, c: 1 },
      { year: '2012', a: 1, b: 2 },
    ]);
  });
});

describe('deepValue', () => {
  const data = {
    name: 'calories',
    john: 151,
    walter: 513,
    shane: 144,
    nested: {
      name: 'calories',
      john: 151,
      walter: 513,
      shane: 144,
    },
  };

  it(`Get the value of a nested object`, () => {
    expect(deepValue(data, 'name')).toBe('calories');
    expect(deepValue(data, 'nested.name')).toBe('calories');
  });

  it(`Returns undefined for non-existent keys`, () => {
    expect(deepValue(data, 'nonexistent')).toBeUndefined();
    expect(deepValue(data, 'nested.nonexistent')).toBeUndefined();
  });
});
