/**
 * Reordering phases by dragging their tiles in the strip (docs/BOARDMIND_PROGETTAZIONE.md §16.1).
 * Pure helpers: the element measures the tiles and feeds the numbers here.
 */

/** Horizontal extent of a tile, in client pixels. */
export interface TileSpan {
  left: number;
  width: number;
}

/**
 * Gap the pointer is over: 0 = before the first tile, `spans.length` = after the last one.
 * A gap is chosen by the tiles' centres, so the pointer has to pass half a tile to move on.
 */
export function dropSlot(spans: readonly TileSpan[], x: number): number {
  let slot = 0;
  for (const s of spans) if (x > s.left + s.width / 2) slot++;
  return slot;
}

/** Index the dragged phase gets once it is taken out of `from` and put in `slot`. */
export function slotToIndex(from: number, slot: number): number {
  return slot > from ? slot - 1 : slot;
}

/** Pointer travel, in CSS pixels, before a press on a tile becomes a drag (mouse and pen). */
export const TILE_DRAG_PX = 6;
/** On touch the strip scrolls sideways: a drag starts only after holding the tile still. */
export const TILE_HOLD_MS = 300;
/** Distance from the strip edges, in pixels, where dragging scrolls it. */
export const EDGE_SCROLL_PX = 28;

/** Pixels to scroll the strip by in one move: negative near the left edge, positive near the right. */
export function edgeScroll(left: number, right: number, x: number): number {
  if (x < left + EDGE_SCROLL_PX) return -Math.ceil((left + EDGE_SCROLL_PX - x) / 2);
  if (x > right - EDGE_SCROLL_PX) return Math.ceil((x - (right - EDGE_SCROLL_PX)) / 2);
  return 0;
}
