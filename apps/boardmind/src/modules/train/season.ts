/**
 * Data of Train F1 for a team: the organisation's game model, the team's seasons with cycles, and the
 * exercises of a period (from the sessions of the calendar) for the coverage of the principles, by the
 * library tags of the exercise when it has them.
 */
import type { Principle, Season, Team } from "@trama/core-data";
import { addDays, coverage, cycleOf, mainOf, readSessionDoc, type Exercise } from "@trama/method";
import { core } from "../../store";
import { localIso } from "../../team/dates";

export interface SeasonData {
  principles: Principle[];
  seasons: Season[];
}

export async function loadSeasonData(team: Team): Promise<SeasonData> {
  const [principles, seasons] = await Promise.all([core.listPrinciples(team.orgId), core.listSeasons(team.id)]);
  return { principles, seasons };
}

/** The season and cycle holding a day (the cycle of the week of the day). */
export function seasonAt(data: SeasonData, day: string) {
  const season = data.seasons.find((s) => s.startsOn <= day && day <= s.endsOn) ?? null;
  return { season, cycle: season ? cycleOf(season.cycles, day) : null };
}

/**
 * Exercises of the training sessions between two days (inclusive): the main group only (F7: coverage counts
 * the main group), or every group with `all`.
 */
export async function exercisesBetween(team: Team, from: string, to: string, all = false): Promise<Exercise[]> {
  const events = await core.listEvents(team.id, localIso(from, "00:00"), localIso(addDays(to, 1), "00:00"));
  const sessions = await core.listSessions(events.filter((e) => e.kind === "training").map((e) => e.id));
  return sessions.flatMap((s) => {
    const doc = readSessionDoc(s.doc);
    if (!doc) return [];
    return all ? doc.groups.flatMap((g) => g.items) : mainOf(doc).items;
  });
}

export async function coverageBetween(
  team: Team,
  from: string,
  to: string,
  principles: readonly Principle[],
  highlighted: readonly { principleId: string; weight: number }[],
) {
  const [exercises, drills] = await Promise.all([exercisesBetween(team, from, to), core.listDrills(team.orgId)]);
  // An exercise from the library counts on the principles it is tagged with (F2), otherwise on its text.
  const tagged = new Map(drills.filter((d) => d.tags?.principleIds.length).map((d) => [d.id, d.tags!.principleIds]));
  return coverage(
    exercises.map((e) => (e.drillId && tagged.has(e.drillId) ? { ...e, principleIds: tagged.get(e.drillId)! } : e)),
    principles,
    highlighted,
  );
}
