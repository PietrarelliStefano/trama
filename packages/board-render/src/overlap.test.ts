/**
 * Overlaps reported on 19/11/2026: arrows, labels, discs and rings must not cover each other.
 * Labels never cover a disc, the ball or another label; arrows anchored to a player stop at the
 * disc's edge, so their head shows; the ball is drawn above arrows and links.
 */
import { boardWithFormations, createBoard, stillScene, type BoardDoc, type Scene } from "@trama/board-core";
import { describe, expect, it } from "vitest";
import { richBoard } from "../../board-core/src/fixtures";
import { arrowHeadAreas, buildDrawList, layoutTags, type TagBox } from "./draw";
import type { Primitive } from "./primitives";
import { rotateScene } from "./rotate";
import { metrics } from "./style";

const players = (s: Scene) => s.entities.filter((e) => e.kind === "player" || e.kind === "goalkeeper");

function collisions(scene: Scene, boxes: TagBox[]) {
  const m = metrics(scene.pitch, scene.settings.playerSize);
  let onDisc = 0;
  let onLabel = 0;
  let onBall = 0;
  for (const b of boxes) {
    const near = (x: number, y: number, r: number) => {
      const nx = Math.max(b.cx - b.w / 2, Math.min(x, b.cx + b.w / 2));
      const ny = Math.max(b.cy - b.h / 2, Math.min(y, b.cy + b.h / 2));
      return Math.hypot(nx - x, ny - y) < r;
    };
    for (const e of players(scene)) if (near(e.x, e.y, m.pr * (e.size ?? 1))) onDisc++;
    for (const e of scene.entities) if (e.kind === "ball" && near(e.x, e.y, m.pr * 0.5)) onBall++;
    for (const c of boxes)
      if (c !== b && Math.abs(c.cx - b.cx) * 2 < c.w + b.w && Math.abs(c.cy - b.cy) * 2 < c.h + b.h) onLabel++;
  }
  return { onDisc, onLabel: onLabel / 2, onBall };
}

function labelled(doc: BoardDoc): BoardDoc {
  return {
    ...doc,
    entities: doc.entities.map((e) =>
      e.kind === "player" || e.kind === "goalkeeper"
        ? { ...e, labelTop: `Gioc ${e.label}`, labelBottom: e.team === "A" ? "Terzino" : "Ala" }
        : e,
    ),
  };
}

