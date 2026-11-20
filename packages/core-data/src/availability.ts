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
 * (`matchDays`: days of the team's matches, any order).
 */
export function statusOn(
  records: readonly Availability[],
  day: string,
  matchDays: readonly string[] = [],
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
  const byPlayer = new Map<string, Availability[]>();
  for (const r of records) byPlayer.set(r.playerId, [...(byPlayer.get(r.playerId) ?? []), r]);
  const out = new Map<string, AvailabilityStatus>();
  for (const [player, list] of byPlayer) {
    const s = statusOn(list, day, matchDays);
    if (s) out.set(player, s);
  }
  return out;
}
