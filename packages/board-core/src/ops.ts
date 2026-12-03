/**
 * Editing operations on a BoardDoc (docs/BOARDMIND_PROGETTAZIONE.md §7.2, §12).
 * Every operation is pure: it returns a new document and never mutates its input, sharing the
 * untouched parts. The editor builds every user action from these, and `History` keeps the
 * snapshots for undo/redo.
 */
import { DEFAULT_HOLD, defaultTeam } from "./create";
import { ui } from "@trama/tokens";
import { LIMITS } from "./limits";
import type {
  Anchor,
  Annotation,
  BallMotion,
  BoardDoc,
  BoardSettings,
  Entity,
  Motion,
  Phase,
  Pitch,
  Pos,
  PhaseCamera,
  Team,
} from "./types";

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** A partial update where `undefined` removes the field. */
export type Patch<T> = { [K in keyof T]?: T[K] | undefined };
export type NewEntity = Omit<Entity, "id"> & { id?: string };
export type NewAnnotation = DistributiveOmit<Annotation, "id"> & { id?: string };

/** Default movement time of a new phase, in seconds. */
export const DEFAULT_DURATION = 2;

// ── ids and geometry ───────────────────────────────────────────────────────

/** First free id `prefix1`, `prefix2`… among entities, phases and annotations. */
export function nextId(doc: Pick<BoardDoc, "entities" | "phases">, prefix: string): string {
  const used = new Set<string>();
  for (const e of doc.entities) used.add(e.id);
  for (const ph of doc.phases) {
    used.add(ph.id);
    for (const a of ph.annotations) used.add(a.id);
  }
  let n = 1;
  while (used.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

/** `count` distinct free ids with the same prefix. */
export function freshIds(doc: Pick<BoardDoc, "entities" | "phases">, prefix: string, count: number): string[] {
  const out: string[] = [];
  let draft = doc;
  for (let k = 0; k < count; k++) {
    const id = nextId(draft, prefix);
    out.push(id);
    draft = { ...draft, entities: [...draft.entities, { id, kind: "cone" }] };
  }
  return out;
}

/** Id prefix of a new entity: team letter for players, Italian name for equipment. */
export function idPrefix(e: Pick<Entity, "kind" | "team">): string {
  if (e.kind === "player" || e.kind === "goalkeeper") return (e.team ?? "a").toLowerCase();
  const names: Record<string, string> = {
    ball: "palla",
    cone: "cono",
    marker: "cinesino",
    pole: "paletto",
    mannequin: "sagoma",
    ladder: "scala",
    hurdle: "ostacolo",
    goal: "porta",
    minigoal: "porticina",
  };
  return names[e.kind] ?? e.kind;
}

/** Rounds to a grid step (0.5 m in the editor, §7.2). */
export const snap = (v: number, step = 0.5): number => Math.round(v / step) * step;

/** Keeps a point inside the pitch plus the 5 m margin allowed by validation (§12). */
export function clampToPitch(pitch: Pick<Pitch, "w" | "h">, p: { x: number; y: number }): { x: number; y: number } {
  const m = LIMITS.outOfPitchMargin;
  return { x: Math.min(pitch.w + m, Math.max(-m, p.x)), y: Math.min(pitch.h + m, Math.max(-m, p.y)) };
}

/** Last position of an entity defined in phases 0..i (what the editor shows at phase i). */
export function positionAt(doc: BoardDoc, id: string, i: number): Pos | undefined {
  for (let k = Math.min(i, doc.phases.length - 1); k >= 0; k--) {
    const p = doc.phases[k]!.positions[id];
    if (p) return p;
  }
  return undefined;
}

const updatePhase = (doc: BoardDoc, i: number, fn: (ph: Phase) => Phase): BoardDoc => ({
  ...doc,
  phases: doc.phases.map((ph, k) => (k === i ? fn(ph) : ph)),
});

// ── entities ───────────────────────────────────────────────────────────────

/** Adds an entity placed at `pos` in phase `phaseIndex`; returns the new document and id. */
export function addEntity(
  doc: BoardDoc,
  entity: NewEntity,
  phaseIndex: number,
  pos: Pos,
): { doc: BoardDoc; id: string } {
  const id = entity.id ?? nextId(doc, idPrefix(entity));
  const { id: _ignored, ...rest } = entity;
  const created: Entity = { ...rest, id };
  const next = updatePhase({ ...doc, entities: [...doc.entities, created] }, phaseIndex, (ph) => ({
    ...ph,
    positions: { ...ph.positions, [id]: { ...pos } },
  }));
  return { doc: next, id };
}

export function updateEntity(doc: BoardDoc, id: string, patch: Patch<Omit<Entity, "id">>): BoardDoc {
  return {
    ...doc,
    entities: doc.entities.map((e) => {
      if (e.id !== id) return e;
      const out: Record<string, unknown> = { ...e, ...patch };
      // `undefined` in a patch removes the field (formats keep optional fields absent).
      for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
      return out as Entity;
    }),
  };
}

/** Sets positions in one phase (drag, group move). Later phases without a position follow. */
export function moveEntities(doc: BoardDoc, phaseIndex: number, moves: Record<string, Pos>): BoardDoc {
  return updatePhase(doc, phaseIndex, (ph) => ({ ...ph, positions: { ...ph.positions, ...moves } }));
}

/** Removes an entity's own position in a phase: it goes back to following the previous phase. */
export function clearPosition(doc: BoardDoc, phaseIndex: number, id: string): BoardDoc {
  return updatePhase(doc, phaseIndex, (ph) => {
    const { [id]: _removed, ...positions } = ph.positions;
    return { ...ph, positions };
  });
}

/**
 * Deletes entities everywhere (§12): positions, motions, enter/exit, ball rules that cite them,
 * spotlights on them. Annotations anchored to them turn into fixed points where the entity stood
 * in that phase, so arrows and zones stay on the board.
 */
export function removeEntities(doc: BoardDoc, ids: readonly string[]): BoardDoc {
  const gone = new Set(ids);
  if (!doc.entities.some((e) => gone.has(e.id))) return doc;

  const phases = doc.phases.map((ph, i): Phase => {
    const fix = (a: Anchor): Anchor => {
      if (!("entity" in a) || !gone.has(a.entity)) return a;
      const p = positionAt(doc, a.entity, i) ?? { x: 0, y: 0 };
      return { x: p.x + (a.dx ?? 0), y: p.y + (a.dy ?? 0) };
    };
    const annotations: Annotation[] = [];
    for (const a of ph.annotations) {
      switch (a.type) {
        case "arrow":
          annotations.push({ ...a, from: fix(a.from), to: fix(a.to) });
          break;
        case "zone":
        case "line":
          annotations.push({ ...a, points: a.points.map(fix) });
          break;
        case "text":
          annotations.push({ ...a, at: fix(a.at) });
          break;
        case "spotlight":
          if (!gone.has(a.target)) annotations.push(a);
          break;
        case "connect": {
          // A link needs at least two players: below that it goes.
          const members = a.members.filter((m) => !gone.has(m));
          if (members.length >= 2) annotations.push(members.length === a.members.length ? a : { ...a, members });
          break;
        }
      }
    }
    const out: Phase = {
      ...ph,
      positions: Object.fromEntries(Object.entries(ph.positions).filter(([id]) => !gone.has(id))),
      annotations,
    };
    if (ph.motion) out.motion = Object.fromEntries(Object.entries(ph.motion).filter(([id]) => !gone.has(id)));
    if (ph.enter) out.enter = ph.enter.filter((id) => !gone.has(id));
    if (ph.exit) out.exit = ph.exit.filter((id) => !gone.has(id));
    const ball = ph.ball;
    const cites =
      ball?.type === "carry"
        ? gone.has(ball.owner)
        : ball?.type === "pass"
          ? gone.has(ball.from) || gone.has(ball.to)
          : false;
    if (cites) delete out.ball;
    return tidy(out);
  });
  return { ...doc, entities: doc.entities.filter((e) => !gone.has(e.id)), phases };
}

/** Drops empty optional containers, so documents stay minimal. */
function tidy(ph: Phase): Phase {
  const out = { ...ph };
  if (out.motion && Object.keys(out.motion).length === 0) delete out.motion;
  if (out.enter?.length === 0) delete out.enter;
  if (out.exit?.length === 0) delete out.exit;
  return out;
}

/** Copies entities (and their position in the phase) with new ids, shifted by `offset`. */
export function duplicateEntities(
  doc: BoardDoc,
  ids: readonly string[],
  phaseIndex: number,
  offset = { x: 2, y: 2 },
): { doc: BoardDoc; ids: string[] } {
  let next = doc;
  const created: string[] = [];
  for (const id of ids) {
    const e = doc.entities.find((x) => x.id === id);
    const p = positionAt(doc, id, phaseIndex);
    if (!e || !p) continue;
    const { id: _old, ...rest } = e;
    const r = addEntity(next, rest, phaseIndex, clampToPitch(doc.pitch, { x: p.x + offset.x, y: p.y + offset.y }));
    next = r.doc;
    created.push(r.id);
  }
  return { doc: next, ids: created };
}

// ── phases ─────────────────────────────────────────────────────────────────

/**
 * «+ Fase» (§7.2): a new phase after `after` that starts from the positions reached there (they
 * are inherited, so the user only moves who moves). Returns the new phase's index.
 */
export function addPhase(doc: BoardDoc, after = doc.phases.length - 1): { doc: BoardDoc; index: number } {
  const phase: Phase = {
    id: nextId(doc, "f"),
    duration: DEFAULT_DURATION,
    hold: DEFAULT_HOLD,
    positions: {},
    annotations: [],
  };
  const phases = [...doc.phases];
  phases.splice(after + 1, 0, phase);
  return { doc: { ...doc, phases }, index: after + 1 };
}

/** A copy of phase `i` (positions, motions, ball, annotations with new ids) right after it. */
export function duplicatePhase(doc: BoardDoc, i: number): { doc: BoardDoc; index: number } {
  const src = doc.phases[i]!;
  const ids = freshIds(doc, "an", src.annotations.length);
  const annotations = src.annotations.map((a, k) => ({ ...a, id: ids[k]! }));
  const copy: Phase = {
    ...src,
    id: nextId(doc, "f"),
    annotations,
    duration: i === 0 ? DEFAULT_DURATION : src.duration,
  };
  const phases = [...doc.phases];
  phases.splice(i + 1, 0, copy);
  return { doc: { ...doc, phases }, index: i + 1 };
}

/**
 * Deletes phase `i` (never the last remaining one). Its movements disappear: later phases go
 * straight from the previous positions. Deleting phase 0 moves its positions into the new first
 * phase (where that phase has none), since phase 0 is where everyone starts.
 */
export function removePhase(doc: BoardDoc, i: number): BoardDoc {
  if (doc.phases.length <= 1 || i < 0 || i >= doc.phases.length) return doc;
  const phases = doc.phases.filter((_, k) => k !== i);
  if (i === 0) {
    const first = phases[0]!;
    phases[0] = { ...first, positions: { ...doc.phases[0]!.positions, ...first.positions } };
    if (!first.ball && doc.phases[0]!.ball) phases[0] = { ...phases[0], ball: doc.phases[0]!.ball };
  }
  return { ...doc, phases };
}

/**
 * Moves a phase to another place in the strip. Positions are first written out in full for
 * every phase (what each one shows), so reordering never changes what a phase looks like.
 */
export function movePhase(doc: BoardDoc, from: number, to: number): BoardDoc {
  const n = doc.phases.length;
  if (from === to || from < 0 || to < 0 || from >= n || to >= n) return doc;
  const baked = doc.phases.map((ph, i) => {
    const positions: Record<string, Pos> = {};
    for (const e of doc.entities) {
      const p = positionAt(doc, e.id, i);
      if (p) positions[e.id] = p;
    }
    return { ...ph, positions };
  });
  const [moved] = baked.splice(from, 1);
  baked.splice(to, 0, moved!);
  return { ...doc, phases: baked };
}

export type PhasePatch = Partial<Pick<Phase, "duration" | "hold" | "caption">>;

export function setPhase(doc: BoardDoc, i: number, patch: PhasePatch): BoardDoc {
  return updatePhase(doc, i, (ph) => {
    const out: Phase = { ...ph, ...patch };
    if (patch.caption !== undefined && patch.caption.trim() === "") delete out.caption;
    return out;
  });
}

/** Sets or clears (`undefined`: the previous phase's) the camera of phase `i` (board/3). */
export function setPhaseCamera(doc: BoardDoc, i: number, camera: PhaseCamera | undefined): BoardDoc {
  return updatePhase(doc, i, (ph) => {
    const { camera: _c, ...rest } = ph;
    return camera ? { ...rest, camera } : rest;
  });
}

/** Sets or clears (`undefined`) how an entity moves towards phase `i`. */
export function setMotion(doc: BoardDoc, i: number, id: string, motion: Motion | undefined): BoardDoc {
  return updatePhase(doc, i, (ph) => {
    const all = { ...ph.motion };
    if (motion && Object.keys(motion).length) all[id] = motion;
    else delete all[id];
    return tidy({ ...ph, motion: all });
  });
}

/** Sets or clears (`undefined`) the ball rule of phase `i`. */
export function setBall(doc: BoardDoc, i: number, ball: BallMotion | undefined): BoardDoc {
  return updatePhase(doc, i, (ph) => {
    const out: Phase = { ...ph };
    if (ball) out.ball = ball;
    else delete out.ball;
    return out;
  });
}

/** Turns an entity's entrance or exit in phase `i` on or off. */
export function setPresence(doc: BoardDoc, i: number, id: string, list: "enter" | "exit", on: boolean): BoardDoc {
  return updatePhase(doc, i, (ph) => {
    const other = list === "enter" ? "exit" : "enter";
    const current = (ph[list] ?? []).filter((x) => x !== id);
    const out: Phase = { ...ph, [list]: on ? [...current, id] : current };
    if (on) out[other] = (ph[other] ?? []).filter((x) => x !== id);
    return tidy(out);
  });
}

// ── annotations ────────────────────────────────────────────────────────────

export function addAnnotation(doc: BoardDoc, i: number, annotation: NewAnnotation): { doc: BoardDoc; id: string } {
  const id = annotation.id ?? nextId(doc, "an");
  const created = { ...annotation, id } as Annotation;
  return { doc: updatePhase(doc, i, (ph) => ({ ...ph, annotations: [...ph.annotations, created] })), id };
}

export function updateAnnotation(
  doc: BoardDoc,
  i: number,
  id: string,
  patch: Patch<DistributiveOmit<Annotation, "id" | "type">>,
): BoardDoc {
  return updatePhase(doc, i, (ph) => ({
    ...ph,
    annotations: ph.annotations.map((a) => {
      if (a.id !== id) return a;
      const out: Record<string, unknown> = { ...a, ...patch };
      for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
      return out as Annotation;
    }),
  }));
}

/**
 * «Applica a tutte le fasi» (§4.3, board/2): the style patch goes to the annotation with this id
 * in every phase that has one.
 */
export function updateAnnotationEverywhere(
  doc: BoardDoc,
  id: string,
  patch: Patch<DistributiveOmit<Annotation, "id" | "type">>,
): BoardDoc {
  let out = doc;
  doc.phases.forEach((ph, i) => {
    if (ph.annotations.some((a) => a.id === id)) out = updateAnnotation(out, i, id, patch);
  });
  return out;
}

/** Style of a new link between players (§16.1, «Collega»). */
export const DEFAULT_CONNECT = { color: ui.dark.accent, width: 0.3 } as const;

/**
 * «Collega» (§2, §4.3): links the selected players in phase `i` with an open line or a closed zone,
 * or (`mode: "none"`) removes the links among them. An existing link that holds exactly these
 * players is changed in place, so switching between open and closed never stacks two links.
 * With `none`, links fully inside the selection go; links that only partly overlap lose the
 * selected members (and go below two).
 */
export function connectEntities(
  doc: BoardDoc,
  i: number,
  ids: readonly string[],
  mode: "open" | "closed" | "none",
  style: { color?: string; width?: number; fill?: string; id?: string } = {},
): { doc: BoardDoc; id: string | null } {
  const sel = [...new Set(ids)].filter((id) => doc.entities.some((e) => e.id === id));
  const phase = doc.phases[i];
  if (!phase) return { doc, id: null };
  const same = (a: Annotation) =>
    a.type === "connect" && a.members.length === sel.length && a.members.every((m) => sel.includes(m));
  if (mode === "none") {
    const chosen = new Set(sel);
    return {
      doc: updatePhase(doc, i, (ph) => ({
        ...ph,
        annotations: ph.annotations.flatMap((a): Annotation[] => {
          if (a.type !== "connect") return [a];
          const rest = a.members.filter((m) => !chosen.has(m));
          if (rest.length === a.members.length) return [a];
          return rest.length >= 2 ? [{ ...a, members: rest }] : [];
        }),
      })),
      id: null,
    };
  }
  if (sel.length < 2) return { doc, id: null };
  const existing = phase.annotations.find(same);
  if (existing) {
    const patch: Record<string, unknown> = { mode };
    if (style.color) patch.color = style.color;
    if (style.width) patch.width = style.width;
    if (style.fill) patch.fill = style.fill;
    return { doc: updateAnnotation(doc, i, existing.id, patch), id: existing.id };
  }
  const created = addAnnotation(doc, i, {
    ...(style.id && !phase.annotations.some((a) => a.id === style.id) ? { id: style.id } : {}),
    type: "connect",
    members: sel,
    mode,
    color: style.color ?? DEFAULT_CONNECT.color,
    width: style.width ?? DEFAULT_CONNECT.width,
    ...(style.fill ? { fill: style.fill } : {}),
  });
  return created;
}

export function removeAnnotations(doc: BoardDoc, i: number, ids: readonly string[]): BoardDoc {
  const gone = new Set(ids);
  return updatePhase(doc, i, (ph) => ({ ...ph, annotations: ph.annotations.filter((a) => !gone.has(a.id)) }));
}

// ── document ───────────────────────────────────────────────────────────────

export function setTitle(doc: BoardDoc, title: string): BoardDoc {
  return { ...doc, title };
}

export function setSettings(doc: BoardDoc, patch: Partial<BoardSettings>): BoardDoc {
  return { ...doc, settings: { ...doc.settings, ...patch } };
}

/** Changes the pitch; positions are kept in metres (entities may end up off a smaller pitch). */
export function setPitch(doc: BoardDoc, patch: Partial<Pitch>): BoardDoc {
  return { ...doc, pitch: { ...doc.pitch, ...patch } };
}

/** Adds a team with default colours if it is missing (e.g. the jollies, team N). */
export function ensureTeam(doc: BoardDoc, id: Team["id"]): BoardDoc {
  if (doc.teams.some((t) => t.id === id)) return doc;
  return { ...doc, teams: [...doc.teams, defaultTeam(id, doc.pitch.surface)] };
}

export function updateTeam(doc: BoardDoc, id: Team["id"], patch: Partial<Omit<Team, "id">>): BoardDoc {
  return { ...doc, teams: doc.teams.map((t) => (t.id === id ? { ...t, ...patch } : t)) };
}

/** Stamps `meta.updatedAt` (call when saving, not on every edit, to keep edits pure). */
export function touch(doc: BoardDoc, now: string): BoardDoc {
  return { ...doc, meta: { ...doc.meta, updatedAt: now } };
}
