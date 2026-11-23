import { describe, expect, it } from "vitest";
import { createBoard } from "./create";
import { richBoard } from "./fixtures";
import {
  addAnnotation,
  addEntity,
  addPhase,
  clampToPitch,
  clearPosition,
  duplicateEntities,
  duplicatePhase,
  ensureTeam,
  freshIds,
  moveEntities,
  movePhase,
  nextId,
  positionAt,
  removeAnnotations,
  removeEntities,
  removePhase,
  setBall,
  setMotion,
  setPhase,
  setPitch,
  setPresence,
  setSettings,
  setTitle,
  snap,
  touch,
  updateAnnotation,
  updateEntity,
  updateTeam,
} from "./ops";
import { stillScene } from "./scene";
import type { BoardDoc } from "./types";
import { validateBoard } from "./validate";

function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object") {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}

/** Every operation runs on a frozen board (a mutation would throw) and must keep it valid. */
const base = () => deepFreeze(richBoard());
function valid(doc: BoardDoc): BoardDoc {
  const r = validateBoard(doc);
  expect(r.ok ? [] : r.errors).toEqual([]);
  return doc;
}

describe("ids and helpers", () => {
  it("finds the first free id across entities, phases and annotations", () => {
    const doc = base();
    expect(nextId(doc, "a")).toBe("a2");
    expect(nextId(doc, "f")).toBe("f5");
    expect(nextId(doc, "z")).toBe("z3");
    expect(freshIds(doc, "z", 3)).toEqual(["z3", "z4", "z5"]);
  });

  it("snaps to the 0.5 m grid and clamps to the pitch + 5 m", () => {
    expect([snap(10.26), snap(10.24), snap(-0.3)]).toEqual([10.5, 10, -0.5]);
    expect(clampToPitch({ w: 105, h: 68 }, { x: -9, y: 80 })).toEqual({ x: -5, y: 73 });
  });

  it("knows the position an entity shows in each phase", () => {
    const doc = base();
    expect(positionAt(doc, "a4", 0)).toEqual({ x: 16, y: 24, r: 45 });
    expect(positionAt(doc, "a4", 3)).toEqual({ x: 28, y: 18 });
    expect(positionAt(doc, "n1", 1)).toBeUndefined();
  });
});

describe("entities", () => {
  it("adds an entity in a phase, with a readable id", () => {
    const r = addEntity(base(), { kind: "player", team: "B", label: "7" }, 1, { x: 40, y: 30 });
    expect(r.id).toBe("b1"); // b9 exists, b1 is free
    expect(valid(r.doc).phases[1]!.positions.b1).toEqual({ x: 40, y: 30 });
    const cone = addEntity(base(), { kind: "cone" }, 0, { x: 1, y: 1 });
    expect(cone.id).toBe("cono1");
  });

  it("updates fields, and removes them with undefined", () => {
    const doc = valid(updateEntity(base(), "a6", { label: "8", rosterRef: undefined }));
    expect(doc.entities.find((e) => e.id === "a6")).toEqual({ id: "a6", kind: "player", team: "A", label: "8" });
  });

  it("moves entities in one phase; later phases without a position follow", () => {
    const doc = valid(moveEntities(base(), 0, { a6: { x: 33, y: 33 }, b9: { x: 26, y: 31 } }));
    expect(stillScene(doc, 2).entities.find((e) => e.id === "a6")).toMatchObject({ x: 33, y: 33 });
    expect(doc.phases[1]!.positions.b9).toEqual({ x: 20, y: 26 }); // b9 has its own position in phase 1
  });

  it("clears a position so the entity follows the previous phase again", () => {
    const doc = valid(clearPosition(base(), 2, "a4"));
    expect(positionAt(doc, "a4", 2)).toEqual({ x: 18, y: 20 });
  });

  it("removes entities everywhere and turns anchors into fixed points (§12)", () => {
    const doc = valid(removeEntities(base(), ["a4", "a6"]));
    expect(doc.entities.some((e) => e.id === "a4" || e.id === "a6")).toBe(false);
    expect(doc.phases.some((ph) => "a4" in ph.positions || "a6" in ph.positions)).toBe(false);
    // The pass a1 → a4 of phase 1 is gone, the carry by a4 in phase 2 too.
    expect(doc.phases[1]!.ball).toBeUndefined();
    expect(doc.phases[2]!.ball).toBeUndefined();
    // The arrow to a4 now ends where a4 stood in phase 1 (18, 20), keeping its offset.
    const arrow = doc.phases[1]!.annotations.find((a) => a.id === "p1");
    expect(arrow?.type === "arrow" && arrow.to).toEqual({ x: 18.5, y: 20 });
    // The spotlight on a6 is removed; the zone keeps its 3 corners as points.
    const p3 = doc.phases[2]!.annotations;
    expect(p3.some((a) => a.type === "spotlight")).toBe(false);
    const zone = p3.find((a) => a.id === "z1");
    expect(zone?.type === "zone" && zone.points).toEqual([{ entity: "a1" }, { x: 28, y: 18 }, { x: 30, y: 34 }]);
  });

  it("removes enter/exit mentions and returns the same document when nothing matches", () => {
    const doc = valid(removeEntities(base(), ["n1", "c1"]));
    expect(doc.phases[2]!.enter).toBeUndefined();
    expect(doc.phases[2]!.exit).toBeUndefined();
    const b = base();
    expect(removeEntities(b, ["nobody"])).toBe(b);
  });

  it("duplicates entities with new ids, next to the originals", () => {
    const r = duplicateEntities(base(), ["a4", "c1"], 0);
    expect(r.ids).toEqual(["a2", "cono1"]);
    expect(valid(r.doc).phases[0]!.positions.a2).toEqual({ x: 18, y: 26 });
  });
});

