import { describe, expect, it } from "vitest";
import { createBoard } from "./create";
import { History } from "./history";
import { addEntity, addPhase, moveEntities, removePhase, setPhase } from "./ops";

const start = () => addEntity(createBoard({ id: "h" }), { kind: "player", team: "A" }, 0, { x: 10, y: 10 }).doc;

describe("History (criterion 8)", () => {
  it("undoes and redoes every action, phase operations included", () => {
    const h = new History(start());
    const s0 = h.doc;
    h.apply("Aggiungi fase", (d) => addPhase(d).doc);
    const s1 = h.doc;
    h.apply("Durata", (d) => setPhase(d, 1, { duration: 4 }));
    const s2 = h.doc;
    h.apply("Elimina fase", (d) => removePhase(d, 1));
    expect(h.doc.phases).toHaveLength(1);

    expect(h.undoLabel).toBe("Elimina fase");
    expect(h.undo()).toBe(s2);
    expect(h.undo()).toBe(s1);
    expect(h.undo()).toBe(s0);
    expect(h.canUndo).toBe(false);
    expect(h.redo()).toBe(s1);
    expect(h.redoLabel).toBe("Durata");
    expect(h.redo()).toBe(s2);
  });

  it("records nothing when an action changes nothing", () => {
    const h = new History(start());
    h.apply("Niente", (d) => d);
    expect(h.canUndo).toBe(false);
  });

  it("a new action clears the redo branch", () => {
    const h = new History(start());
    h.apply("Fase", (d) => addPhase(d).doc);
    h.undo();
    h.apply("Durata", (d) => setPhase(d, 0, { hold: 2 }));
    expect(h.canRedo).toBe(false);
  });

  it("a drag is one action, however many moves it has", () => {
    const h = new History(start());
    const before = h.doc;
    h.begin();
    for (let x = 11; x <= 30; x++) h.update((d) => moveEntities(d, 0, { a1: { x, y: 10 } }));
    expect(h.canUndo).toBe(false); // still dragging
    h.end("Sposta");
    expect(h.doc.phases[0]!.positions.a1).toEqual({ x: 30, y: 10 });
    expect(h.undo()).toBe(before);
    expect(h.canUndo).toBe(false);
  });

  it("a cancelled drag restores the start, an empty drag records nothing", () => {
    const h = new History(start());
    const before = h.doc;
    h.begin();
    h.update((d) => moveEntities(d, 0, { a1: { x: 50, y: 50 } }));
    expect(h.cancel()).toBe(before);
    h.begin();
    h.end("Sposta");
    expect(h.canUndo).toBe(false);
  });

  it("starting another action or undoing ends or cancels a pending gesture", () => {
    const h = new History(start());
    h.begin();
    h.update((d) => moveEntities(d, 0, { a1: { x: 20, y: 20 } }));
    h.apply("Fase", (d) => addPhase(d).doc);
    expect(h.undo().phases).toHaveLength(1);
    expect(h.undo().phases[0]!.positions.a1).toEqual({ x: 10, y: 10 });
  });

  it("keeps at most `limit` entries and resets on load", () => {
    const h = new History(start(), 3);
    for (let k = 1; k <= 5; k++) h.apply(`d${k}`, (d) => setPhase(d, 0, { hold: k }));
    let undos = 0;
    while (h.canUndo) {
      h.undo();
      undos++;
    }
    expect(undos).toBe(3);
    expect(h.doc.phases[0]!.hold).toBe(2);
    h.reset(createBoard());
    expect(h.canUndo || h.canRedo).toBe(false);
  });
});
