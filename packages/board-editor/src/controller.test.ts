import {
  boardWithFormations,
  createBoard,
  positionAt,
  sceneAt,
  totalDuration,
  validateBoard,
  type BoardDoc,
} from "@trama/board-core";
import { describe, expect, it } from "vitest";
import { EditorController } from "./controller";
import { TOOLS } from "./tools";

function valid(doc: BoardDoc) {
  const r = validateBoard(doc);
  expect(r.ok ? [] : r.errors).toEqual([]);
}

/** A press-move-release in metres. */
function drag(c: EditorController, from: { x: number; y: number }, to: { x: number; y: number }, mods = {}) {
  c.pointerDown(from, mods);
  for (let k = 1; k <= 4; k++)
    c.pointerMove({ x: from.x + ((to.x - from.x) * k) / 4, y: from.y + ((to.y - from.y) * k) / 4 }, mods);
  c.pointerUp(to, mods);
}
const click = (c: EditorController, p: { x: number; y: number }, mods = {}) => {
  c.pointerDown(p, mods);
  c.pointerUp(p, mods);
};

describe("placing entities", () => {
  it("adds players on the 0.5 m grid with the next shirt number, and keeps the tool", () => {
    const c = new EditorController(createBoard());
    c.setTool("playerA");
    click(c, { x: 10.2, y: 20.3 });
    click(c, { x: 30, y: 30 });
    expect(c.doc.entities).toEqual([
      { id: "a1", kind: "player", team: "A", label: "1" },
      { id: "a2", kind: "player", team: "A", label: "2" },
    ]);
    expect(c.doc.phases[0]!.positions.a1).toEqual({ x: 10, y: 20.5 });
    expect(c.selection.entities).toEqual(["a2"]);
    expect(c.toolId).toBe("playerA");
    valid(c.doc);
  });

  it("adds the jollies' team when needed, and goalkeepers to the team without one", () => {
    const c = new EditorController(createBoard());
    c.setTool("jolly");
    click(c, { x: 52, y: 34 });
    expect(c.doc.teams.map((t) => t.id)).toEqual(["A", "B", "N"]);
    c.setTool("goalkeeper");
    click(c, { x: 3, y: 34 });
    click(c, { x: 102, y: 34 });
    expect(c.doc.entities.filter((e) => e.kind === "goalkeeper").map((e) => e.team)).toEqual(["A", "B"]);
    valid(c.doc);
  });

  it("can place every kind of tool without breaking the board", () => {
    const c = new EditorController(createBoard());
    for (const def of TOOLS.filter((t) => t.tool.kind === "entity")) {
      c.setTool(def.id);
      click(c, { x: 10 + Math.random() * 80, y: 10 + Math.random() * 50 });
    }
    expect(c.doc.entities).toHaveLength(TOOLS.filter((t) => t.tool.kind === "entity").length);
    valid(c.doc);
  });

  it("keeps placements within 5 m of the pitch", () => {
    const c = new EditorController(createBoard());
    c.setTool("cone");
    click(c, { x: -20, y: 90 });
    expect(c.doc.phases[0]!.positions.cono1).toEqual({ x: -5, y: 73 });
  });
});

