/**
 * Who is available on a day (pure): the availability records say injured, suspended… from a date
 * to a date (or for a number of matches). Used by Train (who trains) and Squad (who can be called up).
 */
import type { Availability, AvailabilityStatus, CalendarEvent } from "./types";

/** "YYYY-MM-DD" of an ISO date-time, in the event's own offset (not UTC). */
export const dayOf = (isoDateTime: string) => isoDateTime.slice(0, 10);

/**
 * Status of a player on `day` ("YYYY-MM-DD"), or null if available. A record with `matches` and no
 * end date lasts until that many matches of the team have been played from its start date
 * (`matchDays`: days of the team's matches, any order). An absence with no end date holds only for the
 * first training from its start (TrainMind: «un'assenza senza data di rientro vale solo per quello»;
 * `trainingDays`, any order), or only its own day when the trainings are not known.
 */
export function statusOn(
  records: readonly Availability[],
  day: string,
  matchDays: readonly string[] = [],
  trainingDays: readonly string[] = [],
): AvailabilityStatus | null {
  const sortedMatches = [...matchDays].sort();
  let found: Availability | null = null;
  for (const r of records) {
    if (r.fromDate > day) continue;
    let end = r.toDate;
    if (!end && r.matches) {
      // Last match served: the n-th match from the start date; available again the day after.
      const served = sortedMatches.filter((d) => d >= r.fromDate)[r.matches - 1];
      end = served ?? null;
    }
    if (!end && !r.matches && r.status === "absent")
      end = [...trainingDays].sort().find((d) => d >= r.fromDate) ?? r.fromDate;
    if (end !== null && end < day) continue;
    // The most recent record wins (a new injury during a suspension).
    if (!found || r.fromDate > found.fromDate) found = r;
  }
  return found?.status ?? null;
}

/** Players not available on `day`, with their status. */
export function unavailableOn(
  records: readonly Availability[],
  day: string,
  events: readonly Pick<CalendarEvent, "kind" | "startsAt">[] = [],
): Map<string, AvailabilityStatus> {
  const matchDays = events.filter((e) => e.kind === "match").map((e) => dayOf(e.startsAt));
  const trainingDays = events.filter((e) => e.kind === "training").map((e) => dayOf(e.startsAt));
  const byPlayer = new Map<string, Availability[]>();
  for (const r of records) byPlayer.set(r.playerId, [...(byPlayer.get(r.playerId) ?? []), r]);
  const out = new Map<string, AvailabilityStatus>();
  for (const [player, list] of byPlayer) {
    const s = statusOn(list, day, matchDays, trainingDays);
    if (s) out.set(player, s);
  }
  return out;
}

/**
 * Players who cannot be called up for a match on `day`: like `unavailableOn` without «doubtful» (plays,
 * limited) and «first_team» (trains elsewhere, still plays for this team).
 */
export function outForMatchOn(
  records: readonly Availability[],
  day: string,
  events: readonly Pick<CalendarEvent, "kind" | "startsAt">[] = [],
): Map<string, AvailabilityStatus> {
  const all = unavailableOn(records, day, events);
  for (const [id, s] of all) if (s === "doubtful" || s === "first_team") all.delete(id);
  return all;
}

/**
 * Players who cannot train or play on `day`: like `unavailableOn` without «doubtful», who trains with a
 * limit (TrainMind's «acciaccato»: available, shown as limited). «first_team» is out: no trainings here.
 */
export function outOn(
  records: readonly Availability[],
  day: string,
  events: readonly Pick<CalendarEvent, "kind" | "startsAt">[] = [],
): Map<string, AvailabilityStatus> {
  const all = unavailableOn(records, day, events);
  for (const [id, s] of all) if (s === "doubtful") all.delete(id);
  return all;
}

const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

/**
 * Players back from an injury or illness in the last `days` days (TrainMind: «rientrato il …», shown as
 * limited for 14 days): the day they came back ("YYYY-MM-DD"), by player.
 */
export function recentlyBack(records: readonly Availability[], day: string, days = 14): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of records) {
    if ((r.status !== "injured" && r.status !== "ill") || !r.toDate || r.toDate >= day) continue;
    const back = new Date(Date.parse(`${r.toDate}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);
    const gap = daysBetween(back, day);
    if (gap < 0 || gap > days) continue;
    if (!out.has(r.playerId) || out.get(r.playerId)! < back) out.set(r.playerId, back);
  }
  // Not back if a newer record keeps them out today.
  for (const id of [...out.keys()]) {
    const now = statusOn(
      records.filter((r) => r.playerId === id),
      day,
    );
    if (now && now !== "doubtful") out.delete(id);
  }
  return out;
}
