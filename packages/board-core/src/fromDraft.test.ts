import { describe, expect, it } from "vitest";
import { boardFromDraft, type BoardDraft } from "./fromDraft";
import { sceneAt } from "./scene";

const draft: BoardDraft = {
  title: "Uscita a 3",
  pitch: "half",
  entities: [
    { id: "a1", kind: "goalkeeper", team: "A", label: "1" },
    { id: "a2", kind: "player", team: "A", label: "6" },
    { id: "a2", kind: "player", team: "A", label: "4" },
    { id: "b9", kind: "player", team: "B", label: "9" },
    { id: "ball", kind: "ball", team: null, label: "" },
    { id: "ball2", kind: "ball", team: null, label: "" },
    { id: "ghost", kind: "player", team: "B", label: "" },
  ],
  phases: [
    {
      caption: "Il portiere riceve",
      positions: [
        { id: "a1", x: 3, y: 34 },
        { id: "a2", x: 12, y: 20 },
        { id: "a2x", x: 12, y: 48 },
        { id: "b9", x: 200, y: 34 },
        { id: "ball", x: 3, y: 34 },
        { id: "nobody", x: 1, y: 1 },
      ],
      ball: { owner: "a1", passTo: null },
      arrows: [{ style: "run", from: "a2", fromX: 0, fromY: 0, to: null, toX: 8, toY: 12 }],
    },
    {
      caption: "Passaggio al centrale",
      positions: [{ id: "a2", x: 10, y: 14 }],
      ball: { owner: "a1", passTo: "a2" },
      arrows: [{ style: "pass", from: "a1", fromX: 0, fromY: 0, to: "a2", toX: 0, toY: 0 }],
    },
  ],
};

describe("board from the AI's draft (lavagna da testo)", () => {
  it("makes a valid board/2: unique ids, one ball, positions kept inside, the unplaced dropped", () => {
    const doc = boardFromDraft(draft, { id: "b1", now: "2026-11-23T10:00:00.000Z" });
    expect(doc.schema).toBe("board/3");
    expect(doc.pitch).toMatchObject({ kind: "half", w: 52.5, h: 68 });
    expect(doc.entities.map((e) => e.id)).toEqual(["a1", "a2", "a2x", "b9", "ball"]);
    expect(doc.entities.filter((e) => e.kind === "ball")).toHaveLength(1);
    expect(doc.phases[0]!.positions.b9).toEqual({ x: 57.5, y: 34 });
    // Who is not placed in a phase stays where they were.
    expect(doc.phases[1]!.positions.a1).toEqual({ x: 3, y: 34 });
    expect(doc.phases[1]!.positions.a2).toEqual({ x: 10, y: 14 });
    expect(doc.phases[1]!.ball).toEqual({ type: "pass", from: "a1", to: "a2" });
    expect(doc.phases[0]!.annotations[0]).toMatchObject({ type: "arrow", from: { entity: "a2" }, to: { x: 8, y: 12 } });
    expect(doc.phases[1]!.caption).toBe("Passaggio al centrale");
    // The engine can play it.
    expect(() => sceneAt(doc, 1)).not.toThrow();
  });
});
