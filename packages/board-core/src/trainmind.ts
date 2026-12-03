/**
 * Conversion between TrainMind's exercise schema and BoardDoc (docs/BOARDMIND_PROGETTAZIONE.md §10).
 * TrainMind: `{ campo, w, h, el: [{ k, x, y, x2?, y2? }] }`, metres, origin top-left: the same
 * convention as BoardDoc, so positions carry over unchanged. A schema becomes a one-phase board.
 */
import { createBoard, DEFAULT_HOLD, defaultTeam } from "./create";
import { it } from "./it";
import type { Anchor, Annotation, BoardDoc, Entity, Pitch, Pos, Team } from "./types";

// ── TrainMind format ───────────────────────────────────────────────────────

export type TrainMindField = "intero" | "meta" | "area" | "rett";
export type TrainMindPiece = "A" | "B" | "J" | "P" | "palla" | "cono" | "porta" | "porticina";
export type TrainMindLine = "corsa" | "passaggio" | "conduzione";
export type TrainMindKind = TrainMindPiece | TrainMindLine;

export interface TrainMindElement {
  k: TrainMindKind;
  x: number;
  y: number;
  x2?: number;
  y2?: number;
}

export interface TrainMindSchema {
  campo: TrainMindField;
  w: number;
  h: number;
  el: TrainMindElement[];
}

/** TrainMind's fields (app/src/board.js `FIELDS`). */
const FIELDS: Record<TrainMindField, { w: number; h: number }> = {
  intero: { w: 105, h: 68 },
  meta: { w: 52.5, h: 68 },
  area: { w: 36, h: 44 },
  rett: { w: 40, h: 30 },
};
const KINDS: readonly string[] = [
  "A",
  "B",
  "J",
  "P",
  "palla",
  "cono",
  "porta",
  "porticina",
  "corsa",
  "passaggio",
  "conduzione",
];
const LINES: readonly string[] = ["corsa", "passaggio", "conduzione"];

/** TrainMind's colours (app/src/board.js `PCOL` and the jolly's border). */
export const TRAINMIND_COLORS = {
  A: "#E4572E",
  B: "#2F6FDB",
  J: "#F2C230",
  P: "#1E1E1E",
  jollyBorder: "#5A4700",
} as const;

const r1 = (v: number): number => Math.round(v * 10) / 10;
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Port of TrainMind's `normalizeSchema` (app/src/board.js): accepts old and loose schemas
 * (array elements, `x1`/`y1`, out-of-range values) and returns what TrainMind would store.
 * Returns null when the input is not an object.
 */
export function normalizeTrainMindSchema(input: unknown): TrainMindSchema | null {
  if (!input || typeof input !== "object") return null;
  const r = input as Record<string, unknown>;
  const campo: TrainMindField = typeof r.campo === "string" && r.campo in FIELDS ? (r.campo as TrainMindField) : "rett";
  const F = FIELDS[campo];
  let w = num(r.w) || F.w;
  let h = num(r.h) || F.h;
  if (campo !== "rett") {
    w = F.w;
    h = F.h;
  }
  w = Math.min(110, Math.max(5, w));
  h = Math.min(75, Math.max(4, h));
  if (h > w && campo === "rett") [w, h] = [h, w];
  const cl = (v: unknown, max: number) => r1(Math.min(max + 4, Math.max(-4, num(v))));

  const el: TrainMindElement[] = [];
  for (const x of (Array.isArray(r.el) ? r.el : []).slice(0, 60)) {
    const o = Array.isArray(x)
      ? { k: x[0], x: x[1], y: x[2], x2: x[3], y2: x[4] }
      : typeof x === "object" && x !== null
        ? (() => {
            const e = x as Record<string, unknown>;
            return { k: e.k, x: e.x ?? e.x1, y: e.y ?? e.y1, x2: e.x2, y2: e.y2 };
          })()
        : { k: undefined, x: 0, y: 0, x2: 0, y2: 0 };
    if (typeof o.k !== "string" || !KINDS.includes(o.k)) continue;
    const e: TrainMindElement = { k: o.k as TrainMindKind, x: cl(o.x, w), y: cl(o.y, h) };
    if (LINES.includes(o.k)) {
      e.x2 = cl(o.x2, w);
      e.y2 = cl(o.y2, h);
    }
    el.push(e);
  }
  return { campo, w, h, el };
}