describe("selecting and moving", () => {
  const board = () => new EditorController(boardWithFormations("4-3-3", "4-4-2"));

  it("drags a player as one undoable action, snapped to the grid", () => {
    const c = board();
    const start = positionAt(c.doc, "a9", 0)!;
    drag(c, start, { x: start.x + 5.2, y: start.y - 3.1 });
    expect(c.doc.phases[0]!.positions.a9).toEqual({ x: start.x + 5, y: start.y - 3 });
    expect(c.history.undoLabel).toBe("Sposta");
    c.undo();
    expect(c.doc.phases[0]!.positions.a9).toEqual(start);
    expect(c.history.canUndo).toBe(false);
  });

  it("Alt disables snapping during a drag", () => {
    const c = board();
    const start = positionAt(c.doc, "a9", 0)!;
    drag(c, start, { x: start.x + 5.23, y: start.y }, { alt: true });
    expect(c.doc.phases[0]!.positions.a9!.x).toBeCloseTo(start.x + 5.23);
  });

  it("a click without moving selects and records nothing", () => {
    const c = board();
    click(c, positionAt(c.doc, "a9", 0)!);
    expect(c.selection.entities).toEqual(["a9"]);
    expect(c.history.canUndo).toBe(false);
  });

  it("selects with a box, adds with Shift, and moves the group together", () => {
    const c = board();
    drag(c, { x: 10, y: 0 }, { x: 18, y: 68 }); // the back four of team A
    expect(c.selection.entities.sort()).toEqual(["a2", "a3", "a5", "a6"]);
    click(c, positionAt(c.doc, "a4", 0)!, { shift: true });
    expect(c.selection.entities).toContain("a4");
    const before = c.selection.entities.map((id) => positionAt(c.doc, id, 0)!);
    const grab = positionAt(c.doc, "a5", 0)!;
    drag(c, grab, { x: grab.x + 4, y: grab.y });
    c.selection.entities.forEach((id, k) =>
      expect(positionAt(c.doc, id, 0)).toMatchObject({ x: before[k]!.x + 4, y: before[k]!.y }),
    );
    expect(c.history.undoLabel).toBe("Sposta");
  });

  it("moving in a later phase creates the movement of that phase only", () => {
    const c = board();
    c.addPhase();
    expect(c.phase).toBe(1);
    const start = positionAt(c.doc, "a9", 0)!;
    drag(c, start, { x: start.x + 10, y: start.y });
    expect(c.doc.phases[0]!.positions.a9).toEqual(start);
    expect(c.doc.phases[1]!.positions.a9).toEqual({ x: start.x + 10, y: start.y });
    const mid = sceneAt(c.doc, c.doc.phases[0]!.hold + 1).entities.find((e) => e.id === "a9")!;
    expect(mid.x).toBeCloseTo(start.x + 5);
  });

  it("deletes and duplicates the selection, with undo", () => {
    const c = board();
    click(c, positionAt(c.doc, "b9", 0)!);
    c.duplicateSelection();
    expect(c.selection.entities).toHaveLength(1);
    expect(c.doc.entities).toHaveLength(23);
    c.key("Delete");
    expect(c.doc.entities).toHaveLength(22);
    c.key("z", { meta: true });
    expect(c.doc.entities).toHaveLength(23);
    c.key("z", { meta: true, shift: true });
    expect(c.doc.entities).toHaveLength(22);
  });
});

describe("curved paths", () => {
  it("drags the control point of the selected player's curve as one undoable step", () => {
    const c = new EditorController(boardWithFormations("4-3-3", "4-4-2"));
    c.addPhase();
    const from = positionAt(c.doc, "a9", 0)!;
    drag(c, from, { x: from.x + 10, y: from.y });
    c.toggleCurve("a9", true);
    click(c, positionAt(c.doc, "a9", 1)!);
    const handle = c.viaHandle()!;
    expect(handle.id).toBe("a9");
    drag(c, handle.via, { x: handle.via.x + 2, y: handle.via.y + 4 });
    expect(c.doc.phases[1]!.motion!.a9!.via).toEqual({ x: handle.via.x + 2, y: handle.via.y + 4 });
    expect(c.history.undoLabel).toBe("Percorso curvo");
    valid(c.doc);
    c.undo();
    expect(c.doc.phases[1]!.motion!.a9!.via).toEqual(handle.via);
  });

  it("no handle on the first phase, with a straight path or with several players selected", () => {
    const c = new EditorController(boardWithFormations("4-3-3", "4-4-2"));
    click(c, positionAt(c.doc, "a9", 0)!);
    expect(c.viaHandle()).toBeNull();
    c.addPhase();
    click(c, positionAt(c.doc, "a9", 1)!);
    expect(c.viaHandle()).toBeNull();
  });
});

