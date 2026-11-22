/**
 * Data of a player's season summary (F8): events, attendance, call-ups, line-ups, figures, availability and
 * quick ratings of the period, read with the staff's rights; the numbers are `playerSummary` of @trama/method.
 * Never wellness or staff notes.
 */
import type { Team } from "@trama/core-data";
import { addDays, playerSummary, type PlayerSummary } from "@trama/method";
import { core } from "../../store";
import { localIso, localParts } from "../../team/dates";

export async function loadSummary(team: Team, playerId: string, from: string, to: string): Promise<PlayerSummary> {
  const events = await core.listEvents(team.id, localIso(from, "00:00"), localIso(addDays(to, 1), "00:00"));
  const ids = events.map((e) => e.id);
  const matches = events.filter((e) => e.kind === "match");
  const [attendance, callups, figures, availability, ratings, lineups] = await Promise.all([
    Promise.all(ids.map((id) => core.listAttendance(id))).then((x) => x.flat()),
    core.listCallups(matches.map((m) => m.id)).catch(() => []),
    core.listMatchPlayers(matches.map((m) => m.id)).catch(() => []),
    core.listAvailability([playerId]),
    core.listRatings(ids).catch(() => []),
    Promise.all(matches.map(async (m) => ({ eventId: m.id, doc: await core.getLineup(m.id).catch(() => null) }))),
  ]);
  const day = (iso: string) => localParts(iso).date;
  return playerSummary({
    playerId,
    from,
    to,
    trainings: events
      .filter((e) => e.kind === "training")
      .map((e) => ({ id: e.id, date: day(e.startsAt), minutes: e.durationMin })),
    matches: matches.map((e) => ({ id: e.id, date: day(e.startsAt), minutes: e.durationMin })),
    attendance,
    callups,
    lineups: lineups.filter((l) => l.doc).map((l) => ({ eventId: l.eventId, slots: l.doc!.slots })),
    figures,
    availability,
    ratings,
  });
}
