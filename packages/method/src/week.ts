/**
 * The week of Trama Train from the calendar (block 5): MD day of each day, the session document and the
 * week's loads built from calendar events, planned (session RPE × minutes, match 9 × 95) and real (mean
 * RPE of who was there × minutes), with the same rules as TrainMind classic (`dailyLoads`).
 */
import { dailyLoads, weekSummary } from "./load";
import { mdLabel, type MdLabel } from "./md";
import type { Exercise } from "./session";

/** Teams of a session (`proposeSessionTeams` of @trama/lineup): player ids, sub-groups A/B, goalkeepers. */
export interface SessionTeam {
  ids: string[];
  sub: { A: string[]; B: string[] };
  goalkeepers: string[];
}

/**
 * Content of a session, version 1: one main group with its exercises (as in TrainMind classic), the
 * notes and the teams of the day. Exercises may carry their drawing (`board`) and the library origin.
 * Read only: documents are written as `session/3` and versions 1 and 2 are migrated when read.
 */
export interface SessionDocV1 {
  schema: "session/1";
  items: Exercise[];
  notes?: string;
  teams?: SessionTeam[];
}

export type GroupKind = "main" | "recovery" | "goalkeepers" | "individual" | "other";

/** A group of the session (F7): the main one (`id: "main"`) and up to 4 more with their own players and exercises. */
export interface SessionGroup {
  id: string;
  name: string;
  kind: GroupKind;
  /** Member of the staff responsible for the group (user id). */
  ownerUserId?: string;
  /** Players of the group; "rest" (main only) = everyone present not in another group. */
  playerIds: string[] | "rest";
  /** Exercises, each with an `id` unique in the session (for timers in the field). */
  items: Exercise[];
}

/** Content of a session, version 2 (docs/TRAIN_STAGIONE_E_GIOCATORI.md §3): groups, notes, teams of the main group. */
export interface SessionDocV2 {
  schema: "session/2";
  groups: SessionGroup[];
  notes?: string;
  teams?: SessionTeam[];
}

/**
 * How the teams of the day play an exercise (TrainMind's «Squadre / Sottogruppi A/B / Nessuna»): whole teams
 * against each other, sub-groups A and B on two fields, or no teams.
 */
export type TeamsMode = "teams" | "sub" | "none";
export const TEAMS_MODES: readonly TeamsMode[] = ["teams", "sub", "none"];

/**
 * Content of a session, version 3 (23/11): as version 2, and each exercise may carry `teams` (`TeamsMode`).
 * The current version: what the app writes and reads.
 */
export interface SessionDocV3 {
  schema: "session/3";
  groups: SessionGroup[];
  notes?: string;
  teams?: SessionTeam[];
}

/** The session document the app works with (the latest version). */
export type SessionDoc = SessionDocV3;

export const MAX_EXTRA_GROUPS = 4;

/** Gives every exercise of the document an id unique in the session (kept when it already has one). */
function withItemIds(groups: SessionGroup[]): SessionGroup[] {
  const used = new Set(groups.flatMap((g) => g.items.map((e) => e.id).filter((x): x is string => !!x)));
  let n = 0;
  const next = () => {
    let id: string;
    do id = `e${++n}`;
    while (used.has(id));
    used.add(id);
    return id;
  };
  return groups.map((g) => ({ ...g, items: g.items.map((e) => (e.id ? { ...e } : { ...e, id: next() })) }));
}

const mainGroup = (items: readonly Exercise[]): SessionGroup => ({
  id: "main",
  name: "Principale",
  kind: "main",
  playerIds: "rest",
  items: items.map((e) => ({ ...e })),
});

/** A session document with only the main group (what the template week and the import write). */
export const sessionDoc = (items: readonly Exercise[], notes?: string, teams?: readonly SessionTeam[]): SessionDoc => ({
  schema: "session/3",
  groups: withItemIds([mainGroup(items)]),
  ...(notes ? { notes } : {}),
  ...(teams?.length ? { teams: teams.map((t) => ({ ...t })) } : {}),
});

