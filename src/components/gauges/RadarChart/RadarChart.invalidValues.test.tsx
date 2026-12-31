import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import RadarChart from '.';

const style = { width: '600px', height: '400px' };

const invalid: [string, unknown][] = [
  ['null', null],
  ['undefined', undefined],
  ['NaN', NaN],
  ['Infinity', Infinity],
  ['-Infinity', -Infinity],
  ['invalid date', new Date('invalid')],
];

const expectFinite = (container: HTMLElement) => {
  const svg = container.querySelector('svg');
  expect(svg).not.toBeNull();
  const bad: string[] = [];
  for (const el of [svg!, ...Array.from(svg!.querySelectorAll('*'))]) {
    for (const attr of Array.from(el.attributes)) {
      if (/NaN|Infinity/.test(attr.value)) {
        bad.push(`${el.tagName}[${attr.name}]=${attr.value}`);
      }
    }
  }
  expect(bad).toEqual([]);
};

afterEach(cleanup);

const args = {
  style,
  label: { key: 'name' },
  metrics: [{ key: 'a' }, { key: 'b' }, { key: 'c' }, { key: 'd' }],
};

const paths = (c: HTMLElement) =>
  Array.from(c.querySelectorAll('svg > g > path')).map((p) => p.getAttribute('d') ?? '');

describe('RadarChart with missing or invalid values (#169)', () => {
  it.each(invalid)('skips the vertex when a value is %s', (_name, bad) => {
    for (const missing of ['a', 'b'] as const) {
      const { container } = render(
        <RadarChart
          {...args}
          id='radar-invalid'
          data={[
            { name: 'partial', a: 0.3, b: 0.8, c: 0.5, d: 0.6, [missing]: bad },
            { name: 'valid', a: 0.2, b: 0.4, c: 0.6, d: 0.8 },
            { name: 'empty', a: bad, b: bad, c: bad, d: bad },
          ]}
        />
      );
      expectFinite(container);
      const [partial, valid, empty] = paths(container);
      const vertices = (d: string) => d.match(/[ML]/g)?.length ?? 0;
      expect(vertices(partial)).toBe(4); // three retained vertices plus closing point
      expect(vertices(valid)).toBe(5);
      const points = (d: string) => d.split(/[ML]/).filter(Boolean);
      expect(points(partial).at(-1)).toBe(points(partial)[0]);
      expect(empty).toBe('');
      cleanup();
    }
  });

  it('keeps the polygon finite after an animated draw', async () => {
    const { container } = render(
      <RadarChart
        {...args}
        id='radar-animated-invalid'
        drawing={{ duration: 50 }}
        data={[
          { name: 'partial', a: null, b: 0.8, c: undefined, d: 0.6 },
          { name: 'valid', a: 0.2, b: 0.4, c: 0.6, d: 0.8 },
        ]}
      />
    );
    expectFinite(container);
    await vi.waitFor(
      () => {
        const [partial, valid] = paths(container);
        expect(partial.match(/[ML]/g)).toHaveLength(3);
        expect(valid.match(/[ML]/g)).toHaveLength(5);
      },
      { timeout: 4000 }
    );
    expectFinite(container);
  });

  it('renders numeric-string vertices like numbers and skips other strings', () => {
    const draw = (id: string, data: Record<string, unknown>[]) => {
      const { container } = render(<RadarChart {...args} id={id} data={data} />);
      expectFinite(container);
      const result = paths(container);
      cleanup();
      return result;
    };
    const strings = draw('radar-strings', [
      { name: 'strings', a: '0.2', b: '0.4', c: '0.6', d: '0.8' },
      { name: 'blank', a: '', b: '0.4', c: '0.6', d: '0.8' },
      { name: 'space', a: '0.2', b: '  ', c: '0.6', d: '0.8' },
      { name: 'bad', a: '0.2', b: '0.4', c: 'bad', d: 'Infinity' },
    ]);
    const numeric = draw('radar-numbers', [
      { name: 'strings', a: 0.2, b: 0.4, c: 0.6, d: 0.8 },
      { name: 'blank', a: undefined, b: 0.4, c: 0.6, d: 0.8 },
      { name: 'space', a: 0.2, b: undefined, c: 0.6, d: 0.8 },
      { name: 'bad', a: 0.2, b: 0.4, c: undefined, d: undefined },
    ]);
    expect(strings).toEqual(numeric);
    expect(strings.map((d) => d.match(/[ML]/g)?.length ?? 0)).toEqual([5, 4, 4, 3]);
  });
});
