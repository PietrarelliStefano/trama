/**
 * Template sessions of the morphocycle (TrainMind classic `core.js` + `board.js`: drillCopy,
 * fitDurations, ensureFinalGame, attivazione, partitaFinale, templateSession, templateWeek).
 * Same results as TrainMind on fixtures/classic-golden.json; unlike TrainMind nothing is changed in
 * place: every function returns new objects.
 */
import data from "./data/classic.json";
import { it } from "./it";
import { daysForSlots, MD_INFO, mdLabel, normMd, type MdLabel, type Weekday } from "./md";

export type ExercisePhase = "iniziale" | "centrale" | "finale" | "attivazione" | "condizionale";

/** An exercise inside a session (a copy: changing the library does not change past sessions). */
export interface Exercise {
  /** Id unique in the session (`session/2`), for the timers of the field mode. */
  id?: string;
  name: string;
  phase: ExercisePhase | string;
  minutes: number;
  space: string;
  players: string;
  description: string;
  principle: string;
  coaching: string;
  system?: string;
  setup?: string;
  conditional?: unknown;
  constraints?: unknown;
  /** Progression steps, as TrainMind stores them. */
  steps?: unknown[];
  /** TrainMind drawing (converted to a board with `fromTrainMind` of board-core). */
  schema?: unknown;
  /** Drawing as a Trama Board document (`board/n`); wins over `schema` when both are there. */
  board?: unknown;
  /** How the teams of the day play it (`session/3`, TrainMind's «Squadre / Sottogruppi A/B / Nessuna»). */
  teams?: "teams" | "sub" | "none";
  /** Library exercise this one was copied from, and its version at the time (TRAINMIND_SCORPORO §6). */
  drillId?: string;
  drillVersion?: number;
}

export interface PlannedSession {
  id: string;
  day: Weekday;
  md: MdLabel;
  type: string;
  title: string;
  focus: string;
  minutes: number;
  /** Planned RPE (CR-10). */
  rpe: number;
  exercises: Exercise[];
}

/** A drill of the base library (TrainMind's BASE_DRILLS). */
export interface LibraryDrill extends Exercise {
  id: string;
  category: string;
}

type ClassicDrill = (typeof data.drills)[number] & Record<string, unknown>;

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** An exercise of TrainMind classic (Italian fields: nome, fase, durata…) as an `Exercise` (drillCopy). */
export function classicExercise(d: Record<string, unknown>): Exercise {
  return fromClassic(d as ClassicDrill);
}

/** TrainMind's drillCopy, in English fields. */
function fromClassic(d: ClassicDrill): Exercise {
  const e: Exercise = {
    name: String(d.nome ?? ""),
    phase: String(d.fase ?? ""),
    minutes: Number(d.durata) || 0,
    space: (d.spazio as string) || "",
    players: (d.giocatori as string) || "",
    description: (d.descrizione as string) || "",
    principle: (d.principio as string) || "",
    coaching: (d.coaching as string) || "",
  };
  if (d.sistema) e.system = d.sistema as string;
  if (d.organizzazione) e.setup = d.organizzazione as string;
  if (d.condizionale) e.conditional = clone(d.condizionale);
  if (d.vincoli) e.constraints = clone(d.vincoli);
  if (Array.isArray(d.step)) e.steps = clone(d.step);
  if (d.schema) e.schema = clone(d.schema);
  return e;
}

/** The base library: drills by id. */
export const BASE_DRILLS: readonly LibraryDrill[] = (data.drills as ClassicDrill[]).map((d) => ({
  id: d.id,
  category: d.cat,
  ...fromClassic(d),
}));

/** Copy of a library drill, ready to go into a session. */
export function drillCopy(drill: Exercise): Exercise {
  const { name, phase, minutes, space, players, description, principle, coaching } = drill;
  const e: Exercise = { name, phase, minutes, space, players, description, principle, coaching };
  for (const k of ["system", "setup", "conditional", "constraints", "steps", "schema", "board"] as const)
    if (drill[k] !== undefined && drill[k] !== "") (e as unknown as Record<string, unknown>)[k] = clone(drill[k]);
  return e;
}

/** Ids of the drills of each MD day's template session. */
export const TEMPLATES = data.templates as Record<Exclude<MdLabel, "MD">, string[]>;

/**
 * Scales the minutes so they add up to `target`: each one proportionally (never below 5), the
 * rounding difference to the longest. No target, or already there: unchanged.
 */
export function fitDurations(exercises: readonly Exercise[], target: number): Exercise[] {
  const out = exercises.map((e) => ({ ...e }));
  const total = out.reduce((a, e) => a + Number(e.minutes || 0), 0);
  if (!target || !total || total === target) return out;
  for (const e of out) e.minutes = Math.max(5, Math.round((e.minutes * target) / total));
  const diff = target - out.reduce((a, e) => a + e.minutes, 0);
  const big = out.reduce((m, e, i) => (e.minutes > out[m]!.minutes ? i : m), 0);
  out[big]!.minutes += diff;
  return out;
}

/** The final themed game of a session (TrainMind's partitaFinale). */
export function finalGame(minutes: number): Exercise {
  return { ...fromClassic(data.finalGame as ClassicDrill), minutes };
}

