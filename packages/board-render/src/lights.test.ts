import { createBoard, sceneAt, stillScene, type BoardDoc } from "@trama/board-core";
import { describe, expect, it } from "vitest";
import { buildDrawList, FOCUS_PULSE, hasLightEffects } from "./draw";

function board(style: "focus" | "lightShaft"): BoardDoc {
  const doc = createBoard({ id: "b", now: "2026-11-23T10:00:00.000Z" });
  doc.entities = [{ id: "p1", kind: "player", team: "A", label: "9" }];
  doc.phases = [
    {
      id: "f1",
      duration: 0,
      hold: 3,
      positions: { p1: { x: 50, y: 34 } },
      annotations: [{ id: "s", type: "spotlight", target: "p1", style }],
    },
    {
      id: "f2",
      duration: 2,
      hold: 3,
      positions: { p1: { x: 60, y: 30 } },
      annotations: [{ id: "s", type: "spotlight", target: "p1", style }],
    },
  ];
  return doc;
}

describe("lights of Focus and Faro", () => {
  it("move with the instant, and the same instant gives the same picture", () => {
    for (const style of ["focus", "lightShaft"] as const) {
      const doc = board(style);
      const at = (t: number) => JSON.stringify(buildDrawList(sceneAt(doc, t)));
      expect(at(1)).toBe(at(1));
      expect(at(0.2)).not.toBe(at(1));
    }
  });

  it("pulse on a still board with the effects clock, and only then", () => {
    for (const style of ["focus", "lightShaft"] as const) {
      const scene = stillScene(board(style), 0);
      expect(hasLightEffects(scene)).toBe(true);
      const at = (effectsTime?: number) =>
        JSON.stringify(buildDrawList(scene, effectsTime === undefined ? {} : { effectsTime }));
      expect(at()).toBe(at(scene.t));
      expect(at(0.3)).not.toBe(at(0.9));
    }
    const plain = createBoard();
    expect(hasLightEffects(stillScene(plain, 0))).toBe(false);
  });

  it("the Focus sends out a ring that widens and fades once per pulse", () => {
    const scene = stillScene(board("focus"), 0);
    const ring = (t: number) => {
      const rings = buildDrawList(scene, { effectsTime: t }).primitives.filter(
        (p) => p.t === "circle" && p.fill === "none" && p.opacity !== undefined && p.opacity < 0.75,
      );
      return rings[0] as { r: number; opacity: number };
    };
    const early = ring(0.1 * FOCUS_PULSE);
    const late = ring(0.8 * FOCUS_PULSE);
    expect(late.r).toBeGreaterThan(early.r);
    expect(late.opacity).toBeLessThan(early.opacity);
    expect(ring(FOCUS_PULSE + 0.1 * FOCUS_PULSE).r).toBeCloseTo(early.r, 6);
  });
});
