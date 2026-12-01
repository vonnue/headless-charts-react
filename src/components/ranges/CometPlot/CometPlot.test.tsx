import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';

import CometPlot from '.';

describe('CometPlot default tooltip HTML escaping', () => {
  beforeEach(() => {
    document.querySelectorAll('[id^="tooltip"]').forEach((el) => el.remove());
  });

  it('escapes markup in the category and the from/to values', () => {
    render(
      <CometPlot
        id='comet-esc'
        data={[{ name: '<b>x</b>', min: 2, max: 'a & b' }]}
        y={{ key: 'name' }}
        x={{ fromKey: 'min', toKey: 'max' }}
        tooltip={{}}
        style={{ width: '400px', height: '200px' }}
      />
    );
    const row = document.querySelector('#comet-esc g.data > g');
    if (!row) throw new Error('no row');
    fireEvent.mouseEnter(row);
    const tip = document.getElementById('tooltip-comet-esc');
    expect(tip?.querySelector('b')).toBeNull();
    expect(tip?.textContent).toBe('<b>x</b>: 2 to a & b');
    expect(tip?.innerHTML).toBe('&lt;b&gt;x&lt;/b&gt;: 2 to a &amp; b');
  });
});
