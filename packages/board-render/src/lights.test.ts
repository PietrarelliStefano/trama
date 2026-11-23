import { createBoard, sceneAt, type BoardDoc } from "@trama/board-core";
import { describe, expect, it } from "vitest";
import { buildDrawList } from "./draw";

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
});