describe("arrows, passes, zones and text", () => {
  const board = () => new EditorController(boardWithFormations("4-3-3", "4-4-2"));

  it("draws a run arrow anchored to the player it starts from", () => {
    const c = board();
    c.setTool("run");
    const a9 = positionAt(c.doc, "a9", 0)!;
    drag(c, a9, { x: 70, y: 20 });
    const ann = c.doc.phases[0]!.annotations[0]!;
    expect(ann).toMatchObject({ type: "arrow", style: "run", from: { entity: "a9" }, to: { x: 70, y: 20 } });
    expect(c.selection.annotation).toBe(ann.id);
    valid(c.doc);
  });

  it("ignores arrows too short to mean anything", () => {
    const c = board();
    c.setTool("run");
    drag(c, { x: 60, y: 10 }, { x: 60.3, y: 10.2 });
    expect(c.doc.phases[0]!.annotations).toEqual([]);
  });

  it("«muovi lungo la freccia» moves the player in the next phase and carries the arrow there", () => {
    const c = board();
    c.setTool("dribble");
    const a9 = positionAt(c.doc, "a9", 0)!;
    drag(c, a9, { x: 70, y: 30 });
    c.addEntityAt({ kind: "ball" }, { x: 48, y: 34 });
    c.setTool("select");
    const id = c.doc.phases[0]!.annotations[0]!.id;
    c.moveAlongArrow(id);
    expect(c.phase).toBe(1);
    expect(c.doc.phases[1]!.positions.a9).toEqual({ x: 70, y: 30 });
    expect(c.doc.phases[1]!.ball).toEqual({ type: "carry", owner: "a9" });
    expect(c.doc.phases[0]!.annotations).toEqual([]);
    expect(c.doc.phases[1]!.annotations[0]).toMatchObject({ style: "dribble", from: a9, to: { x: 70, y: 30 } });
    valid(c.doc);
  });

  it("a pass from player to player goes in the next phase, with its arrow (§7.2)", () => {
    const c = board();
    c.addEntityAt({ kind: "ball" }, { x: 30, y: 34 });
    c.setTool("pass");
    drag(c, positionAt(c.doc, "a4", 0)!, positionAt(c.doc, "a7", 0)!);
    expect(c.phase).toBe(1);
    expect(c.doc.phases[1]!.ball).toEqual({ type: "pass", from: "a4", to: "a7" });
    expect(c.doc.phases[1]!.annotations[0]).toMatchObject({
      style: "pass",
      from: { entity: "a4" },
      to: { entity: "a7" },
    });
    valid(c.doc);
    expect(totalDuration(c.doc)).toBeGreaterThan(2);
  });

  it("a pass released on empty grass does nothing", () => {
    const c = board();
    c.setTool("pass");
    drag(c, positionAt(c.doc, "a4", 0)!, { x: 60, y: 60 });
    expect(c.doc.phases).toHaveLength(1);
  });

  it("draws rectangle zones and closes polygon zones anchored to players", () => {
    const c = board();
    c.setTool("zoneRect");
    drag(c, { x: 60, y: 10 }, { x: 80, y: 30 });
    expect(c.doc.phases[0]!.annotations[0]).toMatchObject({
      type: "zone",
      shape: "rect",
      points: [
        { x: 60, y: 10 },
        { x: 80, y: 30 },
      ],
    });
    c.setTool("zonePolygon");
    for (const id of ["b2", "b5", "b6", "b3"]) click(c, positionAt(c.doc, id, 0)!);
    expect(c.preview()?.type).toBe("line");
    c.key("Enter");
    const poly = c.doc.phases[0]!.annotations[1]!;
    expect(poly).toMatchObject({
      type: "zone",
      shape: "polygon",
      points: [{ entity: "b2" }, { entity: "b5" }, { entity: "b6" }, { entity: "b3" }],
    });
    valid(c.doc);
  });

  it("adds text and spotlights, then edits them from the inspector", () => {
    const c = board();
    c.setTool("text");
    click(c, { x: 52, y: 5 });
    const t = c.selection.annotation!;
    c.updateAnnotation(t, { text: "Pressing alto" });
    expect(c.doc.phases[0]!.annotations[0]).toMatchObject({ type: "text", text: "Pressing alto", at: { x: 52, y: 5 } });
    c.setTool("spotlight");
    click(c, positionAt(c.doc, "a10", 0)!);
    expect(c.doc.phases[0]!.annotations[1]).toMatchObject({ type: "spotlight", target: "a10" });
  });

  it("drags an arrow's end onto a player to anchor it, and moves a free text", () => {
    const c = board();
    c.setTool("run");
    drag(c, { x: 60, y: 10 }, { x: 70, y: 10 });
    c.setTool("select");
    drag(c, { x: 70, y: 10 }, positionAt(c.doc, "b7", 0)!);
    expect(c.doc.phases[0]!.annotations[0]).toMatchObject({ to: { entity: "b7" } });
    c.setTool("text");
    click(c, { x: 50, y: 50 });
    drag(c, { x: 50, y: 50 }, { x: 55, y: 52 });
    expect(c.doc.phases[0]!.annotations[1]).toMatchObject({ at: { x: 55, y: 52 } });
  });
});