describe("phases", () => {
  it("«+ Fase» adds a phase that starts where the previous one ended", () => {
    const r = addPhase(base());
    expect(r.index).toBe(4);
    const doc = valid(r.doc);
    expect(doc.phases[4]).toEqual({ id: "f5", duration: 2, hold: 0.6, positions: {}, annotations: [] });
    for (const e of doc.entities) expect(positionAt(doc, e.id, 4)).toEqual(positionAt(doc, e.id, 3));
    expect(addPhase(base(), 0).index).toBe(1);
  });

  it("duplicates a phase with fresh annotation ids", () => {
    const r = duplicatePhase(base(), 2);
    const doc = valid(r.doc);
    expect(doc.phases).toHaveLength(5);
    expect(doc.phases[3]!.positions).toEqual(doc.phases[2]!.positions);
    expect(doc.phases[3]!.annotations.map((a) => a.id)).toEqual(["an1", "an2", "an3", "an4"]);
  });

  it("removes a phase: its movements disappear", () => {
    const doc = valid(removePhase(base(), 2));
    expect(doc.phases.map((p) => p.id)).toEqual(["f1", "f2", "f4"]);
    expect(positionAt(doc, "a4", 2)).toEqual({ x: 18, y: 20 });
  });

  it("removing phase 0 keeps everyone's starting position", () => {
    const doc = valid(removePhase(base(), 0));
    expect(doc.phases[0]!.positions.a1).toEqual({ x: 4, y: 34 });
    expect(doc.phases[0]!.positions.a4).toEqual({ x: 18, y: 20 }); // phase 1's own wins
  });

  it("never removes the only phase", () => {
    const doc = deepFreeze(createBoard());
    expect(removePhase(doc, 0)).toBe(doc);
  });

  it("reorders phases without changing what each one shows", () => {
    const before = base();
    const doc = valid(movePhase(before, 3, 1));
    expect(doc.phases.map((p) => p.id)).toEqual(["f1", "f4", "f2", "f3"]);
    const shown = (d: BoardDoc, id: string) => {
      const i = d.phases.findIndex((p) => p.id === id);
      return d.entities.map((e) => [e.id, positionAt(d, e.id, i)]);
    };
    // Every entity keeps the position it had in each phase (an entity not yet on the board may
    // inherit one from a phase now placed before, but it stays hidden until its `enter`).
    for (const id of ["f2", "f3", "f4"]) {
      const was = shown(before, id).filter(([, p]) => p !== undefined);
      expect(shown(doc, id)).toEqual(expect.arrayContaining(was));
    }
  });

  it("edits timing and caption; an empty caption is removed", () => {
    const doc = valid(setPhase(base(), 1, { duration: 3, hold: 1, caption: "Pressione" }));
    expect(doc.phases[1]).toMatchObject({ duration: 3, hold: 1, caption: "Pressione" });
    expect(setPhase(base(), 2, { caption: "  " }).phases[2]!.caption).toBeUndefined();
  });

  it("sets and clears motions and ball rules", () => {
    let doc = valid(setMotion(base(), 1, "a4", { start: 0.3, easing: "linear" }));
    expect(doc.phases[1]!.motion?.a4).toEqual({ start: 0.3, easing: "linear" });
    doc = valid(setMotion(doc, 1, "b9", undefined));
    doc = valid(setMotion(doc, 1, "a4", undefined));
    expect(doc.phases[1]!.motion).toBeUndefined();
    doc = valid(setBall(doc, 1, { type: "carry", owner: "a1" }));
    expect(doc.phases[1]!.ball).toEqual({ type: "carry", owner: "a1" });
    expect(setBall(doc, 1, undefined).phases[1]!.ball).toBeUndefined();
  });

  it("toggles entrances and exits, never both for the same entity", () => {
    let doc = valid(setPresence(base(), 2, "n1", "exit", true));
    expect(doc.phases[2]!.exit).toEqual(["c1", "n1"]);
    expect(doc.phases[2]!.enter).toBeUndefined();
    doc = valid(setPresence(doc, 2, "c1", "exit", false));
    expect(doc.phases[2]!.exit).toEqual(["n1"]);
  });
});

