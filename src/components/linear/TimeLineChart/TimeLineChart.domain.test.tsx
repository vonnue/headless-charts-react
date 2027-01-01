import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';

import TimeLineChart from '.';
import { installResizeMocks } from '@/test-utils/resizeObserver';

type Row = Record<string, unknown>;
const left = 20;
const right = 580;

describe('TimeLineChart domain (#172)', () => {
  beforeEach(() => {
    installResizeMocks({ width: 600, height: 400 });
  });
  afterEach(() => {
    cleanup();
  });

  const day = (n: number) => new Date(Date.UTC(2025, 0, 1 + n)).toISOString();

  const marks = (container: HTMLElement) =>
    Array.from(container.querySelectorAll('.event')).map((el) => {
      const num = (name: string) => {
        const value = el.getAttribute(name);
        return value == null ? NaN : Number(value);
      };
      if (el.tagName === 'rect') {
        const start = num('x');
        return [start, start + num('width')];
      }
      if (el.tagName === 'line') return [num('x1'), num('x2')];
      return [num('cx')];
    });

  for (const isTime of [false, true]) {
    const at = (n: number) => (isTime ? day(n) : n);
    const draw = (data: Row[], endKey: string | undefined = 'e', shapes = false) =>
      render(
        <TimeLineChart
          id='timeline-domain'
          data={data}
          y={{ key: 'lane' }}
          events={{
            startKey: 's',
            endKey,
            isTime,
            ...(shapes
              ? { shapeKey: 'k', shapeMapping: { r: 'rect', c: 'circle', l: 'line' } as const }
              : {}),
          }}
        />
      ).container;

    const expectPositions = (container: HTMLElement, values: number[][], lo: number, hi: number) => {
      const actual = marks(container);
      expect(actual).toHaveLength(values.length);
      actual.forEach((positions, i) => {
        positions.forEach((position, j) => {
          expect(Number.isFinite(position)).toBe(true);
          expect(position).toBeGreaterThanOrEqual(left - 1e-6);
          expect(position).toBeLessThanOrEqual(right + 1e-6);
          expect(position).toBeCloseTo(left + ((values[i][j] - lo) / (hi - lo)) * (right - left), 5);
        });
      });
    };

    it(`includes every start and end with mixed point events (isTime: ${isTime})`, () => {
      const container = draw(
        [
          { s: at(1), e: at(3), k: 'r', lane: 'A' },
          { s: at(5), k: 'c', lane: 'A' },
          { s: at(8), k: 'l', lane: 'A' },
          { s: at(0), k: 'c', lane: 'A' },
        ],
        'e',
        true
      );
      expectPositions(container, [[1, 3], [5], [8, 8], [0]], 0, 8);
    });

    it(`includes later start-only rows with the default shape (isTime: ${isTime})`, () => {
      const container = draw([
        { s: at(1), e: at(3), lane: 'A' },
        { s: at(5), lane: 'A' },
        { s: at(8), e: null, lane: 'A' },
      ]);
      const actual = marks(container);
      expect(actual).toHaveLength(3);
      expect(actual[0][0]).toBeCloseTo(left, 5);
      expect(actual[0][1]).toBeCloseTo(left + (2 / 7) * (right - left), 5);
      expect(actual[1][0]).toBeCloseTo(left + (4 / 7) * (right - left), 5);
      expect(actual[2][0]).toBeCloseTo(right, 5);
      actual.flat().forEach((position) => {
        expect(Number.isFinite(position)).toBe(true);
        expect(position).toBeGreaterThanOrEqual(left - 1e-6);
        expect(position).toBeLessThanOrEqual(right + 1e-6);
      });
    });

    it(`includes both ends of reversed intervals and ignores invalid values (isTime: ${isTime})`, () => {
      const container = draw(
        [
          { s: at(4), e: at(0), k: 'r', lane: 'A' },
          { s: at(8), e: at(2), k: 'c', lane: 'A' },
          { s: at(2), e: at(6), k: 'r', lane: 'A' },
          { s: at(3), e: isTime ? 'bad' : Infinity, k: 'l', lane: 'A' },
        ],
        'e',
        true
      );
      expectPositions(container, [[4, 0], [8], [2, 6], [3, 3]], 0, 8);
    });

    it(`includes every start when no end key is given (isTime: ${isTime})`, () => {
      const { container } = render(
        <TimeLineChart
          id='timeline-domain'
          data={[
            { s: at(8), e: at(20), lane: 'A' },
            { s: at(0), lane: 'A' },
            { s: at(4), lane: 'A' },
          ]}
          y={{ key: 'lane' }}
          events={{ startKey: 's', isTime }}
        />
      );
      expectPositions(container, [[8], [0], [4]], 0, 8);
    });
  }
});
