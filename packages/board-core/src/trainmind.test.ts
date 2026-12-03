import { describe, expect, it } from "vitest";
import library from "./fixtures/trainmind-base-drills.json";
import { sceneAt } from "./scene";
import {
  fromTrainMind,
  normalizeTrainMindSchema,
  toTrainMind,
  TRAINMIND_COLORS,
  type TrainMindElement,
  type TrainMindSchema,
} from "./trainmind";
import { validateBoard } from "./validate";
import { TRAMA_TEAMS } from "./create";

const drills = library.drills as Array<{ id: string; nome: string; auto: boolean; schema: TrainMindSchema }>;

/** Same elements regardless of order (BoardDoc keeps pieces and arrows in separate lists). */
const canonical = (sc: TrainMindSchema) => ({
  ...sc,
  el: [...sc.el].map((e) => JSON.stringify(e)).sort(),
});

describe("the BASE_DRILLS fixture", () => {
  it("covers the whole library and every TrainMind element", () => {
    expect(drills.length).toBeGreaterThanOrEqual(40);
    expect(new Set(drills.map((d) => d.schema.campo))).toEqual(new Set(["intero", "meta", "area", "rett"]));
    const kinds = new Set(drills.flatMap((d) => d.schema.el.map((e) => e.k)));
    expect(kinds).toEqual(
      new Set(["A", "B", "J", "P", "palla", "cono", "porta", "porticina", "corsa", "passaggio", "conduzione"]),
    );
  });
});

describe.each(drills.map((d) => [d.id, d] as const))("BASE_DRILLS %s", (_id, d) => {
  const doc = fromTrainMind(d.schema, { id: d.id, title: d.nome, now: "2026-11-18T10:00:00Z" });

  it("converts to a valid board", () => {
    const result = validateBoard(doc);
    expect(result.ok ? [] : result.errors).toEqual([]);
  });

  it("round-trips back to the same TrainMind schema", () => {
    expect(canonical(toTrainMind(doc))).toEqual(canonical(d.schema));
  });

  it("keeps every element: pieces as entities, arrows as annotations", () => {
    const lines = d.schema.el.filter((e) => e.x2 !== undefined).length;
    expect(doc.phases[0]!.annotations).toHaveLength(lines);
    expect(doc.entities).toHaveLength(d.schema.el.length - lines);
    expect(sceneAt(doc, 0).entities).toHaveLength(doc.entities.length);
  });
});

describe("fromTrainMind mapping (§10)", () => {
  const sc: TrainMindSchema = {
    campo: "rett",
    w: 40,
    h: 30,
    el: [
      { k: "A", x: 5, y: 5 },
      { k: "A", x: 6, y: 6 },
      { k: "B", x: 30, y: 10 },
      { k: "J", x: 20, y: 0.6 },
      { k: "P", x: 1.2, y: 15 },
      { k: "P", x: 38.8, y: 15 },
      { k: "palla", x: 7, y: 6 },
      { k: "cono", x: 0, y: 0 },
      { k: "porta", x: 0, y: 15 },
      { k: "porticina", x: 40, y: 15 },
      { k: "corsa", x: 5, y: 5, x2: 15, y2: 5 },
      { k: "passaggio", x: 6, y: 6, x2: 30, y2: 10 },
      { k: "conduzione", x: 7, y: 6, x2: 12, y2: 12 },
    ],
  };
  const doc = fromTrainMind(sc, { id: "x", title: "Prova" });

  it("maps the field", () => {
    expect(doc.pitch).toEqual({ kind: "rect", w: 40, h: 30, surface: "stripes", marks: "none", view: "top" });
    expect(fromTrainMind({ campo: "intero" }).pitch).toMatchObject({ kind: "full", w: 105, h: 68, marks: "standard" });
    expect(fromTrainMind({ campo: "meta" }).pitch).toMatchObject({ kind: "half", w: 52.5, h: 68 });
    expect(fromTrainMind({ campo: "area" }).pitch).toMatchObject({ kind: "box", w: 36, h: 44 });
  });

  it("draws on the Trama pitch with the Trama teams when asked (base drills, I7)", () => {
    const trama = fromTrainMind(sc, { id: "x", title: "Prova", surface: "trama" });
    expect(trama.pitch.surface).toBe("trama");
    expect(trama.teams.map((t) => t.id)).toEqual(["A", "B", "N"]);
    expect(trama.teams[0]!.primary).toBe(TRAMA_TEAMS.A.primary);
    expect(validateBoard(trama).ok).toBe(true);
    expect(trama.phases).toEqual(doc.phases);
  });

  it("maps players, goalkeepers and equipment", () => {
    expect(doc.entities).toEqual([
      { id: "a1", kind: "player", team: "A" },
      { id: "a2", kind: "player", team: "A" },
      { id: "b1", kind: "player", team: "B" },
      { id: "n1", kind: "player", team: "N" },
      { id: "p1", kind: "goalkeeper", team: "A" },
      { id: "p2", kind: "goalkeeper", team: "B" },
      { id: "palla1", kind: "ball" },
      { id: "cono1", kind: "cone" },
      { id: "porta1", kind: "goal", rotation: 0 },
      { id: "porticina1", kind: "minigoal", rotation: 180 },
    ]);
    expect(doc.phases[0]!.positions.a1).toEqual({ x: 5, y: 5 });
    expect(doc.phases[0]!.positions.porticina1).toEqual({ x: 40, y: 15 });
  });

  it("maps arrows to fixed-point annotations", () => {
    expect(doc.phases[0]!.annotations.map((a) => a.type === "arrow" && a.style)).toEqual(["run", "pass", "dribble"]);
    expect(doc.phases[0]!.annotations[0]).toEqual({
      id: "fr1",
      type: "arrow",
      style: "run",
      from: { x: 5, y: 5 },
      to: { x: 15, y: 5 },
    });
  });

  it("uses TrainMind's colours, with team N only when there are jollies", () => {
    expect(doc.teams.map((t) => [t.id, t.primary])).toEqual([
      ["A", TRAINMIND_COLORS.A],
      ["B", TRAINMIND_COLORS.B],
      ["N", TRAINMIND_COLORS.J],
    ]);
    expect(fromTrainMind({ campo: "rett", el: [["A", 1, 1]] }).teams.map((t) => t.id)).toEqual(["A", "B"]);
  });

  it("is a single phase with the default hold, and uses the given id and title", () => {
    expect(doc).toMatchObject({ id: "x", title: "Prova" });
    expect(doc.phases).toHaveLength(1);
    expect(doc.phases[0]).toMatchObject({ id: "f1", duration: 0, hold: 0.6 });
    expect(fromTrainMind({}).title).toBe("Esercizio");
  });

  it("rejects something that is not a schema", () => {
    expect(() => fromTrainMind(null)).toThrow("lo schema di TrainMind non è un oggetto");
    expect(() => fromTrainMind("intero")).toThrow(TypeError);
  });
});