/** Warm-up at the start of the session, varied by MD day (TrainMind's attivazione). */
export function warmUp(md: string, minutes: number): Exercise {
  const key = (data.warmupByMd as Record<string, string>)[normMd(md)] ?? "leggera";
  const w = (data.warmups as Record<string, { nome: string; descrizione: string; coaching: string }>)[key]!;
  return {
    name: w.nome,
    phase: "attivazione",
    minutes: Number(minutes) || 10,
    space: it.warmUp.space,
    players: it.warmUp.players,
    description: w.descrizione,
    principle: it.warmUp.principle,
    coaching: w.coaching,
    schema: clone(data.warmupSchema),
  };
}

const isCoolDown = (e: Exercise) => /defaticament|stretching/i.test(e.name || "");
const isGame = (e: Exercise) => /partit/i.test(e.name || "");

/**
 * Every session ends with a game of at least `min` minutes (before the cool-down, if any): the last
 * exercise if it is a game, otherwise a themed one is added. With `total`, the other exercises
 * (not warm-up, game or cool-down) are scaled to fill the session.
 */
export function ensureFinalGame(exercises: readonly Exercise[], min: number, total = 0): Exercise[] {
  const es = exercises.map((e) => ({ ...e }));
  min = Number(min) || 0;
  if (!min || !es.length) return es;
  const tail: Exercise[] = [];
  while (es.length && isCoolDown(es[es.length - 1]!)) tail.unshift(es.pop()!);
  const last = es[es.length - 1];
  if (last && isGame(last)) {
    last.phase = "finale";
    if (Number(last.minutes) < min) last.minutes = min;
  } else es.push(finalGame(min));
  const all = es.concat(tail);
  total = Number(total) || 0;
  if (total) {
    const fin = es[es.length - 1];
    const fixed = new Set(all.filter((e) => e.phase === "attivazione" || e === fin || tail.includes(e)));
    const others = all.filter((e) => !fixed.has(e));
    const room = total - [...fixed].reduce((a, e) => a + Number(e.minutes || 0), 0);
    if (others.length && room >= others.length * 5) {
      const fitted = fitDurations(others, room);
      others.forEach((e, i) => (e.minutes = fitted[i]!.minutes));
    }
  }
  return all;
}

export interface SessionOptions {
  /** Minutes of the whole session (0 = the template's own). */
  minutes?: number;
  /** Minutes of the warm-up (0 = none). Default 10. */
  warmUp?: number;
  /** Minimum minutes of the final game (0 = none). Default 15. */
  finalGame?: number;
}

let counter = 0;
const defaultId = () => `s${Date.now().toString(36)}${(counter++).toString(36)}`;

/** The template session of `day` for a team that plays on `matchDay` (TrainMind's templateSession). */
export function templateSession(
  day: Weekday,
  matchDay: number | null,
  options: SessionOptions = {},
  newId: () => string = defaultId,
): PlannedSession {
  return templateSessionFor(day, mdLabel(day, matchDay) ?? "MD-3", options, newId);
}

/** The template session of a given MD type on `day` (weeks with two matches decide the type themselves). */
export function templateSessionFor(
  day: Weekday,
  md: MdLabel,
  options: SessionOptions = {},
  newId: () => string = defaultId,
): PlannedSession {
  const info = MD_INFO[md] ?? MD_INFO["MD-3"];
  const att = Number(options.warmUp ?? 10) || 0;
  const target = Number(options.minutes) || 0;
  const ids = TEMPLATES[md as Exclude<MdLabel, "MD">] ?? TEMPLATES["MD-3"];
  let es = fitDurations(
    ids.map((id) => drillCopy(BASE_DRILLS.find((d) => d.id === id)!)),
    target ? target - att : 0,
  );
  if (att) es = [warmUp(md, att), ...es];
  es = ensureFinalGame(es, options.finalGame ?? 15, target);
  return {
    id: newId(),
    day,
    md,
    type: info.type,
    title: `${info.type} · ${md}`,
    focus: info.focus,
    minutes: es.reduce((a, e) => a + Number(e.minutes || 0), 0) || info.minutes,
    rpe: info.rpe,
    exercises: es,
  };
}

/** Week settings of a team (TrainMind's team: matchDay, sedute, giorni, durata, attivazione, partitaFinale). */
export interface WeekSettings extends SessionOptions {
  /** Usual match day (0 = Monday … 6 = Sunday), null if none. */
  matchDay: number | null;
  /** Sessions a week when `days` is not given (default 3). */
  sessions?: number;
  /** Chosen training days. */
  days?: Weekday[];
}

/** The template week: a session on each training day, never on the match day (TrainMind's templateWeek). */
export function templateWeek(
  team: WeekSettings,
  matchDay: number | null | undefined = undefined,
  newId: () => string = defaultId,
): PlannedSession[] {
  const md = matchDay === undefined ? team.matchDay : matchDay;
  const days = (team.days?.length ? team.days : daysForSlots(team.sessions || 3, md ?? 6)).filter(
    (d) => md === null || md === undefined || d !== Number(md),
  );
  return days.map((d) =>
    templateSession(
      d,
      md ?? null,
      { minutes: Number(team.minutes) || 0, warmUp: team.warmUp ?? 10, finalGame: team.finalGame ?? 15 },
      newId,
    ),
  );
}