/** A document with these groups (ids given to new exercises; the main group always first). */
export function sessionDocOf(
  groups: readonly SessionGroup[],
  notes?: string,
  teams?: readonly SessionTeam[],
): SessionDoc {
  const main = groups.find((g) => g.id === "main") ?? mainGroup([]);
  return {
    schema: "session/3",
    groups: withItemIds([main, ...groups.filter((g) => g.id !== "main").slice(0, MAX_EXTRA_GROUPS)]),
    ...(notes ? { notes } : {}),
    ...(teams?.length ? { teams: teams.map((t) => ({ ...t })) } : {}),
  };
}

/** `session/1` → current: one main group with the exercises (ids given), notes and teams kept. */
export function migrateSessionDoc(v1: SessionDocV1): SessionDoc {
  return sessionDoc(v1.items, v1.notes, v1.teams);
}

/** `session/2` → `session/3`: same groups, items and ids; no exercise has a teams mode yet (as the team's default). */
export function migrateSessionDocV2(v2: SessionDocV2): SessionDoc {
  return sessionDocOf(v2.groups, v2.notes, v2.teams);
}

/** The teams mode of an exercise: an unknown value reads as not set. */
export const teamsModeOf = (e: { teams?: unknown }): TeamsMode | null =>
  TEAMS_MODES.includes(e.teams as TeamsMode) ? (e.teams as TeamsMode) : null;

/**
 * A session document read from the database, as the current version (`session/3`; versions 1 and 2 migrated), or
 * null if it is not a version this code knows.
 */
export function readSessionDoc(doc: unknown): SessionDoc | null {
  const d = doc as Record<string, unknown> | null;
  if (!d || typeof d !== "object") return null;
  const notes = typeof d.notes === "string" ? d.notes : undefined;
  const teams = Array.isArray(d.teams) ? (d.teams as SessionTeam[]) : undefined;
  if (d.schema === "session/1" && Array.isArray(d.items))
    return migrateSessionDoc({
      schema: "session/1",
      items: d.items as Exercise[],
      ...(notes ? { notes } : {}),
      ...(teams ? { teams } : {}),
    });
  if ((d.schema === "session/2" || d.schema === "session/3") && Array.isArray(d.groups)) {
    const groups = (d.groups as SessionGroup[]).filter((g) => g && typeof g.id === "string" && Array.isArray(g.items));
    if (d.schema === "session/2")
      return migrateSessionDocV2({
        schema: "session/2",
        groups,
        ...(notes ? { notes } : {}),
        ...(teams ? { teams } : {}),
      });
    // Version 3: an exercise's teams mode is kept only when it is one this code knows.
    return sessionDocOf(
      groups.map((g) => ({
        ...g,
        items: g.items.map((e) => {
          const { teams: mode, ...rest } = e as Exercise & { teams?: unknown };
          const ok = teamsModeOf({ teams: mode });
          return ok ? { ...rest, teams: ok } : rest;
        }),
      })),
      notes,
      teams,
    );
  }
  return null;
}

/** The main group of a document. */
export const mainOf = (doc: SessionDoc): SessionGroup => doc.groups.find((g) => g.id === "main") ?? doc.groups[0]!;

/** The group of a player among those present: the first extra group listing them, otherwise the main one. */
export function groupOfPlayer(doc: SessionDoc, playerId: string): SessionGroup {
  return (
    doc.groups.find((g) => g.id !== "main" && Array.isArray(g.playerIds) && g.playerIds.includes(playerId)) ??
    mainOf(doc)
  );
}

/** Planned minutes of a player in the session: the exercises of their group (F7: load on their own group). */
export const playerMinutes = (doc: SessionDoc, playerId: string, actual?: ReadonlyMap<string, number>) =>
  groupMinutes(doc, groupOfPlayer(doc, playerId).id, actual);

