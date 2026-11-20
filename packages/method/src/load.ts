/**
 * Training load (TrainMind classic `core.js`: dailyLoads, monotony): session RPE × minutes in
 * arbitrary units (UA, Foster), Foster's monotony over the week.
 */

/** Minutes and RPE counted for a match when planning (TrainMind: 9 × 95). */
export const MATCH_MINUTES = 95;
export const PLANNED_MATCH_RPE = 9;

export interface LoadSession {
  /** 0 = Monday … 6 = Sunday. */
  day: number;
  /** Planned RPE. */
  rpe: number;
  minutes: number;
  done?: boolean;
  /** RPE given after the session (counted only if `done`). */
  actualRpe?: number | null;
}

export interface LoadWeek {
  sessions: readonly LoadSession[];
  /** Match day of this week; undefined = the team's usual one, null = no match. */
  matchDay?: number | null;
  /** RPE of the match, when played. */
  matchRpe?: number | null;
}

/**
 * Load of each day of the week (Monday first). `planned`: planned RPE of every session plus a
 * match at 9 × 95; `real`: only sessions done with their RPE, the match with its RPE if given.
 */
export function dailyLoads(week: LoadWeek, teamMatchDay: number | null, mode: "planned" | "real"): number[] {
  const out = [0, 0, 0, 0, 0, 0, 0];
  const real = mode === "real";
  for (const s of week.sessions) {
    const rpe = real
      ? s.done && s.actualRpe !== null && s.actualRpe !== undefined
        ? Number(s.actualRpe)
        : 0
      : Number(s.rpe || 0);
    out[s.day] = out[s.day]! + rpe * Number(s.minutes || 0);
  }
  const md = week.matchDay === undefined ? teamMatchDay : week.matchDay;
  if (md !== null && md !== undefined) {
    if (!real) out[md] = out[md]! + PLANNED_MATCH_RPE * MATCH_MINUTES;
    else if (week.matchRpe !== null && week.matchRpe !== undefined)
      out[md] = out[md]! + Number(week.matchRpe) * MATCH_MINUTES;
  }
  return out;
}

/** Foster's monotony: mean / standard deviation of the 7 daily loads; null when every day is equal. */
export function monotony(loads: readonly number[]): number | null {
  const mean = loads.reduce((a, b) => a + b, 0) / 7;
  const sd = Math.sqrt(loads.reduce((a, b) => a + (b - mean) ** 2, 0) / 7);
  return sd > 0 ? mean / sd : null;
}

/** Weekly load and Foster's strain (load × monotony). */
export function weekSummary(loads: readonly number[]): {
  load: number;
  monotony: number | null;
  strain: number | null;
} {
  const load = loads.reduce((a, b) => a + b, 0);
  const m = monotony(loads);
  return { load, monotony: m, strain: m === null ? null : load * m };
}
