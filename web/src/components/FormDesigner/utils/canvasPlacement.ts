type Point = { readonly x: number; readonly y: number };
type VerticalBounds = { readonly top: number; readonly bottom: number };
type Bounds = VerticalBounds & { readonly left: number; readonly right: number };

export type CanvasPlacement = { readonly index: number; readonly lineY: number | null };

function contains({ x, y }: Point, rect: Bounds) {
  return x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;
}

/**
 * Rows are in layout order. Each row's upper half inserts before it; its lower
 * half inserts after it. Gaps between rows resolve to the same shared slot.
 */
export function resolveCanvasPlacement(
  point: Point,
  viewport: Bounds,
  rows: readonly VerticalBounds[],
): CanvasPlacement | null {
  if (!contains(point, viewport)) return null;
  if (!rows.length) return { index: 0, lineY: null };

  const before = rows.findIndex(({ top, bottom }) => point.y < (top + bottom) / 2);
  const index = before === -1 ? rows.length : before;
  const previous = rows[index - 1];
  const next = rows[index];
  const lineY =
    previous && next ? (previous.bottom + next.top) / 2 : next ? next.top - 4 : previous.bottom + 4;
  return { index, lineY };
}

const edgeSize = 44;
const maximumSpeed = 17;

export function canvasScrollStep(point: Point, viewport: Bounds): number {
  if (!contains(point, viewport)) return 0;
  const edge = Math.min(edgeSize, (viewport.bottom - viewport.top) / 3);
  const ratio = Math.max(0, 1 - Math.min(point.y - viewport.top, viewport.bottom - point.y) / edge);
  if (!ratio) return 0;
  const direction = point.y - viewport.top < viewport.bottom - point.y ? -1 : 1;
  return direction * Math.max(1, Math.round(maximumSpeed * ratio ** 2));
}