/**
 * Minutes of a group: each exercise counts its real length when the field mode timed it (`actual`: seconds
 * by "group:item"), otherwise the planned one (docs/TRAIN_STAGIONE_E_GIOCATORI.md §5.1).
 */
export function groupMinutes(doc: SessionDoc, groupId: string, actual?: ReadonlyMap<string, number>): number {
  const g = doc.groups.find((x) => x.id === groupId) ?? mainOf(doc);
  return Math.round(
    g.items.reduce((a, e) => {
      const sec = e.id ? actual?.get(`${g.id}:${e.id}`) : undefined;
      return a + (sec !== undefined ? sec / 60 : Number(e.minutes) || 0);
    }, 0),
  );
}

/** Players of each group among those present: extra groups first, the main one takes the rest. */
export function groupMembers(doc: SessionDoc, present: readonly string[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const taken = new Set<string>();
  for (const g of doc.groups)
    if (g.id !== "main") {
      const ids = (Array.isArray(g.playerIds) ? g.playerIds : []).filter(
        (id) => present.includes(id) && !taken.has(id),
      );
      ids.forEach((id) => taken.add(id));
      out.set(g.id, ids);
    }
  out.set(
    mainOf(doc).id,
    present.filter((id) => !taken.has(id)),
  );
  return out;
}

/** An event of the week as the loads need it. */
export interface WeekEvent {
  /** 0 = Monday … 6 = Sunday. */
  day: number;
  kind: "training" | "match" | "other";
  minutes: number | null;
  /** Minutes really trained, when the field mode timed the exercises (the real load uses them). */
  realMinutes?: number | null;
  /** Planned RPE of a training session. */
  plannedRpe: number | null;
  /** RPE given by the players who were there. */
  rpes: readonly number[];
}

/**
 * MD day of each day of the week: from the week's first match, otherwise from the team's usual match day
 * (0 = Monday … 6 = Sunday); null without either.
 */
export function weekMdLabels(
  events: readonly Pick<WeekEvent, "day" | "kind">[],
  teamMatchDay: number | null,
): (MdLabel | null)[] {
  const match = events.filter((e) => e.kind === "match").sort((a, b) => a.day - b.day)[0];
  const md = match ? match.day : teamMatchDay;
  return [0, 1, 2, 3, 4, 5, 6].map((d) => mdLabel(d, md));
}

const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * Loads of each day and of the week, planned and real, with monotony and strain. `teamMatchDay`: the team's
 * usual match day, counted in the planned load when the match is not in the calendar (as TrainMind did).
 */
export function weekLoads(events: readonly WeekEvent[], teamMatchDay: number | null = null) {
  const trainings = events.filter((e) => e.kind === "training");
  const match = events.filter((e) => e.kind === "match").sort((a, b) => a.day - b.day)[0];
  const week = {
    sessions: trainings.map((e) => {
      const real = mean(e.rpes);
      return { day: e.day, rpe: e.plannedRpe ?? 0, minutes: e.minutes ?? 0, done: real !== null, actualRpe: real };
    }),
    matchDay: match ? match.day : teamMatchDay,
    matchRpe: match ? mean(match.rpes) : null,
  };
  const planned = dailyLoads(week, null, "planned");
  // The real load counts the minutes really trained when the exercises were timed.
  const realWeek = {
    ...week,
    sessions: trainings.map((e, k) => ({ ...week.sessions[k]!, minutes: e.realMinutes ?? e.minutes ?? 0 })),
  };
  const real = dailyLoads(realWeek, null, "real");
  return { planned, real, plannedWeek: weekSummary(planned), realWeek: weekSummary(real) };
}

/** Change of a weekly load against the previous week, in percent (null without a previous load). */
export const weekChange = (load: number, previous: number) =>
  previous > 0 ? Math.round(((load - previous) / previous) * 100) : null;
