import { describe, expect, it } from "vitest";
import { createBoard } from "./create";
import { ease } from "./easing";
import { richBoard } from "./fixtures";
import { ballOffset, sceneAt, stillScene, type Scene, type SceneEntity } from "./scene";
import { phaseStart, totalDuration } from "./timeline";
import type { Annotation, BoardDoc, Entity, Phase } from "./types";
import { assertBoard } from "./validate";

// ── helpers ────────────────────────────────────────────────────────────────

const P = (id: string, team: "A" | "B" = "A"): Entity => ({ id, kind: "player", team });

/** A valid board; phase 0 holds 1 s, every other phase moves for 2 s and holds 1 s unless set. */
function board(entities: Entity[], phases: Array<Partial<Phase>>): BoardDoc {
  const doc = createBoard({ id: "s", now: "2026-11-18T10:00:00Z" });
  doc.entities = entities;
  doc.phases = phases.map((ph, i) => ({
    id: `f${i}`,
    duration: i === 0 ? 0 : 2,
    hold: 1,
    positions: {},
    annotations: [],
    ...ph,
  }));
  return assertBoard(doc);
}

/** Instant at progress p of phase i. */
const at = (doc: BoardDoc, i: number, p: number) => phaseStart(doc, i) + p * doc.phases[i]!.duration;

const entity = (scene: Scene, id: string): SceneEntity | undefined => scene.entities.find((e) => e.id === id);

