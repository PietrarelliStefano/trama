/** board/2 additions (docs/BOARDMIND_PROGETTAZIONE.md §4, §12, §13 criteria 13 and 15, §16). */
import { describe, expect, it } from "vitest";
import { createBoard } from "./create";
import { richBoard } from "./fixtures";
import { connectEntities, removeEntities, updateAnnotationEverywhere } from "./ops";
import { connectOrder, sceneAt, stillScene, type SceneAnnotation } from "./scene";
import { totalDuration } from "./timeline";
import type { BoardDoc } from "./types";
import { validateBoard } from "./validate";

const errors = (doc: unknown) => {
  const r = validateBoard(doc);
  return r.ok ? [] : r.errors.map((e) => `${e.path}: ${e.message}`);
};

/** Four defenders in a line; in phase 2 the two in the middle swap places. */
function backFour(): BoardDoc {
  const doc = createBoard({ id: "b4", now: "2026-11-19T09:00:00Z" });
  doc.entities = ["d2", "d5", "d6", "d3"].map((id) => ({ id, kind: "player" as const, team: "A" as const }));
  doc.phases = [
    {
      id: "f1",
      duration: 0,
      hold: 0.5,
      positions: { d2: { x: 20, y: 10 }, d5: { x: 20, y: 28 }, d6: { x: 20, y: 40 }, d3: { x: 20, y: 58 } },
      annotations: [
        { id: "k1", type: "connect", members: ["d6", "d2", "d3", "d5"], mode: "open", color: "#E6AD46", width: 0.3 },
      ],
    },
    {
      id: "f2",
      duration: 2,
      hold: 0.5,
      positions: { d5: { x: 22, y: 40 }, d6: { x: 22, y: 28 } },
      annotations: [
        { id: "k1", type: "connect", members: ["d6", "d2", "d3", "d5"], mode: "open", color: "#E6AD46", width: 0.3 },
      ],
    },
  ];
  return doc;
}

const connectOf = (anns: SceneAnnotation[]) => anns.find((a) => a.type === "connect")!;

