import { createBoard, DEFAULT_TEAMS, sceneAt, stillScene, TRAMA_TEAMS, type BoardDoc } from "@trama/board-core";
import { field, pitchObjects } from "@trama/tokens";
import { describe, expect, it } from "vitest";
import { drawListToCanvas, fitView, renderCanvas, toMetres, type Ctx2D } from "./canvas";
import { buildDrawList } from "./draw";
import type { Primitive } from "./primitives";
import { contrast } from "./color";
import { metrics } from "./style";
import { drawListToSvg, fmt, pathData, renderSvg } from "./svg";

function board(build: (doc: BoardDoc) => void): BoardDoc {
  const doc = createBoard({ id: "r", now: "2026-11-18T10:00:00Z" });
  build(doc);
  return doc;
}

const simple = board((doc) => {
  doc.entities = [
    { id: "a1", kind: "player", team: "A", label: "10" },
    { id: "g", kind: "goalkeeper", team: "B" },
    { id: "ball", kind: "ball" },
    { id: "goal", kind: "goal", rotation: 0 },
    { id: "c", kind: "cone" },
  ];
  doc.phases[0]!.positions = {
    a1: { x: 50, y: 30 },
    g: { x: 100, y: 34 },
    goal: { x: 0, y: 34 },
    c: { x: 10, y: 10 },
  };
  doc.phases[0]!.ball = { type: "carry", owner: "a1" };
  doc.phases[0]!.annotations = [
    {
      id: "z",
      type: "zone",
      shape: "ellipse",
      points: [
        { x: 60, y: 20 },
        { x: 80, y: 40 },
      ],
      fill: "#22c55e",
      opacity: 0.3,
    },
    { id: "r", type: "arrow", style: "run", from: { entity: "a1" }, to: { x: 70, y: 30 } },
    { id: "t", type: "text", at: { x: 52, y: 5 }, text: "Attacca <lo spazio>", size: "m" },
  ];
});

const kinds = (ps: Primitive[]) => ps.map((p) => p.t);

