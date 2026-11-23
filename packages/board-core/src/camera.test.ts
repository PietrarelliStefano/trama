import { describe, expect, it } from "vitest";
import { cameraAt, cameraRect, phaseCameras } from "./camera";
import { createBoard } from "./create";
import { sceneAt } from "./scene";
import type { BoardDoc } from "./types";

function board(): BoardDoc {
  const doc = createBoard({ id: "b", now: "2026-11-23T10:00:00.000Z" });
  doc.entities = [
    { id: "p", kind: "player", team: "A" },
    { id: "ball", kind: "ball" },
  ];
  doc.phases = [
    {
      id: "f1",
      duration: 0,
      hold: 1,
      positions: { p: { x: 20, y: 30 }, ball: { x: 20, y: 30 } },
      annotations: [],
      ball: { type: "carry", owner: "p" },
    },
    {
      id: "f2",
      duration: 2,
      hold: 1,
      positions: { p: { x: 80, y: 40 } },
      annotations: [],
      ball: { type: "carry", owner: "p" },
      camera: { mode: "ball", zoom: 2 },
    },
    {
      id: "f3",
      duration: 2,
      hold: 1,
      positions: { p: { x: 90, y: 34 } },
      annotations: [],
      camera: { mode: "frame", x: 70, y: 10, w: 35, h: 48 },
    },
    { id: "f4", duration: 2, hold: 1, positions: { p: { x: 95, y: 34 } }, annotations: [] },
  ];
  return doc;
}

describe("phase camera (board/3)", () => {
  it("is absent when no phase has one: the whole pitch, as before", () => {
    const doc = board();
    for (const p of doc.phases) delete p.camera;
    expect(sceneAt(doc, 3).camera).toBeUndefined();
  });

  it("keeps the previous phase's camera, the whole pitch before the first", () => {
    expect(phaseCameras(board()).map((c) => c.mode)).toEqual(["fit", "ball", "frame", "frame"]);
  });

  it("follows the ball with the zoom, kept inside the pitch", () => {
    const pitch = board().pitch;
    expect(cameraRect({ mode: "ball", zoom: 2 }, pitch, { x: 50, y: 34 })).toEqual({ x: 23.75, y: 17, w: 52.5, h: 34 });
    expect(cameraRect({ mode: "ball", zoom: 2 }, pitch, { x: 100, y: 2 })).toEqual({ x: 52.5, y: 0, w: 52.5, h: 34 });
    expect(cameraRect({ mode: "frame", x: -10, y: 0, w: 2, h: 2 }, pitch, undefined)).toMatchObject({
      x: 0,
      w: 8,
      h: 8,
    });
  });

  it("moves from one phase's frame to the next with the players, the same at the same instant", () => {
    const doc = board();
    expect(cameraAt(doc, 0, 1, { x: 20, y: 30 })).toEqual({ x: 0, y: 0, w: 105, h: 68 });
    const start = sceneAt(doc, 1).camera!;
    const middle = sceneAt(doc, 2).camera!;
    const reached = sceneAt(doc, 3.2).camera!;
    expect(start).toEqual({ x: 0, y: 0, w: 105, h: 68 });
    expect(middle.w).toBeLessThan(105);
    expect(middle.w).toBeGreaterThan(52.5);
    expect(reached.w).toBe(52.5);
    expect(sceneAt(doc, 2)).toEqual(sceneAt(doc, 2));
    // Phase 4 has no camera: it keeps the frame of phase 3.
    expect(sceneAt(doc, 100).camera).toEqual({ x: 70, y: 10, w: 35, h: 48 });
  });
});
