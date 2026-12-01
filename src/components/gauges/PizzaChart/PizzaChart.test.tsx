import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';

import PizzaChart from '.';

describe('PizzaChart default tooltip HTML escaping', () => {
  beforeEach(() => {
    document.querySelectorAll('[id^="tooltip"]').forEach((el) => el.remove());
  });

  it('escapes markup in the metric key and value and keeps the wrapping div', () => {
    render(
      <PizzaChart
        id='pizza-esc'
        data={{ '<b>x</b>': 'a & b' }}
        metrics={[{ key: '<b>x</b>' }]}
        tooltip={{}}
        style={{ width: '400px', height: '200px' }}
      />
    );
    const slice = document.querySelector('#pizza-esc path.fill-gray-200');
    if (!slice) throw new Error('no slice');
    fireEvent.mouseEnter(slice);
    const tip = document.getElementById('tooltip-pizza-esc');
    expect(tip?.querySelector('b')).toBeNull();
    expect(tip?.querySelector('div')?.className).toBe('text-gray-800');
    expect(tip?.textContent).toBe('<b>x</b> = a & b');
    expect(tip?.innerHTML).toBe(
      '<div class="text-gray-800">&lt;b&gt;x&lt;/b&gt; = a &amp; b</div>'
    );
  });
});