describe("draw list", () => {
  const list = buildDrawList(stillScene(simple, 0));
  const m = metrics(simple.pitch);

  it("covers the pitch plus a margin, on the surface colour", () => {
    expect(list.view).toEqual({ x: -m.margin, y: -m.margin, w: 105 + 2 * m.margin, h: 68 + 2 * m.margin });
    expect(list.background).toBe(field.trama.grass);
    expect(list.primitives[0]).toMatchObject({ t: "rect", x: 0, y: 0, w: 105, h: 68 });
  });

  it("draws zones and arrows under the entities, texts above", () => {
    const ps = list.primitives;
    const zone = ps.findIndex((p) => p.t === "ellipse" && p.fill === "#22c55e");
    const player = ps.findIndex((p) => p.t === "circle" && p.fill === field.trama.teamA);
    const arrow = ps.findIndex((p) => p.t === "path" && p.dash !== undefined && p.stroke === "#FFFFFF");
    const text = ps.findIndex((p) => p.t === "text" && p.text.startsWith("Attacca"));
    expect(zone).toBeGreaterThan(0);
    expect(zone).toBeLessThan(arrow);
    expect(arrow).toBeLessThan(player);
    expect(player).toBeLessThan(text);
  });

  it("colours players with their team and labels them", () => {
    expect(list.primitives).toContainEqual(
      expect.objectContaining({
        t: "circle",
        cx: 50,
        cy: 30,
        r: m.pr,
        fill: field.trama.teamA,
        stroke: field.trama.ring,
      }),
    );
    expect(list.primitives).toContainEqual(
      expect.objectContaining({ t: "text", text: "10", fill: field.trama.teamAText }),
    );
  });

  it("draws goalkeepers dark, ringed with the team border colour, labelled P by default", () => {
    expect(list.primitives).toContainEqual(
      expect.objectContaining({ t: "circle", cx: 100, fill: "#1E1E1E", stroke: field.trama.ring }),
    );
    expect(list.primitives).toContainEqual(expect.objectContaining({ t: "text", x: 100, text: "P" }));
  });

  it("hides labels when showLabels is off", () => {
    const doc = board((d) => Object.assign(d, structuredClone(simple)));
    doc.settings.showLabels = false;
    expect(
      buildDrawList(stillScene(doc, 0))
        .primitives.filter((p) => p.t === "text")
        .map((p) => p.t === "text" && p.text),
    ).toEqual(["Attacca <lo spazio>"]);
  });

  it("puts the goal's net behind the line it stands on", () => {
    const goal = list.primitives.find((p) => p.t === "path" && p.fill === pitchObjects.goalFill);
    expect(goal?.t).toBe("path");
    if (goal?.t !== "path") return;
    const xs = goal.d.flatMap((c) => ("x" in c ? [c.x] : []));
    expect(Math.max(...xs)).toBeCloseTo(0);
    expect(Math.min(...xs)).toBeLessThan(0);
  });

  it("lifts a lofted ball and draws its shadow on the ground", () => {
    const doc = board((d) => {
      d.entities = [
        { id: "a", kind: "player", team: "A" },
        { id: "b", kind: "player", team: "A" },
        { id: "ball", kind: "ball" },
      ];
      d.phases[0]!.positions = { a: { x: 10, y: 30 }, b: { x: 60, y: 30 } };
      d.phases.push({
        id: "f2",
        duration: 2,
        hold: 0,
        positions: {},
        annotations: [],
        ball: { type: "pass", from: "a", to: "b", lofted: true },
      });
    });
    const mid = buildDrawList(sceneAt(doc, doc.phases[0]!.hold + 1)).primitives;
    const shadow = mid.find((p) => p.t === "ellipse");
    const ball = mid.find((p) => p.t === "circle" && p.fill === "#FFFFFF" && p.stroke === "#111111");
    expect(shadow).toBeDefined();
    expect(ball?.t === "circle" && shadow?.t === "ellipse" && ball.cy < shadow.cy).toBe(true);
  });

  it("multiplies entity and annotation opacity into the primitives", () => {
    const doc = board((d) => Object.assign(d, structuredClone(simple)));
    doc.phases[0]!.hold = 2;
    const fading = buildDrawList(sceneAt(doc, 0.125)).primitives;
    const zoneFill = fading.find((p) => p.t === "ellipse" && p.fill === "#22c55e");
    expect(zoneFill?.opacity).toBeCloseTo(0.3 * 0.5);
  });

  it("draws press arrows red, dribbles wavy, and points heads along curves", () => {
    const doc = board((d) => {
      d.phases[0]!.annotations = [
        { id: "p", type: "arrow", style: "press", from: { x: 10, y: 10 }, to: { x: 20, y: 10 } },
        { id: "d", type: "arrow", style: "dribble", from: { x: 10, y: 20 }, to: { x: 40, y: 20 } },
        { id: "c", type: "arrow", style: "pass", from: { x: 10, y: 50 }, to: { x: 30, y: 50 }, via: { x: 30, y: 30 } },
      ];
    });
    const ps = buildDrawList(stillScene(doc, 0)).primitives;
    expect(ps.some((p) => p.t === "path" && p.stroke === "#FF5A5A")).toBe(true);
    const wavy = ps.find((p) => p.t === "path" && p.stroke === "#FFFFFF" && p.d.length > 10);
    expect(wavy).toBeDefined();
    // The curved pass arrives vertically (from via (30,30) to (30,50)): its head points down.
    const heads = ps.filter((p) => p.t === "path" && p.fill === "#FFFFFF" && p.d.length === 4);
    const head = heads.at(-1);
    expect(head?.t === "path" && head.d[0]).toMatchObject({ c: "M", x: 30 });
  });

  it("light shaft darkens everything but its target; focus rings it; the selection is green", () => {
    const doc = board((d) => Object.assign(d, structuredClone(simple)));
    doc.phases[0]!.annotations.push({ id: "s", type: "spotlight", target: "a1", style: "lightShaft" });
    const ps = buildDrawList(stillScene(doc, 0), { selected: ["g"] }).primitives;
    expect(ps).toContainEqual(
      expect.objectContaining({ t: "path", fillRule: "evenodd", fill: pitchObjects.spotlight }),
    );
    expect(ps).toContainEqual(expect.objectContaining({ t: "circle", cx: 100, stroke: "#4DB582" }));

    doc.phases[0]!.annotations[3] = { id: "s", type: "spotlight", target: "a1" };
    const focus = buildDrawList(stillScene(doc, 0)).primitives;
    expect(focus.some((p) => p.t === "path" && p.fillRule === "evenodd")).toBe(false);
    expect(focus).toContainEqual(expect.objectContaining({ t: "circle", cx: 50, stroke: doc.teams[0]!.primary }));
  });

  it("draws every kind of equipment", () => {
    const doc = board((d) => {
      d.entities = (["marker", "pole", "mannequin", "ladder", "hurdle", "minigoal"] as const).map((kind, i) => ({
        id: `e${i}`,
        kind,
        rotation: 30,
      }));
      d.phases[0]!.positions = Object.fromEntries(d.entities.map((e, i) => [e.id, { x: 10 + i * 10, y: 10 }]));
    });
    const ps = buildDrawList(stillScene(doc, 0)).primitives;
    expect(ps.length).toBeGreaterThan(buildDrawList(stillScene(createBoard(), 0)).primitives.length + 6);
  });

  it("draws the regulation lines only with marks: standard", () => {
    const lined = buildDrawList(stillScene(createBoard(), 0)).primitives.length;
    const bare = createBoard();
    bare.pitch.marks = "none";
    expect(buildDrawList(stillScene(bare, 0)).primitives.length).toBeLessThan(lined);
    for (const kind of ["half", "box", "rect"] as const) {
      const d = createBoard();
      d.pitch.kind = kind;
      expect(kinds(buildDrawList(stillScene(d, 0)).primitives).length).toBeGreaterThan(0);
    }
  });
});