/** Do segments p1p2 and p3p4 cross (proper intersection)? */
function cross(p1: { x: number; y: number }, p2: typeof p1, p3: typeof p1, p4: typeof p1): boolean {
  const d = (a: typeof p1, b: typeof p1, c: typeof p1) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const d1 = d(p3, p4, p1);
  const d2 = d(p3, p4, p2);
  const d3 = d(p1, p2, p3);
  const d4 = d(p1, p2, p4);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function selfCrossing(points: { x: number; y: number }[], closed: boolean): boolean {
  const segs = points.map((p, k) => [p, points[(k + 1) % points.length]!] as const);
  const list = closed ? segs : segs.slice(0, -1);
  for (let a = 0; a < list.length; a++)
    for (let b = a + 2; b < list.length; b++) {
      if (closed && a === 0 && b === list.length - 1) continue;
      if (cross(list[a]![0], list[a]![1], list[b]![0], list[b]![1])) return true;
    }
  return false;
}

describe("board/2 validation", () => {
  it("accepts every new field", () => {
    const doc = richBoard();
    doc.pitch.surface = "checker";
    doc.entities[1] = {
      ...doc.entities[1]!,
      labelTop: "TERZINO SX",
      labelBottom: "Rossi",
      photo: { asset: "foto-1", crop: { x: 0.1, y: 0, scale: 1.2 } },
      size: 1.3,
      color: "#ff00aa",
    };
    const f3 = doc.phases[2]!;
    f3.annotations.push(
      { id: "k1", type: "connect", members: ["a1", "a4", "a6"], mode: "closed", color: "#E6AD46", width: 0.3 },
      {
        id: "z9",
        type: "zone",
        shape: "rect",
        points: [
          { x: 1, y: 1 },
          { x: 5, y: 5 },
        ],
        fill: "#ff0000",
        opacity: 0.3,
        pattern: "stripes",
        stripeGap: 1.5,
        border: "#ffffff",
      },
      {
        id: "l9",
        type: "line",
        points: [
          { x: 1, y: 1 },
          { x: 5, y: 5 },
        ],
        style: "dashed",
        dashGap: 0.8,
        color: "#00ff00",
        width: 0.25,
        reveal: { at: 0, fade: 0.4, mode: "draw" },
      },
    );
    f3.annotations = f3.annotations.map((a) => (a.type === "spotlight" ? { ...a, style: "lightShaft" } : a));
    expect(errors(doc)).toEqual([]);
  });

  it("checks labels and size (schema), then links (coherence)", () => {
    const bad = richBoard();
    bad.entities[1] = { ...bad.entities[1]!, labelTop: "X".repeat(19), size: 2 };
    const s = errors(bad);
    expect(s.some((m) => m.startsWith("entities[1].labelTop") && m.includes("18"))).toBe(true);
    expect(s.some((m) => m.startsWith("entities[1].size"))).toBe(true);

    const doc = richBoard();
    doc.phases[0]!.annotations.push(
      { id: "k1", type: "connect", members: ["a1"], mode: "open", color: "#E6AD46", width: 0.3 },
      { id: "k2", type: "connect", members: ["a1", "zz", "a1"], mode: "open", color: "#E6AD46", width: 0.3 },
    );
    const e = errors(doc);
    expect(e).toContain("phases[0].annotations[1].members: un collegamento richiede almeno 2 giocatori (trovati 1)");
    expect(e).toContain('phases[0].annotations[2].members[1]: entità "zz" inesistente');
    expect(e).toContain('phases[0].annotations[2].members[2]: entità "a1" ripetuta');
  });
});

describe("connect (criterion 15)", () => {
  it("orders an open line along the group, whatever the stored order", () => {
    const scene = stillScene(backFour(), 0);
    expect(connectOf(scene.annotations)).toMatchObject({ members: ["d2", "d5", "d6", "d3"] });
  });

  it("never crosses itself while two defenders swap places", () => {
    const doc = backFour();
    for (let t = 0; t <= 3; t += 0.05) {
      const k = sceneAt(doc, t).annotations.find((a) => a.type === "connect");
      // At the very start of a phase its annotations have not faded in yet.
      if (!k || k.type !== "connect") continue;
      expect(k.points).toHaveLength(4);
      expect(selfCrossing(k.points, false)).toBe(false);
    }
  });

  it("orders a closed zone by angle: no self-intersecting polygon", () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 10, y: 0 },
      { x: 0, y: 10 },
    ];
    const order = connectOrder(pts, "closed");
    expect(
      selfCrossing(
        order.map((k) => pts[k]!),
        true,
      ),
    ).toBe(false);
  });

  it("goes on between the members still on the pitch, and disappears under two (§12)", () => {
    const doc = backFour();
    doc.phases[1]!.exit = ["d2", "d3"];
    const mid = connectOf(sceneAt(doc, 1.5).annotations);
    expect(mid && mid.type === "connect" && mid.members.length).toBe(4);
    const end = sceneAt(doc, 3).annotations.find((a) => a.type === "connect");
    expect(end && end.type === "connect" && [...end.members].sort()).toEqual(["d5", "d6"]);
    doc.phases[1]!.exit = ["d2", "d3", "d5"];
    expect(sceneAt(doc, 3).annotations.some((a) => a.type === "connect")).toBe(false);
  });
});

describe("connect editing", () => {
  it("creates, switches mode in place and removes a link", () => {
    let doc = createBoard({ id: "x", now: "2026-11-19T09:00:00Z" });
    doc.entities = ["p1", "p2", "p3"].map((id) => ({ id, kind: "player" as const, team: "A" as const }));
    doc.phases[0]!.positions = { p1: { x: 1, y: 1 }, p2: { x: 5, y: 1 }, p3: { x: 9, y: 1 } };
    const made = connectEntities(doc, 0, ["p1", "p2", "p3"], "open");
    doc = made.doc;
    expect(doc.phases[0]!.annotations).toHaveLength(1);
    doc = connectEntities(doc, 0, ["p3", "p1", "p2"], "closed").doc;
    expect(doc.phases[0]!.annotations).toEqual([expect.objectContaining({ id: made.id, mode: "closed" })]);
    doc = connectEntities(doc, 0, ["p1", "p2", "p3"], "none").doc;
    expect(doc.phases[0]!.annotations).toEqual([]);
    expect(connectEntities(doc, 0, ["p1"], "open").id).toBeNull();
  });

  it("deleting a player shrinks its links, and removes them below two", () => {
    const doc = backFour();
    const one = removeEntities(doc, ["d2"]);
    expect(one.phases[0]!.annotations[0]).toMatchObject({ members: ["d6", "d3", "d5"] });
    const three = removeEntities(doc, ["d2", "d3", "d5"]);
    expect(three.phases[0]!.annotations).toEqual([]);
    expect(errors(three)).toEqual([]);
  });

  it("«Applica a tutte le fasi» changes the annotation with the same id in every phase", () => {
    const doc = updateAnnotationEverywhere(backFour(), "k1", { color: "#4DB582", width: 0.5 });
    for (const ph of doc.phases) expect(ph.annotations[0]).toMatchObject({ color: "#4DB582", width: 0.5 });
  });
});