// ── TrainMind → BoardDoc ───────────────────────────────────────────────────

const PITCH_KIND: Record<TrainMindField, Pitch["kind"]> = { intero: "full", meta: "half", area: "box", rett: "rect" };
const FIELD_OF: Record<Pitch["kind"], TrainMindField> = { full: "intero", half: "meta", box: "area", rect: "rett" };
const ARROW: Record<TrainMindLine, "run" | "pass" | "dribble"> = {
  corsa: "run",
  passaggio: "pass",
  conduzione: "dribble",
};

export interface FromTrainMindOptions {
  id?: string;
  /** Usually the exercise name. */
  title?: string;
  now?: string;
  /**
   * Pitch of the result: TrainMind's striped grass by default (imports stay as they were); "trama" for the
   * suite's own drawings of the base drills (Identità I7), with the Trama teams.
   */
  surface?: "stripes" | "trama";
}

/**
 * Converts a TrainMind schema (any stored version) to a valid one-phase BoardDoc.
 * - A/B/J → players of teams A/B/N (team N only if there are jollies); P → goalkeeper of the
 *   team whose half it stands in (TrainMind's goalkeepers have no team).
 * - Goals face the pitch: `rotation` 0 on the left line (mouth towards +x), 180 on the right one.
 * - Arrows become `arrow` annotations with fixed points: TrainMind does not tie them to players.
 * Throws `TypeError` if the input is not a schema at all.
 */
export function fromTrainMind(input: unknown, options: FromTrainMindOptions = {}): BoardDoc {
  const sc = normalizeTrainMindSchema(input);
  if (!sc) throw new TypeError(it.trainmind.notASchema);
  const { surface = "stripes", ...rest } = options;
  const doc = createBoard({
    ...rest,
    ...(rest.title === undefined ? { title: it.trainmind.defaultTitle } : {}),
  });
  doc.pitch = {
    kind: PITCH_KIND[sc.campo],
    w: sc.w,
    h: sc.h,
    surface,
    marks: sc.campo === "rett" ? "none" : "standard",
    view: "top",
  };

  const hasJolly = sc.el.some((e) => e.k === "J");
  doc.teams =
    surface === "trama"
      ? (["A", "B", ...(hasJolly ? (["N"] as const) : [])] as const).map((id) => defaultTeam(id, "trama"))
      : trainMindTeams(hasJolly);

  const counters = new Map<string, number>();
  const nextId = (prefix: string) => {
    const n = (counters.get(prefix) ?? 0) + 1;
    counters.set(prefix, n);
    return `${prefix}${n}`;
  };
  const entities: Entity[] = [];
  const positions: Record<string, Pos> = {};
  const annotations: Annotation[] = [];

  for (const e of sc.el) {
    if (e.k === "corsa" || e.k === "passaggio" || e.k === "conduzione") {
      annotations.push({
        id: nextId("fr"),
        type: "arrow",
        style: ARROW[e.k],
        from: { x: e.x, y: e.y },
        to: { x: e.x2 ?? e.x, y: e.y2 ?? e.y },
      });
      continue;
    }
    const left = e.x <= sc.w / 2;
    let entity: Entity;
    switch (e.k) {
      case "A":
      case "B":
        entity = { id: nextId(e.k.toLowerCase()), kind: "player", team: e.k };
        break;
      case "J":
        entity = { id: nextId("n"), kind: "player", team: "N" };
        break;
      case "P":
        entity = { id: nextId("p"), kind: "goalkeeper", team: left ? "A" : "B" };
        break;
      case "palla":
        entity = { id: nextId("palla"), kind: "ball" };
        break;
      case "cono":
        entity = { id: nextId("cono"), kind: "cone" };
        break;
      case "porta":
      case "porticina":
        entity = { id: nextId(e.k), kind: e.k === "porta" ? "goal" : "minigoal", rotation: left ? 0 : 180 };
        break;
    }
    entities.push(entity);
    positions[entity.id] = { x: e.x, y: e.y };
  }

  doc.entities = entities;
  doc.phases = [{ id: "f1", duration: 0, hold: DEFAULT_HOLD, positions, annotations }];
  return doc;
}