describe("SVG backend", () => {
  it("formats numbers compactly", () => {
    expect([fmt(1), fmt(1.005), fmt(-0.001), fmt(2.346)]).toEqual(["1", "1", "0", "2.35"]);
  });

  it("translates centre-form arcs like canvas does", () => {
    expect(pathData([{ c: "A", cx: 0, cy: 34, r: 9.15, a0: -Math.PI / 2, a1: Math.PI / 2 }])).toBe(
      "M0 24.85A9.15 9.15 0 0 1 0 43.15",
    );
    expect(
      pathData([
        { c: "M", x: 0, y: 0 },
        { c: "A", cx: 10, cy: 0, r: 5, a0: Math.PI, a1: 0, ccw: true },
      ]),
    ).toBe("M0 0L5 0A5 5 0 0 0 15 0");
    expect(pathData([{ c: "M", x: 1, y: 1 }, { c: "Q", cx: 2, cy: 3, x: 4, y: 5 }, { c: "Z" }])).toBe("M1 1Q2 3 4 5Z");
  });

  it("produces a standalone, escaped, accessible SVG", () => {
    const svg = renderSvg(stillScene(simple, 0), { width: 800 });
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-5.7 -5.7 116.4 79.4" width="800"')).toBe(
      true,
    );
    expect(svg).toContain('aria-label="Lavagna tattica"');
    expect(svg).toContain("Attacca &lt;lo spazio&gt;");
    expect(svg).toContain('paint-order="stroke"');
    expect(svg).toContain("stroke-dasharray");
    expect(svg.endsWith("</svg>")).toBe(true);
  });

  it("writes opacity and even-odd fills", () => {
    const svg = drawListToSvg({
      view: { x: 0, y: 0, w: 10, h: 10 },
      background: "#000",
      primitives: [
        { t: "path", d: [{ c: "M", x: 0, y: 0 }, { c: "Z" }], fill: "#fff", fillRule: "evenodd", opacity: 0.5 },
      ],
    });
    expect(svg).toContain('fill="#fff" fill-rule="evenodd" opacity="0.5"');
  });
});

