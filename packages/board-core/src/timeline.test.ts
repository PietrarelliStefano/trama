import { describe, expect, it } from "vitest";
import { createBoard } from "./create";
import { locate, moveDuration, phaseStart, totalDuration } from "./timeline";
import type { BoardDoc, Phase } from "./types";

function board(slots: Array<[duration: number, hold: number]>): BoardDoc {
  const doc = createBoard({ id: "t" });
  doc.phases = slots.map(([duration, hold], i): Phase => ({
    id: `f${i}`,
    duration,
    hold,
    positions: {},
    annotations: [],
  }));
  return doc;
}

describe("timeline (§5.1)", () => {
  // Phase 0: hold 1 (its duration 9 is ignored). Phase 1: 2 + 0.5. Phase 2: 0 (cut) + 1. Phase 3: 1 + 0.
  const doc = board([
    [9, 1],
    [2, 0.5],
    [0, 1],
    [1, 0],
  ]);

  it("phase 0 counts only its hold", () => {
    expect(moveDuration(doc, 0)).toBe(0);
    expect(moveDuration(doc, 1)).toBe(2);
    expect(totalDuration(doc)).toBe(1 + 2.5 + 1 + 1);
  });

  it("knows where each phase starts", () => {
    expect([0, 1, 2, 3].map((i) => phaseStart(doc, i))).toEqual([0, 1, 3.5, 4.5]);
  });

  it.each([
    [0, 0, 1],
    [0.99, 0, 1],
    [1, 1, 0], // a boundary belongs to the phase that starts there, with p = 0
    [2, 1, 0.5],
    [3, 1, 1], // hold
    [3.5, 2, 1], // duration 0: hard cut, already arrived
    [4.5, 3, 0],
    [5, 3, 0.5],
    [5.5, 3, 1],
  ])("t = %f → phase %i, p = %f", (t, index, p) => {
    const at = locate(doc, t);
    expect(at.index).toBe(index);
    expect(at.p).toBeCloseTo(p, 10);
  });

  it("clamps t to the board", () => {
    expect(locate(doc, -3)).toEqual({ t: 0, index: 0, p: 1, start: 0 });
    expect(locate(doc, 99)).toEqual({ t: 5.5, index: 3, p: 1, start: 4.5 });
    expect(locate(doc, Number.NaN).t).toBe(0);
  });

  it("handles a single phase without hold", () => {
    const one = board([[0, 0]]);
    expect(totalDuration(one)).toBe(0);
    expect(locate(one, 1)).toEqual({ t: 0, index: 0, p: 1, start: 0 });
  });

  it("skips phases that take no time", () => {
    const d = board([
      [0, 1],
      [0, 0],
      [2, 0],
    ]);
    expect(locate(d, 1).index).toBe(2);
  });
});
