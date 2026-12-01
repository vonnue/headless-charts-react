import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';

import RangePlot from '.';

describe('RangePlot default tooltip HTML escaping', () => {
  beforeEach(() => {
    document.querySelectorAll('[id^="tooltip"]').forEach((el) => el.remove());
  });

  it('escapes markup in the category and the min/max values', () => {
    render(
      <RangePlot
        id='range-esc'
        data={[{ label: '<b>x</b>', minTemp: 1, maxTemp: 'a & b' }]}
        shape='circle'
        y={{ key: 'label' }}
        x={{ minKey: 'minTemp', maxKey: 'maxTemp' }}
        tooltip={{}}
        style={{ width: '400px', height: '200px' }}
      />
    );
    const row = document.querySelector('#range-esc g.data > g');
    if (!row) throw new Error('no row');
    fireEvent.mouseEnter(row);
    const tip = document.getElementById('tooltip-range-esc');
    expect(tip?.querySelector('b')).toBeNull();
    expect(tip?.textContent).toBe('<b>x</b>: 1 to a & b');
    expect(tip?.innerHTML).toBe('&lt;b&gt;x&lt;/b&gt;: 1 to a &amp; b');
  });
});