/** Records canvas calls; any property write is logged too. */
function fakeCtx() {
  const calls: Array<[string, ...unknown[]]> = [];
  const sets: Record<string, unknown[]> = {};
  const ctx = new Proxy({} as Record<string, unknown>, {
    get:
      (_t, key: string) =>
      (...args: unknown[]) =>
        calls.push([key, ...args]),
    set: (_t, key: string, value) => ((sets[key] ??= []).push(value), true),
  });
  return { ctx: ctx as unknown as Ctx2D, calls, sets };
}

describe("Canvas2D backend", () => {
  it("fits the view centred in the canvas and maps pointer coordinates back", () => {
    const view = { x: -5, y: -5, w: 115, h: 78 };
    const vp = fitView(view, 1150, 1000);
    expect(vp.scale).toBe(10);
    expect(vp.ox).toBe(50);
    expect(vp.oy).toBe((1000 - 780) / 2 + 50);
    expect(toMetres(vp, vp.ox + 105 * 10, vp.oy)).toEqual({ x: 105, y: 0 });
  });

  it("zooms around a point with a camera", () => {
    const view = { x: -5, y: -5, w: 115, h: 78 };
    const vp = fitView(view, 1150, 780, { zoom: 2, cx: 50, cy: 30 });
    expect(vp.scale).toBe(20);
    expect(toMetres(vp, 575, 390)).toEqual({ x: 50, y: 30 });
  });

  it("draws ghosts of the previous phase faded and without labels", () => {
    const scene = stillScene(simple, 0);
    const ghost = scene.entities.filter((e) => e.id === "a1").map((e) => ({ ...e, x: 40 }));
    const ps = buildDrawList(scene, { ghost }).primitives;
    const g = ps.find((p) => p.t === "circle" && p.cx === 40);
    expect(g?.opacity).toBeCloseTo(0.3);
    expect(ps.filter((p) => p.t === "text" && p.text === "10")).toHaveLength(1);
  });

  it("paints the background, then the primitives in metres", () => {
    const { ctx, calls, sets } = fakeCtx();
    const vp = renderCanvas(ctx, stillScene(simple, 0), { width: 1200, height: 800 });
    expect(calls).toContainEqual(["fillRect", 0, 0, 1200, 800]);
    expect(calls).toContainEqual(["clip"]);
    expect(calls).toContainEqual(["setTransform", vp.scale, 0, 0, vp.scale, vp.ox, vp.oy]);
    expect(calls).toContainEqual(["arc", 50, 30, metrics(simple.pitch).pr, 0, Math.PI * 2]);
    expect(sets.fillStyle?.[0]).toBe(field.trama.grass);
  });

  it("draws text in device pixels, outline first", () => {
    const { ctx, calls, sets } = fakeCtx();
    const vp = renderCanvas(ctx, stillScene(simple, 0), { width: 1200, height: 800 });
    const stroke = calls.findIndex((c) => c[0] === "strokeText" && c[1] === "Attacca <lo spazio>");
    const fill = calls.findIndex((c) => c[0] === "fillText" && c[1] === "Attacca <lo spazio>");
    expect(stroke).toBeGreaterThan(-1);
    expect(stroke).toBeLessThan(fill);
    // Criterion 14: anchored on whole device pixels.
    expect(calls[fill]!.slice(2)).toEqual([Math.round(vp.ox + 52 * vp.scale), Math.round(vp.oy + 5 * vp.scale)]);
    expect(
      sets.font?.some(
        (f) => typeof f === "string" && f.startsWith(`700 ${metrics(simple.pitch).pr * 1.6 * vp.scale}px`),
      ),
    ).toBe(true);
  });

  it("uses even-odd fills and dashes, never ctx.filter or ctx.letterSpacing", () => {
    const doc = board((d) => Object.assign(d, structuredClone(simple)));
    doc.phases[0]!.annotations.push({ id: "s", type: "spotlight", target: "a1", style: "lightShaft" });
    const { ctx, calls, sets } = fakeCtx();
    drawListToCanvas(ctx, buildDrawList(stillScene(doc, 0)), 600, 400);
    expect(calls).toContainEqual(["fill", "evenodd"]);
    expect(calls.some((c) => c[0] === "setLineDash" && (c[1] as number[]).length === 2)).toBe(true);
    expect(sets.filter).toBeUndefined();
    expect(sets.letterSpacing).toBeUndefined();
  });
});