describe("labels above and below the players", () => {
  it.each([
    ["s", false],
    ["m", false],
    ["l", false],
    ["m", true],
    ["l", true],
  ] as const)(
    "4-3-3 against 4-4-2, every player with two labels (size %s, rotated %s): no overlap",
    (size, rotated) => {
      const doc = labelled(boardWithFormations("4-3-3", "4-4-2"));
      doc.settings.playerSize = size;
      const scene = rotated ? rotateScene(stillScene(doc, 0)) : stillScene(doc, 0);
      const boxes = layoutTags(scene.entities, metrics(scene.pitch, size));
      expect(boxes).toHaveLength(44);
      expect(collisions(scene, boxes)).toEqual({ onDisc: 0, onLabel: 0, onBall: 0 });
    },
  );

  it("in a close group with the ball in the middle, labels move aside or shrink instead of overlapping", () => {
    const doc = createBoard();
    doc.entities = [
      ...[
        [50, 30],
        [53, 30],
        [47, 30],
        [50, 33],
        [50, 27],
      ].map((_, i) => ({
        id: `p${i}`,
        kind: "player" as const,
        team: (i % 2 ? "B" : "A") as "A" | "B",
        label: String(i + 1),
        labelTop: `Gioc ${i + 1}`,
        labelBottom: "Mediano",
      })),
      { id: "ball", kind: "ball" },
    ];
    doc.phases[0]!.positions = Object.fromEntries([
      ...[
        [50, 30],
        [57, 30],
        [43, 30],
        [50, 37],
        [50, 23],
      ].map(([x, y], i) => [`p${i}`, { x: x!, y: y! }]),
      ["ball", { x: 53.5, y: 33.5 }],
    ]);
    const scene = stillScene(doc, 0);
    const boxes = layoutTags(scene.entities, metrics(scene.pitch, "m"));
    const c = collisions(scene, boxes);
    expect(c.onDisc + c.onBall).toBe(0);
    expect(c.onLabel).toBe(0);
  });

  it("when players stand on top of each other, labels cover as little as possible", () => {
    const doc = createBoard();
    const spots = [
      [50, 30],
      [52, 30],
      [48, 30],
      [50, 32],
      [50, 28],
    ];
    doc.entities = spots.map((_, i) => ({
      id: `p${i}`,
      kind: "player" as const,
      team: "A" as const,
      label: String(i + 1),
      labelTop: `Gioc ${i + 1}`,
      labelBottom: "Mediano",
    }));
    doc.phases[0]!.positions = Object.fromEntries(spots.map(([x, y], i) => [`p${i}`, { x: x!, y: y! }]));
    const scene = stillScene(doc, 0);
    const m = metrics(scene.pitch, "m");
    const smart = collisions(scene, layoutTags(scene.entities, m));
    // The old layout: every label on its own side at full size.
    const gap = m.lw * 2;
    const naive: TagBox[] = scene.entities.flatMap((e) => {
      const r = m.pr;
      const size = m.pr * 0.72;
      const top = {
        entity: e.id,
        kind: "top" as const,
        text: "",
        size,
        w: 7 * size * 0.56 + size * 0.9,
        h: size * 1.35,
        cx: e.x,
        cy: 0,
        opacity: 1,
      };
      const bottom = { ...top, kind: "bottom" as const, w: 7 * size * 0.56 + size * 0.4, h: size * 1.25 };
      return [
        { ...top, cy: e.y - r - gap - top.h / 2 },
        { ...bottom, cy: e.y + r + gap + bottom.h / 2 },
      ];
    });
    const old = collisions(scene, naive);
    expect(smart.onDisc * 2 + smart.onLabel).toBeLessThan(old.onDisc * 2 + old.onLabel);
    expect(smart.onDisc).toBeLessThan(10);
  });

  it("draws every label after every disc, so no disc covers one", () => {
    const doc = labelled(boardWithFormations("4-3-3", "4-4-2"));
    const ps = buildDrawList(stillScene(doc, 0)).primitives;
    const lastDisc = ps.map((p, i) => (p.t === "circle" && p.r > 1 ? i : -1)).reduce((a, b) => Math.max(a, b));
    const firstPill = ps.findIndex((p) => p.t === "rect" && p.fill === "#F2C230");
    expect(firstPill).toBeGreaterThan(lastDisc);
  });
});

/** Heads of arrows: closed triangles (M, L, L, Z) filled with no stroke. */
const heads = (ps: Primitive[]) =>
  ps.filter(
    (p): p is Extract<Primitive, { t: "path" }> => p.t === "path" && p.d.length === 4 && p.d[3]!.c === "Z" && !p.stroke,
  );

describe("arrows anchored to players", () => {
  function passes(): BoardDoc {
    const doc = boardWithFormations("4-3-3", "4-4-2");
    const ids = doc.entities.filter((e) => e.team === "A").map((e) => e.id);
    doc.phases[0]!.annotations = ids.slice(1).flatMap((id, k) => [
      { id: `p${k}`, type: "arrow" as const, style: "pass" as const, from: { entity: ids[k]! }, to: { entity: id } },
      {
        id: `r${k}`,
        type: "arrow" as const,
        style: (k % 2 ? "dribble" : "run") as "dribble" | "run",
        from: { entity: id },
        to: { x: 60 + k, y: 10 + k * 4 },
        ...(k % 3 ? {} : { via: { x: 40, y: 34 } }),
      },
    ]);
    return doc;
  }

  it("every head tip stays outside every disc, landscape and rotated", () => {
    for (const rotate of [false, true]) {
      const doc = passes();
      const scene = stillScene(doc, 0);
      const s = rotate ? rotateScene(scene) : scene;
      const m = metrics(s.pitch, s.settings.playerSize);
      const hs = heads(buildDrawList(scene, { rotate }).primitives);
      expect(hs.length).toBe(doc.phases[0]!.annotations.length);
      for (const h of hs) {
        const tip = h.d[0]! as { x: number; y: number };
        for (const e of players(s)) expect(Math.hypot(tip.x - e.x, tip.y - e.y)).toBeGreaterThanOrEqual(m.pr - 1e-6);
      }
    }
  });

  it("the arrow starts at the edge of the player it leaves from", () => {
    const doc = passes();
    const scene = stillScene(doc, 0);
    const m = metrics(scene.pitch, scene.settings.playerSize);
    const lines = buildDrawList(scene).primitives.filter(
      (p): p is Extract<Primitive, { t: "path" }> => p.t === "path" && p.stroke === "#FFFFFF" && p.fill === "none",
    );
    for (const l of lines) {
      const start = l.d[0]! as { x: number; y: number };
      for (const e of players(scene)) expect(Math.hypot(start.x - e.x, start.y - e.y)).toBeGreaterThanOrEqual(m.pr);
    }
  });

  it("the rich fixture's pass a1 → a4 (anchored) now ends outside a4's disc", () => {
    const doc = richBoard();
    // Only the anchored pass: the press arrow r1 ends on a fixed point.
    doc.phases[1]!.annotations = doc.phases[1]!.annotations.filter((a) => a.id === "p1");
    const scene = stillScene(doc, 1);
    const m = metrics(scene.pitch, scene.settings.playerSize);
    const a4 = scene.entities.find((e) => e.id === "a4")!;
    const tips = heads(buildDrawList(scene).primitives).map((h) => h.d[0]! as { x: number; y: number });
    expect(tips.every((t) => Math.hypot(t.x - a4.x, t.y - a4.y) >= m.pr)).toBe(true);
  });

  it("arrows between fixed points are drawn as before (TrainMind look, criterion 7)", () => {
    const doc = createBoard();
    doc.phases[0]!.annotations = [
      { id: "x", type: "arrow", style: "pass", from: { x: 10, y: 10 }, to: { x: 30, y: 10 } },
    ];
    const line = buildDrawList(stillScene(doc, 0)).primitives.find((p) => p.t === "path" && p.stroke === "#FFFFFF");
    expect(line?.t === "path" && line.d).toEqual([
      { c: "M", x: 10, y: 10 },
      { c: "L", x: 30, y: 10 },
    ]);
  });
});