describe("reveal «draw» and purity", () => {
  it("draws arrows along their path instead of fading them", () => {
    const doc = richBoard();
    const arrow = doc.phases[1]!.annotations[0]!;
    doc.phases[1]!.annotations[0] = { ...arrow, reveal: { at: 0, fade: 1, mode: "draw" } };
    const start = doc.phases[0]!.hold;
    const a = sceneAt(doc, start + 0.5).annotations.find((x) => x.id === "p1")!;
    expect(a).toMatchObject({ opacity: 1 });
    expect(a.type === "arrow" && a.drawn).toBeCloseTo(0.5, 5);
    expect(stillScene(doc, 1).annotations.find((x) => x.id === "p1")).toMatchObject({ drawn: 1 });
  });

  it("retracts drawn arrows along their path at the end of the phase", () => {
    const doc = richBoard();
    const arrow = doc.phases[1]!.annotations[0]!;
    doc.phases[1]!.annotations[0] = { ...arrow, reveal: { at: 0, fade: 1, mode: "draw" } };
    // Phase f2 goes from 1 s to 3.6 s (2 s of movement, 0.6 s of hold).
    const drawnAt = (t: number) => {
      const a = sceneAt(doc, t).annotations.find((x) => x.id === "p1");
      return a?.type === "arrow" ? a.drawn : undefined;
    };
    expect(drawnAt(2)).toBe(1);
    expect(drawnAt(2.6)).toBe(1);
    expect(drawnAt(3.1)).toBeCloseTo(0.5, 5);
    expect(drawnAt(3.59)!).toBeLessThan(0.02);
    expect(drawnAt(3.6)).toBeUndefined();
    // Still images and thumbnails show it whole.
    expect(stillScene(doc, 1).annotations.find((x) => x.id === "p1")).toMatchObject({ drawn: 1 });
    // A short phase: the arrow is drawn first, then retracts.
    doc.phases[1] = { ...doc.phases[1]!, duration: 1, hold: 0.5 };
    expect(drawnAt(2)).toBe(1);
    expect(drawnAt(2.25)).toBeCloseTo(0.5, 5);
  });

  it("keeps the drawn arrow when the next phase has it too, and in the last phase", () => {
    const doc = richBoard();
    const arrow = { ...doc.phases[1]!.annotations[0]!, reveal: { at: 0, fade: 1, mode: "draw" as const } };
    doc.phases[1]!.annotations[0] = arrow;
    doc.phases[2]!.annotations.push(arrow);
    const a = sceneAt(doc, 3.5).annotations.find((x) => x.id === "p1");
    expect(a?.type === "arrow" && a.drawn).toBe(1);

    const last = doc.phases.length - 1;
    doc.phases[last]!.annotations.push({ ...arrow, id: "pz" });
    const end = totalDuration(doc) - 0.01;
    const z = sceneAt(doc, end).annotations.find((x) => x.id === "pz");
    expect(z?.type === "arrow" && z.drawn).toBe(1);
  });

  it("fading annotations are not retracted", () => {
    const doc = richBoard();
    const a = sceneAt(doc, 3.55).annotations.find((x) => x.id === "r1")!;
    expect(a.opacity).toBe(1);
    expect(a.type === "arrow" && a.drawn).toBeUndefined();
  });

  it("criterion 13: playing the board never changes the document", () => {
    const doc = backFour();
    const before = structuredClone(doc);
    for (let k = 0; k < 100; k++) for (let t = 0; t <= 3; t += 0.25) sceneAt(doc, t);
    for (let i = 0; i < doc.phases.length; i++) stillScene(doc, i);
    expect(doc).toEqual(before);
  });
});