describe("Trama pitch (board/4, identity 3.0)", () => {
  const players = (doc: BoardDoc) => {
    doc.teams = [...doc.teams, { id: "N", ...TRAMA_TEAMS.N }];
    doc.entities = (["A", "B", "N"] as const).map((team, i) => ({ id: `p${i}`, kind: "player", team, label: "10" }));
    doc.phases[0]!.positions = { p0: { x: 30, y: 30 }, p1: { x: 50, y: 30 }, p2: { x: 70, y: 30 } };
  };

  it("draws the chalk lines thinner, without stripes", () => {
    const doc = board(players);
    const ps = buildDrawList(stillScene(doc, 0)).primitives;
    const border = ps.find((p) => p.t === "rect" && p.fill === "none");
    expect(border).toMatchObject({ stroke: field.trama.line, lw: metrics(doc.pitch).lw * field.trama.lineWeight });
    expect(ps.filter((p) => p.t === "rect" && p.fill !== "none")).toHaveLength(1);
  });

  it("numbers ≥ 4.5:1 on every team, discs apart in grey and from the grass", () => {
    const ps = buildDrawList(stillScene(board(players), 0)).primitives;
    const discs = (["teamA", "teamB", "teamN"] as const).map((k) => field.trama[k]);
    for (const fill of discs) {
      const disc = ps.find((p) => p.t === "circle" && p.fill === fill);
      const num = ps.find((p) => p.t === "text" && p.text === "10" && p.x === (disc as { cx: number }).cx);
      expect(disc).toBeDefined();
      expect(contrast((num as { fill: string }).fill, fill)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(fill, field.trama.grass)).toBeGreaterThanOrEqual(3);
    }
    for (let i = 0; i < discs.length; i++)
      for (let j = i + 1; j < discs.length; j++) expect(contrast(discs[i]!, discs[j]!)).toBeGreaterThanOrEqual(1.5);
  });

  it("arrows, texts and the ring stay readable on the grass", () => {
    expect(contrast(pitchObjects.white, field.trama.grass)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(field.trama.ring, field.trama.grass)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(field.trama.line, field.trama.grass)).toBeGreaterThanOrEqual(3);
  });

  it("a saved board on the old grass keeps its look", () => {
    const doc = board((d) => {
      d.pitch.surface = "grass";
      d.teams = [
        { id: "A", ...DEFAULT_TEAMS.A },
        { id: "B", ...DEFAULT_TEAMS.B },
      ];
      d.entities = [{ id: "a1", kind: "player", team: "A", label: "10" }];
      d.phases[0]!.positions = { a1: { x: 50, y: 30 } };
    });
    const list = buildDrawList(stillScene(doc, 0));
    expect(list.background).toBe(field.grass);
    expect(list.primitives.find((p) => p.t === "rect" && p.fill === "none")).toMatchObject({
      stroke: field.line,
      lw: metrics(doc.pitch).lw,
    });
    expect(list.primitives).toContainEqual(
      expect.objectContaining({ t: "circle", fill: field.teamA, stroke: field.teamABorder }),
    );
  });
});

describe("SVG arcs", () => {
  // The right penalty arc goes anticlockwise from −2.21 to 2.21 rad across ±π: the short way, not round the circle.
  it("takes the canvas direction across ±π (small arc, not a near-full circle)", () => {
    const a = 0.93;
    const ccw = pathData([{ c: "A", cx: 0, cy: 0, r: 9.15, a0: a - Math.PI, a1: Math.PI - a, ccw: true }]);
    expect(ccw).toMatch(/A9\.15 9\.15 0 0 0 /);
    const cw = pathData([{ c: "A", cx: 0, cy: 0, r: 9.15, a0: -a, a1: a }]);
    expect(cw).toMatch(/A9\.15 9\.15 0 0 1 /);
    const long = pathData([{ c: "A", cx: 0, cy: 0, r: 1, a0: a, a1: -a }]);
    expect(long).toMatch(/A1 1 0 1 1 /);
  });
});