describe("labels and arrow heads", () => {
  /** The board seen on 19/11: the pass 4 → 8 ended under the label of the 8. */
  function seen(): BoardDoc {
    const doc = labelled(boardWithFormations("4-3-3", "4-4-2"));
    doc.phases[0]!.annotations = [
      { id: "p1", type: "arrow", style: "pass", from: { entity: "a4" }, to: { entity: "a8" } },
      { id: "p2", type: "arrow", style: "pass", from: { entity: "a2" }, to: { entity: "a7" } },
      { id: "p3", type: "arrow", style: "pass", from: { entity: "a5" }, to: { entity: "a4" } },
    ];
    return doc;
  }

  /** Label boxes containing an arrow tip, or touching the head within one stroke. */
  function coveredTips(boxes: TagBox[], scene: Scene): number {
    const m = metrics(scene.pitch, scene.settings.playerSize);
    const tips = heads(buildDrawList(scene).primitives).map((h) => h.d[0]! as { x: number; y: number });
    expect(tips.length).toBe(scene.annotations.length);
    const pad = m.lw * 2;
    return tips.filter((t) =>
      boxes.some((b) => Math.abs(t.x - b.cx) <= b.w / 2 + pad && Math.abs(t.y - b.cy) <= b.h / 2 + pad),
    ).length;
  }

  it("no label covers the head of an arrow anchored to a player", () => {
    const scene = stillScene(seen(), 0);
    const m = metrics(scene.pitch, scene.settings.playerSize);
    expect(coveredTips(layoutTags(scene.entities, m, arrowHeadAreas(scene, m)), scene)).toBe(0);
  });

  it("(without keeping clear of the heads, the 8's label would cover the pass)", () => {
    const scene = stillScene(seen(), 0);
    const m = metrics(scene.pitch, scene.settings.playerSize);
    expect(coveredTips(layoutTags(scene.entities, m), scene)).toBeGreaterThan(0);
  });
});

describe("ball", () => {
  it("is drawn above arrows and links", () => {
    const doc = boardWithFormations("4-3-3", "4-4-2");
    doc.entities.push({ id: "ball", kind: "ball" });
    doc.phases[0]!.ball = { type: "carry", owner: "a9" };
    doc.phases[0]!.annotations = [
      { id: "p", type: "arrow", style: "pass", from: { entity: "a9" }, to: { entity: "a10" } },
    ];
    const ps = buildDrawList(stillScene(doc, 0)).primitives;
    const ball = ps.findIndex((p) => p.t === "circle" && p.fill === "#FFFFFF" && p.stroke === "#111111");
    const arrowLine = ps.findIndex((p) => p.t === "path" && p.stroke === "#FFFFFF");
    expect(ball).toBeGreaterThan(arrowLine);
  });
});
