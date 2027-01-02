/**
 * Network: test-case analysis (spec: specs/issue-8.md, C10)
 *
 * Tooltip hooks:  node and edge tooltips share one `#tooltip-<id>` element
 *                 (both hooks are called with the same id at the top level);
 *                 it is removed on unmount and mounting does not throw.
 * Redraw lifecycle (#10) is covered in Network.effects.test.tsx.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';

import Network from '.';
import edges from './edges.json';
import nodes from './nodes.json';

const S = { width: '400px', height: '200px' };
const NODE_DEF = { idKey: 'name', tooltip: {} };
const EDGE_DEF = { sourceKey: 'source', targetKey: 'target', tooltip: {} };
const count = (id: string): number => document.querySelectorAll(`[id="tooltip-${id}"]`).length;

describe('Network tooltip lifecycle', () => {
  beforeEach(() => {
    document.querySelectorAll('[id^="tooltip"]').forEach((el) => el.remove());
  });

  it('C10: node and edge tooltips share one element that is removed on unmount', () => {
    let unmount = () => {};
    const mount = () => {
      ({ unmount } = render(<Network id='net' nodes={nodes} edges={edges} nodeDef={NODE_DEF} edgeDef={EDGE_DEF} style={S} />));
    };

    expect(mount).not.toThrow();
    const mounted = count('net');
    unmount();

    expect({ mounted, unmounted: count('net') }).toStrictEqual({ mounted: 1, unmounted: 0 });
  });
});

describe('Network edge keys (#20)', () => {
  const NODES = [{ name: 'a' }, { name: 'b' }, { name: 'c' }];
  const lines = () => document.querySelectorAll('svg g path.fill-none').length;

  it('custom sourceKey/targetKey link nodes without throwing', () => {
    const custom = [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }];
    expect(() =>
      render(<Network id='ek1' nodes={NODES} edges={custom} nodeDef={{ idKey: 'name' }} edgeDef={{ sourceKey: 'from', targetKey: 'to' }} style={S} />)
    ).not.toThrow();
    expect(lines()).toBe(2);
  });

  it("does not mutate the caller's edges array or objects", () => {
    const custom = [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }];
    const snapshot = structuredClone(custom);
    const ref0 = custom[0];
    render(<Network id='ek2' nodes={NODES} edges={custom} nodeDef={{ idKey: 'name' }} edgeDef={{ sourceKey: 'from', targetKey: 'to' }} style={S} />);
    expect(custom).toStrictEqual(snapshot);
    expect(custom[0]).toBe(ref0);
  });

  it('defaults to source/target with idKey id', () => {
    const idNodes = [{ id: '1' }, { id: '2' }];
    expect(() =>
      render(<Network id='ek3' nodes={idNodes} edges={[{ source: '1', target: '2' }]} nodeDef={{ idKey: 'id' }} edgeDef={{}} style={S} />)
    ).not.toThrow();
    expect(lines()).toBe(1);
  });
});

describe('Network dangling edges (#183)', () => {
  it('still draws an isolated node when every edge is dropped', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const { container } = render(
        <Network
          id='net-isolated'
          nodes={[{ id: 'a' }]}
          edges={[{ source: 'a', target: 'z' }, { source: 'a' }]}
          nodeDef={{ idKey: 'id' }}
          edgeDef={{}}
          style={S}
        />
      );

      expect(container.querySelectorAll('path.fill-black')).toHaveLength(1);
      expect(container.querySelectorAll('path.fill-none')).toHaveLength(0);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('node id "z"'));
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('for "target"'));
    } finally {
      warn.mockRestore();
    }
  });

  it.each(['development', 'production'])('draws only valid edges in %s', (env) => {
    vi.stubEnv('NODE_ENV', env);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const { container } = render(
        <Network
          id={`net-dangling-${env}`}
          nodes={[{ id: 0 }, { id: 1 }, { id: 2 }]}
          edges={[
            { from: 0, to: 1, weight: 2, className: 'valid-first' },
            { from: 0, to: 3, weight: 100, className: 'missing-target' },
            { from: 4, to: 1, weight: 100, className: 'missing-source' },
            { from: 1, to: 2, weight: 4, className: 'valid-last' },
          ]}
          nodeDef={{ idKey: 'id' }}
          edgeDef={{ sourceKey: 'from', targetKey: 'to', size: { key: 'weight', min: 1, max: 5 } }}
          style={S}
        />
      );

      expect(container.querySelectorAll('path.fill-black')).toHaveLength(3);
      expect(container.querySelectorAll('path.fill-none')).toHaveLength(2);
      expect(container.querySelector('path.valid-first')).toHaveAttribute('stroke-width', '1');
      expect(container.querySelector('path.valid-last')).toHaveAttribute('stroke-width', '5');
      if (env === 'development') {
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('node id "3"'));
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('node id "4"'));
      } else {
        expect(warn).not.toHaveBeenCalled();
      }
    } finally {
      warn.mockRestore();
      vi.unstubAllEnvs();
    }
  });
});

describe('Network default tooltip HTML escaping', () => {
  beforeEach(() => {
    document.querySelectorAll('[id^="tooltip"]').forEach((el) => el.remove());
  });

  it('escapes markup in node ids and in each link endpoint, leaving the " -> " separator as text', () => {
    render(
      <Network
        id='net-esc'
        nodes={[{ name: '<b>x</b>' }, { name: 'a & b' }]}
        edges={[{ source: '<b>x</b>', target: 'a & b' }]}
        nodeDef={{ idKey: 'name', tooltip: {} }}
        edgeDef={{ sourceKey: 'source', targetKey: 'target', tooltip: {} }}
        style={S}
      />
    );

    const node = document.querySelector('#net-esc path.fill-black');
    if (!node) throw new Error('no node');
    fireEvent.mouseOver(node);
    const tip = document.getElementById('tooltip-net-esc');
    expect(tip?.querySelector('b')).toBeNull();
    expect(tip?.textContent).toBe('<b>x</b>');
    expect(tip?.innerHTML).toBe('&lt;b&gt;x&lt;/b&gt;');

    const edge = document.querySelector('#net-esc path.fill-none');
    if (!edge) throw new Error('no edge');
    fireEvent.mouseOver(edge);
    expect(tip?.querySelector('b')).toBeNull();
    // Endpoints are escaped; the " -> " separator is real text (jsdom may
    // serialize the '>' as &gt; when reading innerHTML).
    expect(tip?.textContent).toBe('<b>x</b> -> a & b');
    expect(tip?.innerHTML).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(tip?.innerHTML).toContain('a &amp; b');
    expect(tip?.innerHTML).not.toContain('&amp;lt;');
    expect(tip?.innerHTML).not.toContain('&amp;amp;');
  });
});