function trainMindTeams(withJolly: boolean): Team[] {
  const teams: Team[] = [
    { id: "A", name: it.defaults.teamA, primary: TRAINMIND_COLORS.A, secondary: "#FFFFFF", text: "#FFFFFF" },
    { id: "B", name: it.defaults.teamB, primary: TRAINMIND_COLORS.B, secondary: "#FFFFFF", text: "#FFFFFF" },
  ];
  if (withJolly) {
    teams.push({
      id: "N",
      name: it.defaults.neutrals,
      primary: TRAINMIND_COLORS.J,
      secondary: TRAINMIND_COLORS.jollyBorder,
      text: TRAINMIND_COLORS.P,
    });
  }
  return teams;
}

// ── BoardDoc → TrainMind ───────────────────────────────────────────────────

const PIECE: Partial<Record<Entity["kind"], TrainMindPiece>> = {
  ball: "palla",
  cone: "cono",
  marker: "cono",
  goal: "porta",
  minigoal: "porticina",
};
const LINE_OF: Record<string, TrainMindLine> = {
  run: "corsa",
  press: "corsa",
  pass: "passaggio",
  long: "passaggio",
  dribble: "conduzione",
};

/**
 * Converts one phase of a board (default: the first) back to a TrainMind schema, e.g. for the
 * exercise thumbnail. Lossy by nature: TrainMind has no zones, lines, texts, poles, ladders,
 * hurdles or mannequins (dropped), markers become cones, `press`/`long` arrows become run/pass,
 * curved arrows become straight. Entities take their position as of the end of that phase.
 */
export function toTrainMind(doc: BoardDoc, phaseIndex = 0): TrainMindSchema {
  const at = new Map<string, Pos>();
  for (let k = 0; k <= phaseIndex && k < doc.phases.length; k++) {
    for (const [id, pos] of Object.entries(doc.phases[k]!.positions)) at.set(id, pos);
  }
  const el: TrainMindElement[] = [];
  for (const e of doc.entities) {
    const pos = at.get(e.id);
    if (!pos) continue;
    const k: TrainMindPiece | undefined =
      e.kind === "goalkeeper"
        ? "P"
        : e.kind === "player"
          ? e.team === "B"
            ? "B"
            : e.team === "N"
              ? "J"
              : "A"
          : PIECE[e.kind];
    if (k) el.push({ k, x: pos.x, y: pos.y });
  }
  const point = (a: Anchor): { x: number; y: number } | undefined => {
    if (!("entity" in a)) return a;
    const pos = at.get(a.entity);
    return pos && { x: pos.x + (a.dx ?? 0), y: pos.y + (a.dy ?? 0) };
  };
  for (const a of doc.phases[phaseIndex]?.annotations ?? []) {
    if (a.type !== "arrow") continue;
    const from = point(a.from);
    const to = point(a.to);
    if (from && to) el.push({ k: LINE_OF[a.style]!, x: from.x, y: from.y, x2: to.x, y2: to.y });
  }
  return normalizeTrainMindSchema({ campo: FIELD_OF[doc.pitch.kind], w: doc.pitch.w, h: doc.pitch.h, el })!;
}