describe("old and loose TrainMind schemas convert on read", () => {
  it("accepts array elements and x1/y1", () => {
    const sc = normalizeTrainMindSchema({
      campo: "rett",
      w: 30,
      h: 20,
      el: [["A", 1, 2], { k: "corsa", x1: 1, y1: 2, x2: 5, y2: 2 }],
    });
    expect(sc?.el).toEqual<TrainMindElement[]>([
      { k: "A", x: 1, y: 2 },
      { k: "corsa", x: 1, y: 2, x2: 5, y2: 2 },
    ]);
  });

  it("fixes fields, sizes and coordinates as TrainMind does", () => {
    expect(normalizeTrainMindSchema({ campo: "boh", w: 20, h: 35 })).toMatchObject({ campo: "rett", w: 35, h: 20 });
    expect(normalizeTrainMindSchema({ campo: "intero", w: 50, h: 30 })).toMatchObject({ w: 105, h: 68 });
    expect(normalizeTrainMindSchema({ campo: "rett", w: 500, h: 1 })).toMatchObject({ w: 110, h: 4 });
    const sc = normalizeTrainMindSchema({
      campo: "rett",
      w: 40,
      h: 30,
      el: [
        ["A", -10, 33.456],
        ["drago", 1, 1],
        ["B", "x", 2],
      ],
    });
    expect(sc?.el).toEqual([
      { k: "A", x: -4, y: 33.5 },
      { k: "B", x: 0, y: 2 },
    ]);
  });

  it("keeps at most 60 elements", () => {
    const el = Array.from({ length: 70 }, (_, i) => ["cono", i % 40, 1]);
    const doc = fromTrainMind({ campo: "rett", w: 40, h: 30, el });
    expect(doc.entities).toHaveLength(60);
    expect(validateBoard(doc).ok).toBe(true);
  });
});

describe("toTrainMind", () => {
  it("drops what TrainMind cannot draw and resolves anchored arrows", () => {
    const doc = fromTrainMind({
      campo: "rett",
      w: 40,
      h: 30,
      el: [
        ["A", 5, 5],
        ["B", 20, 5],
      ],
    });
    doc.entities.push({ id: "m", kind: "marker" }, { id: "s", kind: "ladder" });
    doc.phases[0]!.positions.m = { x: 10, y: 10 };
    doc.phases[0]!.positions.s = { x: 12, y: 10 };
    doc.phases[0]!.annotations.push(
      { id: "x", type: "arrow", style: "press", from: { entity: "b1" }, to: { entity: "a1", dx: 1 } },
      {
        id: "z",
        type: "zone",
        shape: "rect",
        points: [
          { x: 0, y: 0 },
          { x: 5, y: 5 },
        ],
        fill: "#000",
        opacity: 0.2,
      },
    );
    expect(toTrainMind(doc).el).toEqual([
      { k: "A", x: 5, y: 5 },
      { k: "B", x: 20, y: 5 },
      { k: "cono", x: 10, y: 10 },
      { k: "corsa", x: 20, y: 5, x2: 6, y2: 5 },
    ]);
  });

  it("takes positions as of the end of the requested phase", () => {
    const doc = fromTrainMind({
      campo: "rett",
      w: 40,
      h: 30,
      el: [
        ["A", 5, 5],
        ["B", 20, 5],
      ],
    });
    doc.phases.push({ id: "f2", duration: 2, hold: 0.6, positions: { a1: { x: 9, y: 9 } }, annotations: [] });
    expect(toTrainMind(doc, 1).el).toEqual([
      { k: "A", x: 9, y: 9 },
      { k: "B", x: 20, y: 5 },
    ]);
  });
});
