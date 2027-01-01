import { dragEnable } from 'd3-drag';
import { select } from 'd3-selection';
import 'd3-transition';
import { zoom, zoomIdentity, type D3ZoomEvent, type ZoomTransform } from 'd3-zoom';

type ZoomExtent = [[number, number], [number, number]];
type Gesture = { wheel?: ReturnType<typeof setTimeout> | null; moved?: boolean };
// d3-zoom has no cancel API. A wheel burst can reuse __zooming even after
// .on('.zoom', null), and its idle timer can clear a newer gesture's slot.
const activeGesture = (node: SVGSVGElement) => (node as SVGSVGElement & { __zooming?: Gesture }).__zooming;
const cancelInput = new WeakMap<SVGSVGElement, () => void>();

/** Leave the SVG ready to paint at its original scale (even if zoom is now disabled). */
export function resetChartZoom(node: SVGSVGElement | null) {
  if (!node) return;
  const svg = select(node);
  // Double-click zoom schedules an unnamed transition on the SVG itself.
  svg.interrupt();
  cancelInput.get(node)?.();
  cancelInput.delete(node);
  svg.on('.zoom', null).property('__zooming', null).property('__zoom', zoomIdentity);
}

export function bindChartZoom(
  node: SVGSVGElement,
  extent: ZoomExtent,
  scaleExtent: [number, number],
  onZoom: (transform: ZoomTransform) => void,
) {
  const wheelGestures = new Set<Gesture>();
  const pruneWheel = () => {
    for (const gesture of wheelGestures) {
      if (gesture.wheel == null) wheelGestures.delete(gesture);
    }
  };
  let cancelDrag: (() => void) | undefined;
  const behaviour = zoom<SVGSVGElement, unknown>()
    .extent(extent)
    .translateExtent(extent)
    .scaleExtent(scaleExtent)
    .on('start', (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
      const source = event.sourceEvent as MouseEvent | null;
      const view = source?.type === 'mousedown' ? source.view : null;
      if (!view) return;
      const windowSelection = select(view);
      const mouseup = windowSelection.on('mouseup.zoom');
      const gesture = activeGesture(node);
      cancelDrag = () => {
        // D3 installs drag capture on the window. Don't remove another
        // chart's handlers or run dragEnable again after a normal mouseup.
        if (!mouseup || windowSelection.on('mouseup.zoom') !== mouseup) return;
        windowSelection.on('mousemove.zoom mouseup.zoom', null);
        dragEnable(view, gesture?.moved ?? false);
      };
    })
    .on('zoom', (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
      const gesture = activeGesture(node);
      if (gesture?.wheel != null) wheelGestures.add(gesture);
      onZoom(event.transform);
    })
    .on('end', pruneWheel);
  select(node).call(behaviour);
  cancelInput.set(node, () => {
    for (const gesture of wheelGestures) {
      if (gesture.wheel != null) clearTimeout(gesture.wheel);
    }
    cancelDrag?.();
  });
}