function pos(doc: BoardDoc, t: number, id: string) {
  const e = entity(sceneAt(doc, t), id);
  if (!e) throw new Error(`"${id}" non è nella scena a t = ${t}`);
  return { x: e.x, y: e.y };
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** JSON deep copy (the package has no DOM/Node typings for structuredClone). */
const clone = <T>(o: T): T => JSON.parse(JSON.stringify(o)) as T;

function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object") {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}

// ── tests ──────────────────────────────────────────────────────────────────

describe("sceneAt is pure", () => {
  it("same input, same scene, document untouched", () => {
    const doc = deepFreeze(richBoard());
    const total = totalDuration(doc);
    for (let k = 0; k <= 20; k++) {
      const t = (total * k) / 20;
      expect(sceneAt(doc, t)).toEqual(sceneAt(doc, t));
    }
  });

  it("reports where it is on the timeline", () => {
    const doc = richBoard();
    const s = sceneAt(doc, at(doc, 2, 0.5));
    expect(s).toMatchObject({ phaseIndex: 2, phaseId: "f3", duration: totalDuration(doc) });
    expect(s.progress).toBeCloseTo(0.5, 10);
    expect(s.caption).toBe("Il 4 conduce");
    expect(s.pitch).toBe(doc.pitch);
    expect(sceneAt(doc, -1).t).toBe(0);
    expect(sceneAt(doc, 1e6).t).toBe(totalDuration(doc));
  });
});

describe("entity motion (§5.2)", () => {
  const doc = board(
    [P("a"), P("b"), P("c"), P("d")],
    [
      { positions: { a: { x: 10, y: 10 }, b: { x: 10, y: 20 }, c: { x: 0, y: 0 }, d: { x: 50, y: 30 } } },
      {
        positions: { a: { x: 20, y: 10 }, b: { x: 20, y: 20 }, c: { x: 20, y: 0 } },
        motion: {
          b: { easing: "linear" },
          c: { start: 0.5, end: 1, easing: "linear" },
        },
      },
      { positions: { a: { x: 20, y: 30 } }, motion: { a: { via: { x: 40, y: 20 }, easing: "linear" } } },
    ],
  );

  it("goes from the previous position to the new one with the default inOut easing", () => {
    expect(pos(doc, at(doc, 1, 0), "a")).toEqual({ x: 10, y: 10 });
    expect(pos(doc, at(doc, 1, 0.25), "a").x).toBeCloseTo(10 + 10 * ease("inOut", 0.25));
    expect(pos(doc, at(doc, 1, 0.5), "a").x).toBeCloseTo(15);
    expect(pos(doc, at(doc, 1, 1), "a")).toEqual({ x: 20, y: 10 });
  });

  it("honours easing, start and end", () => {
    expect(pos(doc, at(doc, 1, 0.25), "b").x).toBeCloseTo(12.5);
    expect(pos(doc, at(doc, 1, 0.4), "c").x).toBe(0); // not started yet
    expect(pos(doc, at(doc, 1, 0.75), "c").x).toBeCloseTo(10);
  });

  it("stays still during the hold", () => {
    const end = at(doc, 1, 1);
    expect(pos(doc, end + 0.5, "a")).toEqual({ x: 20, y: 10 });
  });

  it("stays where it was when the phase does not mention it", () => {
    for (const t of [0, at(doc, 1, 0.5), at(doc, 2, 0.5), totalDuration(doc)]) {
      expect(pos(doc, t, "d")).toEqual({ x: 50, y: 30 });
    }
    // b has no position in phase 2: it keeps the one from phase 1.
    expect(pos(doc, at(doc, 2, 0.5), "b")).toEqual({ x: 20, y: 20 });
  });

  it("follows a quadratic Bézier with `via`", () => {
    // Midpoint: 0.25·start + 0.5·via + 0.25·end.
    expect(pos(doc, at(doc, 2, 0.5), "a")).toEqual({
      x: 0.25 * 20 + 0.5 * 40 + 0.25 * 20,
      y: 0.25 * 10 + 0.5 * 20 + 0.25 * 30,
    });
  });

  it("cuts sharply when the duration is 0", () => {
    const cut = board(
      [P("a")],
      [{ positions: { a: { x: 0, y: 0 } } }, { duration: 0, positions: { a: { x: 30, y: 30 } } }],
    );
    expect(pos(cut, phaseStart(cut, 1) - 1e-9, "a")).toEqual({ x: 0, y: 0 });
    expect(pos(cut, phaseStart(cut, 1), "a")).toEqual({ x: 30, y: 30 });
  });

  it("turns along the shortest arc and falls back on `rotation`", () => {
    const d = board(
      [P("a"), { id: "g", kind: "goal", rotation: 90 }],
      [
        { positions: { a: { x: 1, y: 1, r: 350 }, g: { x: 0, y: 34 } } },
        { positions: { a: { x: 1, y: 1, r: 10 } }, motion: { a: { easing: "linear" } } },
      ],
    );
    expect(entity(sceneAt(d, at(d, 1, 0.5)), "a")!.rotation % 360).toBeCloseTo(0);
    expect(entity(sceneAt(d, 0), "g")!.rotation).toBe(90);
  });
});

describe("enter and exit (§4.2, §12)", () => {
  const doc = board(
    [P("a"), P("late"), P("sub"), P("out")],
    [
      { positions: { a: { x: 10, y: 10 }, sub: { x: -3, y: 34 }, out: { x: 50, y: 50 } } },
      {
        positions: { late: { x: 30, y: 30 } },
        enter: ["sub"],
        exit: ["out"],
        motion: { late: { easing: "linear" }, sub: { easing: "linear" }, out: { easing: "linear" } },
      },
      { positions: {} },
    ],
  );

  it("an entity appears in the first phase that places it (implicit enter)", () => {
    expect(entity(sceneAt(doc, 0), "late")).toBeUndefined();
    expect(entity(sceneAt(doc, at(doc, 1, 0.5)), "late")).toMatchObject({ x: 30, y: 30, opacity: 0.5 });
    expect(entity(sceneAt(doc, at(doc, 2, 0.5)), "late")!.opacity).toBe(1);
  });

  it("an entity in `enter` is hidden until that phase, even if placed earlier", () => {
    expect(entity(sceneAt(doc, 0), "sub")).toBeUndefined();
    expect(entity(sceneAt(doc, at(doc, 1, 0.25)), "sub")!.opacity).toBeCloseTo(0.25);
    expect(entity(sceneAt(doc, at(doc, 1, 1)), "sub")!.opacity).toBe(1);
  });

  it("an entity in `exit` fades out and is gone afterwards", () => {
    expect(entity(sceneAt(doc, 0), "out")!.opacity).toBe(1);
    expect(entity(sceneAt(doc, at(doc, 1, 0.75)), "out")!.opacity).toBeCloseTo(0.25);
    expect(entity(sceneAt(doc, at(doc, 1, 1)), "out")).toBeUndefined();
    expect(entity(sceneAt(doc, at(doc, 2, 0.5)), "out")).toBeUndefined();
  });

  it("annotations anchored to an entity that left still follow its last position", () => {
    const d = clone(doc);
    d.phases[2]!.annotations = [{ id: "x", type: "text", at: { entity: "out", dy: -1 }, text: "qui", size: "s" }];
    const s = sceneAt(d, totalDuration(d));
    expect(s.annotations[0]).toMatchObject({ type: "text", at: { x: 50, y: 49 } });
  });
});

describe("ball (§5.3)", () => {
  it("carry: 0.6 m ahead of the carrier in the direction of movement", () => {
    const doc = board(
      [P("a"), { id: "ball", kind: "ball" }],
      [
        { positions: { a: { x: 10, y: 10 } }, ball: { type: "carry", owner: "a" } },
        { positions: { a: { x: 10, y: 30 } }, ball: { type: "carry", owner: "a" } },
      ],
    );
    // Before any movement: facing +x.
    expect(pos(doc, 0, "ball")).toEqual({ x: 10 + ballOffset(doc, "a"), y: 10 });
    // Once the turn is done, ahead along +y.
    const mid = sceneAt(doc, at(doc, 1, 0.6));
    const a = entity(mid, "a")!;
    expect(entity(mid, "ball")!.x).toBeCloseTo(a.x);
    expect(entity(mid, "ball")!.y).toBeCloseTo(a.y + ballOffset(doc, "a"));
    // Always exactly 0.6 m from the carrier, during the turn too.
    for (const p of [0, 0.05, 0.1, 0.2, 0.5, 1]) {
      const s = sceneAt(doc, at(doc, 1, p));
      expect(dist(entity(s, "ball")!, entity(s, "a")!)).toBeCloseTo(ballOffset(doc, "a"));
    }
  });

  describe("criterion 3: a pass from A to B lands on B's feet even if B moves", () => {
    const doc = board(
      [P("A"), P("B"), { id: "ball", kind: "ball" }],
      [
        { positions: { A: { x: 20, y: 34 }, B: { x: 40, y: 20 } }, ball: { type: "carry", owner: "A" } },
        {
          positions: { A: { x: 22, y: 34 }, B: { x: 50, y: 40 } },
          motion: { B: { easing: "linear" } },
          ball: { type: "pass", from: "A", to: "B", start: 0.2, end: 0.8 },
        },
        { positions: { B: { x: 60, y: 40 } } },
      ],
    );

    it("is on the passer before `start`", () => {
      const s = sceneAt(doc, at(doc, 1, 0.1));
      expect(dist(entity(s, "ball")!, entity(s, "A")!)).toBeCloseTo(ballOffset(doc, "A"));
    });

    it("arrives where B is at `end`, not where B ends the phase", () => {
      const s = sceneAt(doc, at(doc, 1, 0.8));
      const b = entity(s, "B")!;
      expect(dist(entity(s, "ball")!, b)).toBeCloseTo(ballOffset(doc, "B"));
      expect(dist(b, { x: 50, y: 40 })).toBeGreaterThan(3); // B is still running
    });

    it("travels in a straight line between departure and arrival", () => {
      const a = pos(doc, at(doc, 1, 0.2), "ball");
      const b = pos(doc, at(doc, 1, 0.8), "ball");
      for (const p of [0.3, 0.5, 0.7]) {
        const m = pos(doc, at(doc, 1, p), "ball");
        expect(dist(a, m) + dist(m, b)).toBeCloseTo(dist(a, b), 6);
      }
    });

    it("then stays with B, in this phase and in the next one without a ball rule", () => {
      for (const t of [at(doc, 1, 0.9), at(doc, 1, 1), at(doc, 2, 0.5), totalDuration(doc)]) {
        const s = sceneAt(doc, t);
        expect(dist(entity(s, "ball")!, entity(s, "B")!)).toBeCloseTo(ballOffset(doc, "B"));
      }
    });

    it("is never in the air for a ground pass; a lofted one peaks halfway", () => {
      expect(entity(sceneAt(doc, at(doc, 1, 0.5)), "ball")!.lift).toBe(0);
      const lofted = clone(doc);
      lofted.phases[1]!.ball = { type: "pass", from: "A", to: "B", start: 0.2, end: 0.8, lofted: true };
      expect(entity(sceneAt(lofted, at(lofted, 1, 0.2)), "ball")!.lift).toBe(0);
      expect(entity(sceneAt(lofted, at(lofted, 1, 0.5)), "ball")!.lift).toBeCloseTo(1);
      expect(entity(sceneAt(lofted, at(lofted, 1, 0.8)), "ball")!.lift).toBe(0);
    });
  });

  it("free, or no rule with a position of its own: the ball moves like any entity", () => {
    const doc = board(
      [P("a"), { id: "ball", kind: "ball" }],
      [
        { positions: { a: { x: 10, y: 10 } }, ball: { type: "carry", owner: "a" } },
        { positions: { ball: { x: 50, y: 30 } } },
        { positions: { ball: { x: 70, y: 30 } }, ball: { type: "free" } },
      ],
    );
    expect(pos(doc, at(doc, 1, 1), "ball")).toEqual({ x: 50, y: 30 });
    expect(pos(doc, at(doc, 2, 0.5), "ball").x).toBeCloseTo(60);
  });

  it("a ball placed only through a rule is visible from the start", () => {
    const doc = board(
      [P("a"), { id: "ball", kind: "ball" }],
      [{ positions: { a: { x: 10, y: 10 } }, ball: { type: "carry", owner: "a" } }],
    );
    expect(entity(sceneAt(doc, 0), "ball")).toMatchObject({ opacity: 1, lift: 0 });
  });

  it("only the first ball follows the ball rules; others are plain entities", () => {
    const doc = board(
      [P("a"), { id: "b1", kind: "ball" }, { id: "b2", kind: "ball" }],
      [{ positions: { a: { x: 10, y: 10 }, b2: { x: 5, y: 5 } }, ball: { type: "carry", owner: "a" } }],
    );
    expect(pos(doc, 0, "b1").x).toBeCloseTo(10 + ballOffset(doc, "a"));
    expect(pos(doc, 0, "b2")).toEqual({ x: 5, y: 5 });
  });
});

describe("annotations (§4.3, §5.4)", () => {
  const defenders = ["d1", "d2", "d3", "d4"];
  const zone: Annotation = {
    id: "z",
    type: "zone",
    shape: "polygon",
    points: defenders.map((entity) => ({ entity })),
    fill: "#22c55e",
    opacity: 0.3,
  };
  const doc = board(
    [...defenders.map((id) => P(id, "B")), { id: "c", kind: "cone" }],
    [
      {
        positions: {
          d1: { x: 30, y: 10 },
          d2: { x: 30, y: 25 },
          d3: { x: 30, y: 43 },
          d4: { x: 30, y: 58 },
          c: { x: 1, y: 1 },
        },
      },
      {
        positions: { d1: { x: 38, y: 18 }, d2: { x: 36, y: 28 }, d3: { x: 34, y: 40 }, d4: { x: 33, y: 50 } },
        annotations: [
          zone,
          { id: "t", type: "text", at: { x: 50, y: 5 }, text: "Scivolano", size: "m" },
          {
            id: "late",
            type: "arrow",
            style: "run",
            from: { entity: "d1" },
            to: { x: 45, y: 20 },
            reveal: { at: 0.5, fade: 0 },
          },
        ],
      },
      { positions: {} },
    ],
  );

  it("criterion 4: a zone anchored to 4 defenders deforms following them", () => {
    for (const p of [0, 0.2, 0.5, 0.8, 1]) {
      const s = sceneAt(doc, at(doc, 1, p) + 0.3);
      const z = s.annotations.find((a) => a.id === "z");
      expect(z?.type).toBe("zone");
      if (z?.type !== "zone") continue;
      expect(z.points).toEqual(defenders.map((id) => ({ x: entity(s, id)!.x, y: entity(s, id)!.y })));
    }
    const p0 = sceneAt(doc, at(doc, 1, 0.3)).annotations.find((a) => a.id === "z");
    const p1 = sceneAt(doc, at(doc, 1, 0.9)).annotations.find((a) => a.id === "z");
    expect(p0).not.toEqual(p1);
  });

  it("fades in from the start of the phase (default 0.25 s)", () => {
    const start = phaseStart(doc, 1);
    expect(sceneAt(doc, start).annotations.find((a) => a.id === "t")).toBeUndefined();
    expect(sceneAt(doc, start + 0.125).annotations.find((a) => a.id === "t")!.opacity).toBeCloseTo(0.5);
    expect(sceneAt(doc, start + 0.25).annotations.find((a) => a.id === "t")!.opacity).toBe(1);
  });

  it("`reveal.at` is a share of the phase's movement", () => {
    expect(sceneAt(doc, at(doc, 1, 0.49)).annotations.some((a) => a.id === "late")).toBe(false);
    expect(sceneAt(doc, at(doc, 1, 0.5)).annotations.find((a) => a.id === "late")!.opacity).toBe(1);
  });

  it("belong to their phase only", () => {
    expect(sceneAt(doc, 0).annotations).toEqual([]);
    expect(sceneAt(doc, at(doc, 2, 0.1)).annotations).toEqual([]);
  });

  it("with «frecce prima del movimento» they appear during the previous hold", () => {
    const holdStart = phaseStart(doc, 1) - doc.phases[0]!.hold;
    expect(sceneAt(doc, holdStart + 0.5).annotations).toEqual([]);
    const before = sceneAt(doc, holdStart + 0.5, { arrowsBeforeMove: true });
    expect(before.phaseIndex).toBe(0);
    expect(before.annotations.map((a) => a.id)).toEqual(["z", "late", "t"]);
  });

  it("draws zones, then arrows below the entities, and texts above", () => {
    const d = clone(doc);
    d.phases[1]!.annotations.reverse();
    const items = sceneAt(d, at(d, 1, 1)).annotations.map((a) => [a.type, a.layer]);
    expect(items).toEqual([
      ["zone", "under"],
      ["arrow", "under"],
      ["text", "over"],
    ]);
  });
});

describe("drawing order and trails", () => {
  it("equipment first, then players, then the ball", () => {
    const doc = richBoard();
    const kinds = sceneAt(doc, 0).entities.map((e) => e.kind);
    expect(kinds.indexOf("ball")).toBe(kinds.length - 1);
    expect(kinds.lastIndexOf("cone")).toBeLessThan(kinds.indexOf("goalkeeper"));
    expect(kinds.lastIndexOf("goal")).toBeLessThan(kinds.indexOf("player"));
  });

  it("trails show the movement just made, only with showTrails", () => {
    const doc = board(
      [P("a"), P("b")],
      [
        { positions: { a: { x: 0, y: 0 }, b: { x: 0, y: 10 } } },
        {
          positions: { a: { x: 10, y: 0 }, b: { x: 10, y: 10 } },
          motion: { a: { easing: "linear", via: { x: 5, y: 5 } } },
        },
      ],
    );
    expect(entity(sceneAt(doc, at(doc, 1, 0.5)), "a")!.trail).toBeUndefined();

    const withTrails = clone(doc);
    withTrails.settings.showTrails = true;
    expect(entity(sceneAt(withTrails, at(withTrails, 1, 0)), "a")!.trail).toBeUndefined();
    const s = sceneAt(withTrails, at(withTrails, 1, 0.5));
    const a = entity(s, "a")!;
    expect(a.trail).toEqual({ from: { x: 0, y: 0 }, via: { x: 2.5, y: 2.5 }, to: { x: a.x, y: a.y } });
    expect(entity(s, "b")!.trail).toMatchObject({ from: { x: 0, y: 10 } });
    expect(entity(s, "b")!.trail!.via).toBeUndefined();
  });
});

describe("criterion 2: smooth movement across phases", () => {
  // 4 phases moving 3 players each, with a carry and a pass: nothing may jump.
  const ids = ["a1", "a2", "a3", "b1", "b2", "b3"];
  const doc = board(
    [
      ...ids.map((id) => P(id, id.startsWith("a") ? "A" : "B")),
      { id: "ball", kind: "ball" },
      { id: "c", kind: "cone" },
    ],
    [
      {
        positions: {
          a1: { x: 20, y: 20 },
          a2: { x: 20, y: 48 },
          a3: { x: 35, y: 34 },
          b1: { x: 50, y: 20 },
          b2: { x: 50, y: 48 },
          b3: { x: 45, y: 34 },
          c: { x: 1, y: 1 },
        },
        ball: { type: "carry", owner: "a3" },
      },
      {
        positions: { a1: { x: 30, y: 15 }, a3: { x: 42, y: 40 }, b3: { x: 44, y: 40 } },
        ball: { type: "carry", owner: "a3" },
      },
      {
        positions: { a1: { x: 45, y: 12 }, a2: { x: 35, y: 55 }, b1: { x: 47, y: 16 } },
        motion: { a1: { via: { x: 40, y: 20 } } },
        ball: { type: "pass", from: "a3", to: "a1", start: 0.1, end: 0.9 },
      },
      {
        positions: { a1: { x: 60, y: 20 }, b1: { x: 55, y: 22 }, b2: { x: 52, y: 40 } },
        enter: [],
        ball: { type: "carry", owner: "a1" },
      },
    ],
  );

  it("no entity moves more than 0.25 m between frames 1/240 s apart", () => {
    const total = totalDuration(doc);
    const dt = 1 / 240;
    let prev = sceneAt(doc, 0);
    let worst = 0;
    for (let t = dt; t <= total + 1e-9; t += dt) {
      const s = sceneAt(doc, t);
      for (const e of s.entities) {
        const before = entity(prev, e.id);
        expect(before, `${e.id} sparisce a t = ${t}`).toBeDefined();
        worst = Math.max(worst, dist(before!, e));
      }
      prev = s;
    }
    expect(worst).toBeLessThan(0.25);
  });
});

describe("stillScene", () => {
  const doc = richBoard();

  it("shows a phase with the movement completed and every annotation fully visible", () => {
    const s = stillScene(doc, 1);
    expect(s.phaseIndex).toBe(1);
    expect(s.progress).toBe(1);
    expect(entity(s, "a4")).toMatchObject({ x: 18, y: 20 });
    expect(s.annotations.map((a) => [a.id, a.opacity])).toEqual([
      ["p1", 1],
      ["r1", 1],
    ]);
  });

  it("works for phase 0 and for a one-phase board, where sceneAt(0) is still fading in", () => {
    const one = board(
      [P("a")],
      [
        {
          positions: { a: { x: 5, y: 5 } },
          annotations: [{ id: "t", type: "text", at: { x: 1, y: 1 }, text: "x", size: "s" }],
        },
      ],
    );
    expect(sceneAt(one, 0).annotations).toEqual([]);
    expect(stillScene(one, 0).annotations).toHaveLength(1);
  });

  it("clamps the phase index", () => {
    expect(stillScene(doc, 99).phaseIndex).toBe(doc.phases.length - 1);
    expect(stillScene(doc, -1).phaseIndex).toBe(0);
  });
});
