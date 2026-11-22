/** Drawing of the board/2 additions (docs/BOARDMIND_PROGETTAZIONE.md §16.2, §16.3, §12). */
import { createBoard, sceneAt, stillScene, type BoardDoc } from "@trama/board-core";
import { pitchObjects } from "@trama/tokens";
import { describe, expect, it } from "vitest";
import { contrast, readableOn } from "./color";
import { buildDrawList, TAG_FILL } from "./draw";
import { hatch, truncate } from "./geometry";
import type { Primitive } from "./primitives";

function board(build: (doc: BoardDoc) => void): BoardDoc {
  const doc = createBoard({ id: "r2", now: "2026-11-19T10:00:00Z" });
  build(doc);
  return doc;
}

const texts = (ps: Primitive[]) => ps.filter((p): p is Extract<Primitive, { t: "text" }> => p.t === "text");

describe("players (board/2)", () => {
  const doc = board((d) => {
    d.teams[0] = { ...d.teams[0]!, primary: "#FFE600", text: "#FFFFFF" };
    d.entities = [
      {
        id: "p",
        kind: "player",
        team: "A",
        label: "3",
        labelTop: "terzino sinistro",
        labelBottom: "Nome Lungo Davvero Molto",
        size: 1.5,
      },
      { id: "q", kind: "player", team: "B", label: "9", color: "#000000" },
    ];
    d.phases[0]!.positions = { p: { x: 30, y: 30 }, q: { x: 60, y: 30 } };
  });
  const ps = buildDrawList(stillScene(doc, 0)).primitives;

  it("turns the number dark on a light shirt (§12, WCAG ≥ 4,5:1)", () => {
    const n = texts(ps).find((t) => t.text === "3")!;
    expect(contrast(n.fill!, "#FFE600")).toBeGreaterThanOrEqual(4.5);
    expect(readableOn("#1d4ed8", "#ffffff")).toBe("#ffffff");
  });

  it("uses its own colour and size", () => {
    const discs = ps.filter((p) => p.t === "circle" && p.cx === 60);
    expect(discs).toContainEqual(expect.objectContaining({ fill: "#000000" }));
    const big = ps.find((p) => p.t === "circle" && p.cx === 30)!;
    const small = ps.find((p) => p.t === "circle" && p.cx === 60)!;
    expect(big.t === "circle" && small.t === "circle" && big.r / small.r).toBeCloseTo(1.5, 5);
  });

  it("draws the top label in a yellow pill above, the bottom label below, cut with «…»", () => {
    const top = texts(ps).find((t) => t.text === "TERZINO SINISTRO")!;
    const bottom = texts(ps).find((t) => t.text.startsWith("Nome"))!;
    expect(top.y).toBeLessThan(30);
    expect(bottom.y).toBeGreaterThan(30);
    expect(bottom.text).toHaveLength(18);
    expect(bottom.text.endsWith("…")).toBe(true);
    expect(ps).toContainEqual(expect.objectContaining({ t: "rect", fill: TAG_FILL }));
  });
});

