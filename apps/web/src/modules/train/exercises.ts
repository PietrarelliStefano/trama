/**
 * Exercises of a session and of the library: drawing (Trama Board document, or TrainMind's old schema
 * converted), SVG preview, copy from a library exercise and back, teams of the session.
 */
import { autoSchema, createBoard, fromTrainMind, migrate, stillScene, type BoardDoc } from "@trama/board-core";
import { buildDrawList, renderCanvas, renderSvg } from "@trama/board-render";
import type { Drill, DrillInput, LineupDoc, Player } from "@trama/core-data";
import {
  coverage,
  lineupPlayer,
  lineupStrings,
  mulberry32,
  needsOf,
  proposeSessionTeams,
  proposeStarters,
  parseTeams,
  roleOf,
  sessionSystems,
} from "@trama/lineup";
import { BASE_DRILLS, drillCopy, teamsModeOf, type Exercise, type SessionTeam, type TeamsMode } from "@trama/method";
import baseDrawings from "@trama/board-core/fixtures/trainmind-base-drills.json";
import { it } from "../../it";

/**
 * Drawings of TrainMind's base drills, including the ones TrainMind draws automatically (`auto`): by id
 * and by name, so template sessions (copies without a drawing) get theirs too.
 */
const BASE_SCHEMAS = new Map<string, unknown>();
for (const d of baseDrawings.drills as { id: string; nome: string; schema?: unknown }[])
  if (d.schema) {
    BASE_SCHEMAS.set(d.id, d.schema);
    BASE_SCHEMAS.set(d.nome, d.schema);
  }

/** The drawing of an exercise as a board, or null: `board` first, then TrainMind's `schema`. */
export function exerciseBoard(e: Exercise): BoardDoc | null {
  try {
    if (e.board) return migrate(e.board);
    const schema = e.schema ?? BASE_SCHEMAS.get(e.name);
    // Drawings made from a schema (base drills, TrainMind's, the guessed ones) start on the Trama pitch (I7).
    if (schema) return fromTrainMind(schema, { title: e.name, surface: "trama" });
    // As TrainMind: without a drawing, one guessed from the text (space, players), when it names the players.
    const auto = autoSchema({ name: e.name, space: e.space, players: e.players, description: e.description });
    if (auto.el.some((x) => x.k === "A" || x.k === "B"))
      return fromTrainMind(auto, { title: e.name, surface: "trama" });
  } catch {
    return null;
  }
  return null;
}

/** A board to start drawing an exercise that has none. */
export const blankBoard = (title: string): BoardDoc => createBoard({ title });

/** Still SVG of the first phase (the board's own renderer, as previews and exports). */
export function boardSvg(doc: BoardDoc, label: string): string {
  return renderSvg(stillScene(doc, 0), { label });
}

export interface LibraryEntry {
  /** "org:<uuid>" or "base:<id>". */
  key: string;
  source: "org" | "base";
  exercise: Exercise;
  category: string;
  drill?: Drill;
}

const TEXT_KEYS = ["space", "players", "description", "principle", "coaching", "system", "setup"] as const;

/** A library exercise as the copy that goes into a session (with its origin and version). */
export function fromDrill(d: Drill): Exercise {
  const x = d.exercise;
  const text = (k: string) => (typeof x[k] === "string" ? (x[k] as string) : "");
  const e: Exercise = {
    name: d.name,
    phase: d.phase ?? "centrale",
    minutes: d.minutes ?? 15,
    space: text("space"),
    players: text("players"),
    description: text("description"),
    principle: text("principle"),
    coaching: text("coaching"),
    drillId: d.id,
    drillVersion: d.version,
  };
  if (text("system")) e.system = text("system");
  if (text("setup")) e.setup = text("setup");
  if (d.board) e.board = structuredClone(d.board);
  // Drills imported from TrainMind keep its drawing until someone redraws them.
  else if (x.schema) e.schema = structuredClone(x.schema);
  return e;
}

/** What goes into the library from an exercise of a session (the drawing as a board). */
export function toDrillInput(e: Exercise, category: string | null = null): DrillInput {
  const exercise: Record<string, unknown> = {};
  for (const k of TEXT_KEYS) if (e[k]) exercise[k] = e[k];
  const board = exerciseBoard(e);
  return {
    name: e.name,
    category,
    phase: e.phase || null,
    minutes: e.minutes || null,
    exercise,
    board: board as unknown as DrillInput["board"],
  };
}

/** The club's library exercise with the same name (case and spaces ignored): saved again, not doubled. */
export const sameNameDrill = (drills: readonly Drill[], name: string) =>
  drills.find((d) => d.name.trim().toLowerCase() === name.trim().toLowerCase());