describe("phases and shortcuts", () => {
  it("N adds a phase after the current one, arrows move between phases", () => {
    const c = new EditorController(createBoard());
    c.key("n");
    c.key("N");
    expect(c.doc.phases).toHaveLength(3);
    expect(c.phase).toBe(2);
    c.key("ArrowLeft");
    expect(c.phase).toBe(1);
    c.key("ArrowRight");
    c.key("ArrowRight");
    expect(c.phase).toBe(2);
  });

  it("deletes, duplicates and reorders phases, all undoable (criterion 8)", () => {
    const c = new EditorController(createBoard());
    c.addPhase();
    c.setPhaseProps({ duration: 3, caption: "Uno" });
    c.duplicatePhase();
    expect(c.doc.phases.map((p) => p.caption)).toEqual([undefined, "Uno", "Uno"]);
    c.movePhase(2, 1);
    c.deletePhase(0);
    expect(c.doc.phases).toHaveLength(2);
    for (let k = 0; k < 5; k++) c.undo();
    expect(c.doc.phases).toHaveLength(1);
    expect(c.history.canUndo).toBe(false);
  });

  it("digits pick tools, Esc goes back to select then clears the selection", () => {
    const c = new EditorController(boardWithFormations("4-4-2", "4-4-2"));
    expect(c.key("3")).toBe(true);
    expect(c.toolId).toBe("playerB");
    c.key("Escape");
    expect(c.toolId).toBe("select");
    c.select({ entities: ["a1"] });
    c.key("Escape");
    expect(c.selection.entities).toEqual([]);
    expect(c.key("q")).toBe(false);
  });

  it("applies formations in the current phase and edits motion details", () => {
    const c = new EditorController(createBoard());
    c.applyFormation("A", "4-3-3");
    c.addPhase();
    c.applyFormation("A", "3-4-3");
    c.setMotion("a2", { start: 0.2 });
    c.toggleCurve("a2", true);
    expect(c.doc.phases[1]!.motion?.a2).toMatchObject({ start: 0.2, via: expect.any(Object) });
    c.setPresence("a2", "exit", true);
    c.setCarry("a9", true);
    expect(c.ballSummary()).toBe("conduce 9");
    valid(c.doc);
  });

  it("notifies subscribers on every change", () => {
    const c = new EditorController(createBoard());
    let n = 0;
    const off = c.subscribe(() => n++);
    c.setTool("cone");
    click(c, { x: 1, y: 1 });
    off();
    c.undo();
    expect(n).toBeGreaterThan(2);
    const after = n;
    c.redo();
    expect(n).toBe(after);
  });
});
