/**
 * Season summary of a player (docs/TRAIN_STAGIONE_E_GIOCATORI.md §2 F8): training attendance (only sessions
 * whose attendance was taken), absences by reason, matches (call-ups, starts, minutes, goals, cards),
 * weekly load (RPE × minutes), days unavailable, quick ratings (F9) with their trend; and the differences
 * between two evaluations (F4). Wellness and staff notes never enter it (the PDF goes to families).
 */
import { addDays, mondayOf } from "./md";

export interface SummaryInput {
  playerId: string;
  from: string;
  to: string;
  trainings: readonly { id: string; date: string; minutes: number | null }[];
  matches: readonly { id: string; date: string; minutes: number | null }[];
  attendance: readonly {
    eventId: string;
    playerId: string;
    status: string;
    rpe: number | null;
    minutes: number | null;
  }[];
  callups?: readonly { eventId: string; playerId: string; response: string }[];
  lineups?: readonly { eventId: string; slots: readonly string[] }[];
  figures?: readonly {
    eventId: string;
    playerId: string;
    goals: number;
    assists: number;
    yellow: number;
    red: boolean;
  }[];
  availability?: readonly { playerId: string; status: string; fromDate: string; toDate: string | null }[];
  ratings?: readonly { eventId: string; playerId: string; value: number }[];
}

export interface PlayerSummary {
  trainings: { taken: number; present: number; late: number; absences: Record<string, number>; pct: number | null };
  matches: {
    called: number;
    played: number;
    starts: number;
    minutes: number;
    goals: number;
    assists: number;
    yellow: number;
    red: number;
  };
  weeklyLoad: { monday: string; load: number }[];
  unavailableDays: number;
  ratings: {
    count: number;
    mean: number | null;
    byValue: [number, number, number];
    trend: { monday: string; mean: number }[];
  };
}

const round1 = (x: number) => Math.round(x * 10) / 10;
const days = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000) + 1;

export function playerSummary(i: SummaryInput): PlayerSummary {
  const inRange = (d: string) => d >= i.from && d <= i.to;
  const trainings = i.trainings.filter((t) => inRange(t.date));
  const matches = i.matches.filter((m) => inRange(m.date));
  const att = i.attendance.filter((a) => a.playerId === i.playerId);
  const takenIds = new Set(i.attendance.map((a) => a.eventId));

  // Trainings: only those with attendance taken count.
  const absences: Record<string, number> = {};
  let present = 0;
  let late = 0;
  let taken = 0;
  for (const t of trainings) {
    if (!takenIds.has(t.id)) continue;
    taken++;
    const a = att.find((x) => x.eventId === t.id);
    if (a?.status === "present") present++;
    else if (a?.status === "late") late++;
    else {
      const why = a?.status ?? "absent";
      absences[why] = (absences[why] ?? 0) + 1;
    }
  }

  // Matches.
  const mIds = new Set(matches.map((m) => m.id));
  const figures = (i.figures ?? []).filter((f) => f.playerId === i.playerId && mIds.has(f.eventId));
  const sum = (k: "goals" | "assists" | "yellow") => figures.reduce((a, f) => a + f[k], 0);
  const minutesIn = att.filter((a) => mIds.has(a.eventId) && (a.minutes ?? 0) > 0);

  // Weekly load: RPE × minutes of what the player did.
  const load = new Map<string, number>();
  for (const e of [...trainings, ...matches]) {
    const a = att.find((x) => x.eventId === e.id);
    if (!a || a.rpe === null || (a.status !== "present" && a.status !== "late" && !(a.minutes ?? 0))) continue;
    const m = mondayOf(e.date);
    load.set(m, (load.get(m) ?? 0) + a.rpe * (a.minutes ?? e.minutes ?? 0));
  }
  const weeklyLoad: { monday: string; load: number }[] = [];
  for (let m = mondayOf(i.from); m <= i.to; m = addDays(m, 7)) weeklyLoad.push({ monday: m, load: load.get(m) ?? 0 });

  // Days unavailable inside the period.
  let unavailableDays = 0;
  const covered = new Set<string>();
  for (const a of (i.availability ?? []).filter((x) => x.playerId === i.playerId)) {
    const start = a.fromDate > i.from ? a.fromDate : i.from;
    const end = (a.toDate ?? i.to) < i.to ? (a.toDate ?? i.to) : i.to;
    for (let d = start; d <= end; d = addDays(d, 1)) covered.add(d);
  }
  unavailableDays = covered.size;

  // Quick ratings.
  const dateOf = new Map([...i.trainings, ...i.matches].map((e) => [e.id, e.date]));
  const ratings = (i.ratings ?? []).filter((r) => r.playerId === i.playerId && inRange(dateOf.get(r.eventId) ?? ""));
  const byValue: [number, number, number] = [0, 0, 0];
  for (const r of ratings) byValue[r.value - 1]!++;
  const weeks = new Map<string, number[]>();
  for (const r of ratings) {
    const m = mondayOf(dateOf.get(r.eventId)!);
    weeks.set(m, [...(weeks.get(m) ?? []), r.value]);
  }

  return {
    trainings: { taken, present, late, absences, pct: taken ? Math.round(((present + late) / taken) * 100) : null },
    matches: {
      called: (i.callups ?? []).filter((c) => c.playerId === i.playerId && mIds.has(c.eventId)).length,
      played: minutesIn.length,
      starts: (i.lineups ?? []).filter((l) => mIds.has(l.eventId) && l.slots.includes(i.playerId)).length,
      minutes: minutesIn.reduce((a, x) => a + (x.minutes ?? 0), 0),
      goals: sum("goals"),
      assists: sum("assists"),
      yellow: sum("yellow"),
      red: figures.filter((f) => f.red).length,
    },
    weeklyLoad,
    unavailableDays,
    ratings: {
      count: ratings.length,
      mean: ratings.length ? round1(ratings.reduce((a, r) => a + r.value, 0) / ratings.length) : null,
      byValue,
      trend: [...weeks]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([monday, v]) => ({ monday, mean: round1(v.reduce((a, b) => a + b, 0) / v.length) })),
    },
  };
}

/** Days between two dates, inclusive (for periods). */
export const periodDays = days;

export interface Criterion {
  id: string;
  label: string;
  group: "technical" | "tactical" | "physical" | "attitude";
}

/** Differences between two evaluations, criterion by criterion (after − before), on the later form. */
export function compareEvaluations(
  before: { scores: Record<string, number> },
  after: { scores: Record<string, number>; criteria: readonly Criterion[] },
): { id: string; label: string; before: number | null; after: number | null; diff: number | null }[] {
  return after.criteria.map((c) => {
    const a = before.scores[c.id] ?? null;
    const b = after.scores[c.id] ?? null;
    return { id: c.id, label: c.label, before: a, after: b, diff: a !== null && b !== null ? b - a : null };
  });
}