/** The organisation's exercises first, then TrainMind's base library. */
export function libraryEntries(drills: readonly Drill[]): LibraryEntry[] {
  return [
    ...drills.map((d) => ({
      key: `org:${d.id}`,
      source: "org" as const,
      exercise: fromDrill(d),
      category: d.category ?? "",
      drill: d,
    })),
    ...BASE_DRILLS.map((d) => {
      const exercise = drillCopy(d);
      const schema = BASE_SCHEMAS.get(d.id);
      if (!exercise.schema && schema) exercise.schema = structuredClone(schema);
      return { key: `base:${d.id}`, source: "base" as const, exercise, category: d.category };
    }),
  ];
}

/** Search over name, principle, description and category (case and accents ignored). */
export function searchLibrary(entries: readonly LibraryEntry[], query: string, phase: string): LibraryEntry[] {
  const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const q = norm(query.trim());
  return entries.filter(
    (e) =>
      (!phase || e.exercise.phase === phase) &&
      (!q || norm([e.exercise.name, e.exercise.principle, e.exercise.description, e.category].join(" ")).includes(q)),
  );
}

/** Library exercise newer than the copy in the session, if any. */
export const newerInLibrary = (e: Exercise, drills: readonly Drill[]): Drill | null => {
  const d = e.drillId ? drills.find((x) => x.id === e.drillId) : undefined;
  return d && e.drillVersion !== undefined && d.version > e.drillVersion ? d : null;
};

/** Teams of the session from the players there (`proposeSessionTeams`, seeded: same seed, same teams). */
export function sessionTeams(
  players: readonly Player[],
  k: number,
  exercises: readonly Exercise[],
  seed: number,
  /** TrainMind balances on the match system of the week and the team's systems too. */
  systems: { matchSystem?: string | null; teamSystems?: readonly string[] } = {},
): SessionTeam[] {
  const present = players.map((p) => lineupPlayer({ id: p.id, positions: p.positions, foot: p.foot }));
  return proposeSessionTeams(present, k, teamsSystems(exercises, systems), mulberry32(seed));
}

/** An exercise played by teams (TrainMind's `isTeamGame`): not warm-up or conditioning, with numbers or a game. */
export const isTeamGame = (e: Pick<Exercise, "phase" | "name" | "players" | "description">) =>
  e.phase !== "attivazione" &&
  e.phase !== "condizionale" &&
  (parseTeams(e).sizes.length > 0 || /partita|squadre|torneo|rondo|possesso/i.test(`${e.name} ${e.players ?? ""}`));

/**
 * How the teams of the day play an exercise (TrainMind's `exMode`): the coach's choice, otherwise sub-groups on two
 * fields (two games, «2 campi», tournament, rondo), whole teams for a game, nothing for the rest.
 */
export function teamsMode(e: Exercise): TeamsMode {
  const chosen = teamsModeOf(e);
  if (chosen) return chosen;
  if (!isTeamGame(e)) return "none";
  const g = `${e.players ?? ""} ${e.name}`.toLowerCase();
  return parseTeams(e).sizes.length >= 4 || /(2|due)\s*(campi|griglie|quadrati)|torneo|parallelo|rondo/.test(g)
    ? "sub"
    : "teams";
}

/** The teams of the day in an exercise as text («Rossi contro Blu», «Campo 1: Rossi A – Blu A · …»), or "". */
export function teamsLine(mode: TeamsMode, teamCount: number): string {
  const t = it.modules.train.sessionEdit;
  const names = Array.from({ length: teamCount }, (_, k) => t.teamName(k));
  if (!teamCount || mode === "none") return "";
  if (mode === "teams") return names.join(t.against);
  return teamCount === 2 ? t.fields(names[0]!, names[1]!) : names.map((n) => `${n} A / ${n} B`).join(" · ");
}

/** The systems the teams of the day are balanced on (TrainMind: match of the week, exercises, team). */
export const teamsSystems = (
  exercises: readonly Exercise[],
  systems: { matchSystem?: string | null; teamSystems?: readonly string[] } = {},
) =>
  sessionSystems({
    matchSystem: systems.matchSystem ?? null,
    exerciseTexts: exercises.flatMap((e) => [e.name, e.players, e.description, e.system ?? ""]),
    teamSystems: systems.teamSystems ?? [],
  });

/**
 * How a team of the day covers each system (TrainMind's line under the team): «1-4-3-3 ✓», «✓ (in 8: senza
 * punta)» when the team is too small for every place, «manca centrale» otherwise.
 */
export function teamCoverage(ids: readonly string[], players: readonly Player[], systems: readonly string[]): string[] {
  const t = it.modules.train.sessionEdit;
  const pl = players
    .filter((p) => ids.includes(p.id))
    .map((p) => lineupPlayer({ id: p.id, positions: p.positions, foot: p.foot }));
  return systems.flatMap((sy) => {
    const need = needsOf(sy);
    if (!need) return [];
    const c = coverage(pl, need);
    const tot = Object.values(need).reduce((a, b) => a + b, 0);
    const list = [...new Set(c.missing)].map((m) => lineupStrings.categories[m]).join(", ");
    if (!c.missing.length) return [t.coverOk(sy)];
    if (c.missing.length <= Math.max(0, tot - pl.length)) return [t.coverSmall(sy, pl.length, list)];
    return [t.coverMissing(sy, list)];
  });
}

