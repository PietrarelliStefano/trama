/**
 * The week of Trama Train from the calendar (block 5): MD day of each day, the session document and the
 * week's loads built from calendar events, planned (session RPE × minutes, match 9 × 95) and real (mean
 * RPE of who was there × minutes), with the same rules as TrainMind classic (`dailyLoads`).
 */
import { dailyLoads, weekSummary } from "./load";
import { mdLabel, type MdLabel } from "./md";
import type { Exercise } from "./session";

/** Content of a session, version 1: one main group with its exercises (as in TrainMind classic). */
export interface SessionDocV1 {
  schema: "session/1";
  items: Exercise[];
  notes?: string;
}

export const sessionDoc = (items: readonly Exercise[], notes?: string): SessionDocV1 => ({
  schema: "session/1",
  items: items.map((e) => ({ ...e })),
  ...(notes ? { notes } : {}),
});

/** A session document read from the database, or null if it is not a version this code knows. */
export function readSessionDoc(doc: unknown): SessionDocV1 | null {
  const d = doc as Partial<SessionDocV1> | null;
  if (!d || typeof d !== "object" || d.schema !== "session/1" || !Array.isArray(d.items)) return null;
  return {
    schema: "session/1",
    items: d.items as Exercise[],
    ...(typeof d.notes === "string" ? { notes: d.notes } : {}),
  };
}

/** An event of the week as the loads need it. */
export interface WeekEvent {
  /** 0 = Monday … 6 = Sunday. */
  day: number;
  kind: "training" | "match" | "other";
  minutes: number | null;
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

/** Loads of each day and of the week, planned and real, with monotony and strain. */
export function weekLoads(events: readonly WeekEvent[]) {
  const trainings = events.filter((e) => e.kind === "training");
  const match = events.filter((e) => e.kind === "match").sort((a, b) => a.day - b.day)[0];
  const week = {
    sessions: trainings.map((e) => {
      const real = mean(e.rpes);
      return { day: e.day, rpe: e.plannedRpe ?? 0, minutes: e.minutes ?? 0, done: real !== null, actualRpe: real };
    }),
    matchDay: match ? match.day : null,
    matchRpe: match ? mean(match.rpes) : null,
  };
  const planned = dailyLoads(week, null, "planned");
  const real = dailyLoads(week, null, "real");
  return { planned, real, plannedWeek: weekSummary(planned), realWeek: weekSummary(real) };
}

/** Change of a weekly load against the previous week, in percent (null without a previous load). */
export const weekChange = (load: number, previous: number) =>
  previous > 0 ? Math.round(((load - previous) / previous) * 100) : null;
