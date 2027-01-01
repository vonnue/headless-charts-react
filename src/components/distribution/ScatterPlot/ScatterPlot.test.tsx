import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { symbol, symbolCircle } from 'd3';

import ScatterPlot from '.';
import data from './sample.json';

describe('ScatterPlot', () => {
  const defaultArgs = {
    id: 'scatter-plot',
    data: data.slice(0, 10),
    x: { key: 'gdp' },
    y: { key: 'purchasing_power' },
  };

  it('renders an SVG element', () => {
    render(<ScatterPlot {...defaultArgs} />);

    const svg = document.getElementById('scatter-plot');
    expect(svg).toBeTruthy();
    expect(svg?.tagName).toBe('svg');
  });

  it('renders data point symbols', () => {
    render(<ScatterPlot {...defaultArgs} />);

    const svg = document.getElementById('scatter-plot');
    const paths = svg?.querySelectorAll('path');
    expect(paths?.length).toBeGreaterThanOrEqual(1);
  });

  it('renders with color mapping', () => {
    render(
      <ScatterPlot
        {...defaultArgs}
        id='scatter-colors'
        color={{
          key: 'continent',
          classNameMap: {
            Asia: 'text-blue-500',
            'North America': 'text-red-500',
          },
        }}
      />
    );

    const svg = document.getElementById('scatter-colors');
    expect(svg).toBeTruthy();
  });

  it.each([
    { name: 'positive bounds', min: 4, max: 20, areas: [4, 8, 20] },
    { name: 'a zero minimum', min: 0, max: 20, areas: [0, 5, 20] },
    { name: 'a zero maximum', min: 20, max: 0, areas: [20, 15, 0] },
    {
      name: 'a NaN minimum and an explicit fallback',
      min: NaN,
      max: 20,
      fallback: 9,
      areas: [9, 9, 9],
    },
    {
      name: 'an infinite maximum and no explicit fallback',
      min: 4,
      max: Infinity,
      areas: [12, 12, 12],
    },
  ])('renders the expected symbol areas with $name', ({ min, max, fallback, areas }) => {
    const { container } = render(
      <ScatterPlot
        id='scatter-sized'
        style={{ width: '500px', height: '300px' }}
        data={[
          { x: 1, y: 2, value: 10 },
          { x: 2, y: 3, value: 20 },
          { x: 3, y: 4, value: 50 },
        ]}
        x={{ key: 'x' }}
        y={{ key: 'y' }}
        size={{ key: 'value', min, max, default: fallback }}
      />
    );

    const paths = container.querySelectorAll('g[clip-path="url(#scatter-sized-plot-clip)"] > path');
    expect(Array.from(paths, (path) => path.getAttribute('d'))).toEqual(
      areas.map((area) => symbol(symbolCircle, area)())
    );
  });

  it('renders axes', () => {
    render(
      <ScatterPlot
        {...defaultArgs}
        id='scatter-axes'
        x={{
          key: 'gdp',
          axis: { label: 'GDP', ticks: 5, location: 'bottom' },
        }}
        y={{
          key: 'purchasing_power',
          axis: { label: 'PPP', ticks: 5, location: 'left' },
        }}
      />
    );

    const svg = document.getElementById('scatter-axes');
    const xAxis = svg?.querySelector('[data-testid="x-axis"]');
    const yAxis = svg?.querySelector('[data-testid="y-axis"]');
    expect(xAxis).toBeTruthy();
    expect(yAxis).toBeTruthy();
  });

  it('renders with zoom enabled', () => {
    render(
      <ScatterPlot
        {...defaultArgs}
        id='scatter-zoom'
        zooming={{ enabled: true }}
      />
    );

    const svg = document.getElementById('scatter-zoom');
    expect(svg).toBeTruthy();
  });

  it('renders with connection line', () => {
    render(
      <ScatterPlot
        {...defaultArgs}
        id='scatter-connected'
        connect={{ enabled: true, className: 'text-gray-400' }}
      />
    );

    const svg = document.getElementById('scatter-connected');
    expect(svg).toBeTruthy();
  });

  it('handles empty data', () => {
    render(<ScatterPlot {...defaultArgs} id='scatter-empty' data={[]} />);

    const svg = document.getElementById('scatter-empty');
    expect(svg).toBeTruthy();
  });
});