/**
 * Eve of the match (TrainMind's «titolari contro riserve»): team 1 the present starters of the line-up saved in
 * Squad, team 2 the present reserves, each split in A and B.
 */
export function startersTeams(
  present: readonly Player[],
  lineup: LineupDoc,
  opponentSystem: string | null,
  seed: number,
): SessionTeam[] {
  const split = proposeStarters({
    formation: { system: lineup.system, slots: lineup.slots },
    opponentSystem,
    present: present.map((p) => p.id),
    players: present.map((p) => lineupPlayer({ id: p.id, positions: p.positions, foot: p.foot })),
    random: mulberry32(seed),
  });
  return [split.starters, split.reserves];
}

/** Where a player can go in the teams of the session: a side (A, B) or the goalkeepers of a team. */
export type TeamSlot = { team: number; side: "A" | "B" | "goalkeepers" };

/** The teams with one player moved (TrainMind's manual changes); the ids of each team follow its sides. */
export function moveInTeams(teams: readonly SessionTeam[], id: string, to: TeamSlot): SessionTeam[] {
  const out = teams.map((t) => ({
    ids: t.ids.filter((x) => x !== id),
    sub: { A: t.sub.A.filter((x) => x !== id), B: t.sub.B.filter((x) => x !== id) },
    goalkeepers: t.goalkeepers.filter((x) => x !== id),
  }));
  const target = out[to.team];
  if (!target) return teams.map((t) => ({ ...t }));
  if (to.side === "goalkeepers") target.goalkeepers.push(id);
  else {
    target.sub[to.side].push(id);
    target.ids.push(id);
  }
  return out;
}

/** Roles and left-footed players of a side (TrainMind's `teamStats`), to see at a glance if it is balanced. */
export function sideStats(ids: readonly string[], players: readonly Player[]) {
  const of = ids.map((id) => players.find((p) => p.id === id)).filter((p): p is Player => !!p);
  const count = (r: string) => of.filter((p) => roleOf(p.positions) === r).length;
  // Left-footed as TrainMind counts them for balance: the two-footed too.
  return {
    DEF: count("DEF"),
    MID: count("MID"),
    FWD: count("FWD"),
    left: of.filter((p) => p.foot === "left" || p.foot === "both").length,
  };
}

/** A text field of an exercise as TrainMind or the AI stored it (string, list or object), for showing and editing. */
export function exerciseText(v: unknown): string {
  if (v === undefined || v === null) return "";
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.map(exerciseText).filter(Boolean).join("\n");
  if (typeof v === "object")
    return Object.entries(v as Record<string, unknown>)
      .map(([k, x]) => `${k}: ${exerciseText(x)}`)
      .join("\n");
  return String(v);
}

export interface ExerciseStep {
  title: string;
  players: string;
  description: string;
  /** Drawing of the step (Trama Board `board/n`), or TrainMind's `schema`: each step has its own, as in TrainMind. */
  board?: unknown;
  schema?: unknown;
}

/** The drawing of a progression step, or null (no drawing guessed from the text: only the coach's). */
export function stepBoard(st: ExerciseStep, title: string): BoardDoc | null {
  try {
    if (st.board) return migrate(st.board);
    if (st.schema) return fromTrainMind(st.schema as Parameters<typeof fromTrainMind>[0], { title });
  } catch {
    return null;
  }
  return null;
}

/** Progression steps, from TrainMind (`titolo`, `giocatori`, `descrizione`) or the AI (English keys). */
export function stepsOf(e: { steps?: unknown[] }): ExerciseStep[] {
  return (e.steps ?? []).map((x) => {
    const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    return {
      title: exerciseText(o.title ?? o.titolo),
      players: exerciseText(o.players ?? o.giocatori),
      description: exerciseText(o.description ?? o.descrizione ?? (typeof x === "string" ? x : "")),
      ...(o.board ? { board: o.board } : {}),
      ...(o.schema ? { schema: o.schema } : {}),
    };
  });
}

/**
 * The drawing of an exercise as a PNG for the PDF (board engine on a canvas, with the suite's fonts loaded),
 * and its height / width; null when the exercise has no drawing.
 */
export async function drawingPng(e: Exercise, width = 900): Promise<{ url: string; ratio: number } | null> {
  const doc = exerciseBoard(e);
  if (!doc) return null;
  const scene = stillScene(doc, 0);
  const { w, h } = buildDrawList(scene, { followCamera: false }).view;
  const ratio = h / w;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round(width * ratio);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  await document.fonts?.ready;
  renderCanvas(ctx, scene, { width: canvas.width, height: canvas.height });
  return { url: canvas.toDataURL("image/png"), ratio };
}
