import { describe, expect, it } from "vitest";
import { dropSlot, EDGE_SCROLL_PX, edgeScroll, slotToIndex } from "./reorder";

const spans = [
  { left: 0, width: 100 },
  { left: 106, width: 100 },
  { left: 212, width: 160 },
];

describe("reordering phases in the strip", () => {
  it("picks the gap by the tiles' centres", () => {
    expect(dropSlot(spans, -20)).toBe(0);
    expect(dropSlot(spans, 49)).toBe(0);
    expect(dropSlot(spans, 51)).toBe(1);
    expect(dropSlot(spans, 157)).toBe(2);
    expect(dropSlot(spans, 291)).toBe(2);
    expect(dropSlot(spans, 293)).toBe(3);
    expect(dropSlot([], 10)).toBe(0);
  });

  it("turns a gap into the index after taking the phase out", () => {
    // Phase 0 dropped in the gap after phase 2 becomes the last one.
    expect(slotToIndex(0, 3)).toBe(2);
    // Dropped in its own gaps: it stays where it is.
    expect(slotToIndex(1, 1)).toBe(1);
    expect(slotToIndex(1, 2)).toBe(1);
    // Moving left.
    expect(slotToIndex(2, 0)).toBe(0);
    expect(slotToIndex(2, 1)).toBe(1);
  });

  it("scrolls the strip only near its edges", () => {
    expect(edgeScroll(0, 500, 250)).toBe(0);
    expect(edgeScroll(0, 500, EDGE_SCROLL_PX + 1)).toBe(0);
    expect(edgeScroll(0, 500, 0)).toBeLessThan(0);
    expect(edgeScroll(0, 500, 500)).toBeGreaterThan(0);
    expect(edgeScroll(0, 500, -40)).toBeLessThan(edgeScroll(0, 500, 10));
  });
});