describe("connect, stripes, dashes, shadows", () => {
  const doc = board((d) => {
    d.entities = ["a", "b", "c"].map((id) => ({ id, kind: "player" as const, team: "A" as const }));
    d.phases[0]!.positions = { a: { x: 10, y: 10 }, b: { x: 20, y: 30 }, c: { x: 30, y: 10 } };
    d.phases[0]!.annotations = [
      {
        id: "k",
        type: "connect",
        members: ["a", "b", "c"],
        mode: "closed",
        color: "#E6AD46",
        width: 0.3,
        fill: "#E6AD46",
      },
      {
        id: "z",
        type: "zone",
        shape: "rect",
        points: [
          { x: 50, y: 10 },
          { x: 70, y: 30 },
        ],
        fill: "#ff0000",
        opacity: 0.3,
        pattern: "stripes",
        stripeGap: 2,
      },
      {
        id: "l",
        type: "line",
        points: [
          { x: 0, y: 60 },
          { x: 40, y: 60 },
        ],
        style: "dashed",
        dashGap: 1.2,
        color: "#00ff00",
        width: 0.4,
      },
      { id: "r", type: "arrow", style: "pass", from: { x: 80, y: 50 }, to: { x: 95, y: 50 }, shadow: true },
    ];
  });
  const ps = buildDrawList(stillScene(doc, 0)).primitives;

  it("closes the link, fills it and rings its players", () => {
    expect(ps.filter((p) => p.t === "circle" && p.stroke === "#E6AD46")).toHaveLength(3);
    // Three stretches of the closed link, each from ring to ring (19/11/2026), never inside a ring.
    const link = ps.find((p) => p.t === "path" && p.stroke === "#E6AD46")!;
    expect(link.t === "path" && link.d.filter((c) => c.c === "M")).toHaveLength(3);
    const rings = ps.filter((p) => p.t === "circle" && p.stroke === "#E6AD46");
    if (link.t !== "path") return;
    for (const c of link.d) {
      if (c.c !== "M" && c.c !== "L") continue;
      for (const r of rings)
        if (r.t === "circle") expect(Math.hypot(c.x - r.cx, c.y - r.cy)).toBeGreaterThanOrEqual(r.r - 1e-6);
    }
  });

  it("hatches a striped zone inside its shape only", () => {
    const segs = hatch(
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
      ],
      1,
    );
    expect(segs.length).toBeGreaterThan(10);
    for (const [p, q] of segs)
      for (const v of [p, q]) expect(v.x >= -1e-9 && v.x <= 10 + 1e-9 && v.y >= -1e-9 && v.y <= 10 + 1e-9).toBe(true);
    expect(ps.some((p) => p.t === "path" && p.stroke === "#ff0000" && p.d.length > 6)).toBe(true);
  });

  it("uses the line's colour, width and dash gap", () => {
    expect(ps).toContainEqual(
      expect.objectContaining({ t: "path", stroke: "#00ff00", lw: 0.4, dash: [expect.any(Number), 1.2] }),
    );
  });

  it("draws the arrow shadow under the arrow", () => {
    const shadow = ps.findIndex((p) => p.t === "path" && p.stroke === pitchObjects.arrowShadow);
    const line = ps.findIndex((p) => p.t === "path" && p.stroke === "#FFFFFF" && p.d[0]?.c === "M" && p.d[0].x === 80);
    expect(shadow).toBeGreaterThan(-1);
    expect(shadow).toBeLessThan(line);
  });

  it("cuts paths for the draw-in reveal", () => {
    const half = truncate(
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
      ],
      0.5,
    );
    expect(half.at(-1)).toEqual({ x: 5, y: 0 });
  });
});

describe("portrait pitch (9:16, §16.3)", () => {
  const doc = board((d) => {
    d.entities = [{ id: "p", kind: "player", team: "A", label: "9", labelTop: "punta" }];
    d.phases[0]!.positions = { p: { x: 90, y: 20 } };
  });

  it("turns the pitch so team A attacks upwards, labels still above the player", () => {
    const flat = buildDrawList(sceneAt(doc, 0));
    const tall = buildDrawList(sceneAt(doc, 0), { rotate: true });
    expect(tall.view.w).toBeCloseTo(flat.view.h, 6);
    expect(tall.view.h).toBeCloseTo(flat.view.w, 6);
    const disc = tall.primitives.find((p) => p.t === "circle" && p.r > 0.5 && p.cx === 20)!;
    // x = 90 on a 105 m pitch is near the top in portrait (y = 105 − 90).
    expect(disc.t === "circle" && disc.cy).toBeCloseTo(15, 6);
    const top = texts(tall.primitives).find((t) => t.text === "PUNTA")!;
    expect(top.x).toBeCloseTo(20, 6);
    expect(top.y).toBeLessThan(15);
  });
});