describe("annotations and document", () => {
  it("adds, updates and removes annotations", () => {
    const r = addAnnotation(base(), 3, { type: "arrow", style: "run", from: { entity: "a6" }, to: { x: 40, y: 30 } });
    expect(r.id).toBe("an1");
    let doc = valid(updateAnnotation(r.doc, 3, "an1", { style: "press", color: "#ff0000" }));
    expect(doc.phases[3]!.annotations[0]).toMatchObject({ style: "press", color: "#ff0000" });
    doc = valid(updateAnnotation(doc, 3, "an1", { color: undefined }));
    expect(doc.phases[3]!.annotations[0]).not.toHaveProperty("color");
    expect(removeAnnotations(doc, 3, ["an1"]).phases[3]!.annotations).toEqual([]);
  });

  it("edits title, settings, pitch, teams and the update time", () => {
    let doc = setTitle(base(), "Nuovo titolo");
    doc = setSettings(doc, { aspect: "1:1" });
    doc = setPitch(doc, { surface: "print" });
    doc = updateTeam(doc, "A", { primary: "#000000" });
    doc = touch(doc, "2026-11-19T08:00:00Z");
    valid(doc);
    expect(doc).toMatchObject({
      title: "Nuovo titolo",
      settings: { aspect: "1:1" },
      pitch: { surface: "print" },
      meta: { updatedAt: "2026-11-19T08:00:00Z" },
    });
    expect(doc.teams[0]!.primary).toBe("#000000");
  });

  it("adds the jollies' team only when missing", () => {
    const doc = deepFreeze(createBoard());
    const withN = ensureTeam(doc, "N");
    expect(withN.teams.map((t) => t.id)).toEqual(["A", "B", "N"]);
    expect(ensureTeam(withN, "N")).toBe(withN);
    valid(addEntity(withN, { kind: "player", team: "N" }, 0, { x: 50, y: 34 }).doc);
  });
});

describe("phase camera (board/3)", () => {
  it("is set on a phase and cleared back to the previous phase's", async () => {
    const { createBoard, setPhaseCamera, validateBoard } = await import("./index");
    const doc = createBoard({ id: "b", now: "2026-11-23T10:00:00.000Z" });
    const withCam = setPhaseCamera(doc, 0, { mode: "ball", zoom: 2 });
    expect(withCam.phases[0]!.camera).toEqual({ mode: "ball", zoom: 2 });
    expect(doc.phases[0]!.camera).toBeUndefined();
    expect(validateBoard(withCam).ok).toBe(true);
    expect("camera" in setPhaseCamera(withCam, 0, undefined).phases[0]!).toBe(false);
  });
});
