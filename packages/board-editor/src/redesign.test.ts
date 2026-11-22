/** Block 2c: new editor features (docs/BOARDMIND_PROGETTAZIONE.md §2, §13 criterion 12, §16.1). */
import {
  addAnnotation,
  boardWithFormations,
  createBoard,
  stillScene,
  validateBoard,
  type BoardDoc,
} from "@trama/board-core";
import { describe, expect, it } from "vitest";
import { EditorController } from "./controller";
import { hitTest } from "./hit";

const click = (c: EditorController, p: { x: number; y: number }) => {
  c.pointerDown(p);
  c.pointerUp(p);
};

function valid(doc: BoardDoc) {
  const r = validateBoard(doc);
  expect(r.ok ? [] : r.errors).toEqual([]);
}

describe("criterion 12: selection", () => {
  function shapes() {
    let doc = createBoard({ id: "h", now: "2026-11-19T10:00:00Z" });
    doc = addAnnotation(doc, 0, {
      id: "poly",
      type: "zone",
      shape: "polygon",
      points: [
        { x: 10, y: 10 },
        { x: 30, y: 10 },
        { x: 20, y: 30 },
      ],
      fill: "#ff0000",
      opacity: 0.3,
    }).doc;
    doc = addAnnotation(doc, 0, {
      id: "line",
      type: "line",
      points: [
        { x: 50, y: 20 },
        { x: 90, y: 20 },
      ],
      style: "solid",
    }).doc;
    // A rectangle drawn later, covering the middle of the line.
    doc = addAnnotation(doc, 0, {
      id: "rect",
      type: "zone",
      shape: "rect",
      points: [
        { x: 60, y: 10 },
        { x: 80, y: 30 },
      ],
      fill: "#0000ff",
      opacity: 0.3,
    }).doc;
    return stillScene(doc, 0);
  }

  it("a click inside a polygon selects it (ray casting)", () => {
    expect(hitTest(shapes(), { x: 20, y: 16 })).toMatchObject({ kind: "annotation", id: "poly" });
  });

  it("a line under a rectangle stays selectable; the inside of the rectangle still selects it", () => {
    const scene = shapes();
    expect(hitTest(scene, { x: 70, y: 20.2 })).toMatchObject({ id: "line" });
    expect(hitTest(scene, { x: 70, y: 26 })).toMatchObject({ id: "rect" });
  });

  it("every click of the polygon tool adds a point, also over other shapes", () => {
    const c = new EditorController(boardWithFormations("4-3-3", "4-4-2"));
    c.setTool("zonePolygon");
    click(c, { x: 60, y: 10 });
    click(c, { x: 70, y: 12 });
    click(c, { x: 65, y: 25 });
    click(c, { x: 58, y: 22 });
    c.closePolygon();
    const zone = c.doc.phases[0]!.annotations.find((a) => a.type === "zone");
    expect(zone && zone.type === "zone" && zone.points).toHaveLength(4);
    valid(c.doc);
  });
});

describe("«Collega» and effects (§16.1)", () => {
  const back = ["a2", "a3", "a4", "a5"];

  it("links the selected players, switches mode, removes the link, all undoable", () => {
    const c = new EditorController(boardWithFormations("4-3-3", "4-4-2"));
    c.select({ entities: back });
    c.connect("open");
    expect(c.doc.phases[0]!.annotations).toEqual([expect.objectContaining({ type: "connect", mode: "open" })]);
    c.connect("closed");
    expect(c.doc.phases[0]!.annotations).toEqual([expect.objectContaining({ type: "connect", mode: "closed" })]);
    c.connect("none");
    expect(c.doc.phases[0]!.annotations).toEqual([]);
    c.undo();
    expect(c.doc.phases[0]!.annotations).toHaveLength(1);
    valid(c.doc);
  });

  it("«Applica a tutte le fasi» puts the same link in every phase, and styles it everywhere", () => {
    const c = new EditorController(boardWithFormations("4-3-3", "4-4-2"));
    c.addPhase();
    c.addPhase();
    c.setPhase(0);
    c.select({ entities: back });
    c.connect("open", true);
    const ids = c.doc.phases.map((ph) => ph.annotations.find((a) => a.type === "connect")?.id);
    expect(new Set(ids).size).toBe(1);
    expect(ids[0]).toBeDefined();
    c.updateAnnotationAll(ids[0]!, { color: "#4DB582" });
    for (const ph of c.doc.phases) expect(ph.annotations[0]).toMatchObject({ color: "#4DB582" });
    valid(c.doc);
  });

  it("switches Focus and Faro on a player, one at a time", () => {
    const c = new EditorController(boardWithFormations("4-3-3", "4-4-2"));
    c.setEffect("a9", "focus");
    expect(c.effectOf("a9")).toBe("focus");
    c.setEffect("a9", "lightShaft");
    expect(c.effectOf("a9")).toBe("lightShaft");
    expect(c.doc.phases[0]!.annotations.filter((a) => a.type === "spotlight")).toHaveLength(1);
    c.setEffect("a9", null);
    expect(c.effectOf("a9")).toBeNull();
  });
});
