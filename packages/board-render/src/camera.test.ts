import { createBoard, sceneAt, type BoardDoc } from "@trama/board-core";
import { describe, expect, it } from "vitest";
import { buildDrawList } from "./draw";

function board(): BoardDoc {
  const doc = createBoard({ id: "b", now: "2026-11-23T10:00:00.000Z" });
  doc.entities = [{ id: "p", kind: "player", team: "A" }];
  doc.phases = [
    {
      id: "f1",
      duration: 0,
      hold: 1,
      positions: { p: { x: 80, y: 30 } },
      annotations: [],
      camera: { mode: "frame", x: 70, y: 10, w: 35, h: 48 },
    },
  ];
  return doc;
}

describe("drawing with the phase camera", () => {
  it("narrows the view to the camera's frame, unless asked to show the whole pitch", () => {
    const scene = sceneAt(board(), 0);
    const view = buildDrawList(scene).view;
    expect(view.x).toBeGreaterThan(60);
    expect(view.w).toBeLessThan(45);
    expect(buildDrawList(scene, { followCamera: false }).view.w).toBeGreaterThan(105);
  });

  it("turns the frame with the pitch in the portrait video", () => {
    const view = buildDrawList(sceneAt(board(), 0), { rotate: true }).view;
    // Landscape (70, 10, 35, 48) on a 105 m pitch → portrait (10, 0, 48, 35), plus the margin.
    expect(view.w).toBeGreaterThan(48);
    expect(view.h).toBeLessThan(40);
  });
});
