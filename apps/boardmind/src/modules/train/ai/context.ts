/**
 * The anonymous picture of a team's week sent to the AI (api/_ai/contract.ts): numbers, MD days, loads,
 * readiness as counts, the cycle and its principles, coverage, the library. Never names of players, never
 * wellness values or notes (docs/TRAIN_STAGIONE_E_GIOCATORI.md §8).
 */
import type { Team } from "@mind/core-data";
import { unavailableOn } from "@mind/core-data";
import { addDays, mainOf, readSessionDoc, weekLoads, type Exercise } from "@mind/method";
import type { AiContext } from "../../../../api/_ai/contract";
import { core } from "../../../store";
import { today } from "../../../team/dates";
import { libraryEntries } from "../exercises";
import { loadReadiness } from "../readiness";
import { coverageBetween, loadSeasonData, seasonAt } from "../season";
import { loadWeek, toWeekEvents } from "../week";

const mean = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
const ex = (e: Exercise) => ({
  name: e.name,
  phase: String(e.phase),
  minutes: e.minutes,
  ...(e.principle ? { principle: e.principle } : {}),
});

export async function aiContext(team: Team, monday: string): Promise<AiContext> {
  const [week, previous, players, season, drills] = await Promise.all([
    loadWeek(team, monday),
    loadWeek(team, addDays(monday, -7)),
    core.listPlayers(team.id),
    loadSeasonData(team),
    core.listDrills(team.orgId).catch(() => []),
  ]);
  const [availability, readiness] = await Promise.all([
    core.listAvailability(players.map((p) => p.id)),
    loadReadiness(team, today()).catch(() => []),
  ]);
  const out = unavailableOn(availability, today());
  const unavailable: Record<string, number> = {};
  for (const s of out.values()) unavailable[s] = (unavailable[s] ?? 0) + 1;
  const loads = weekLoads(toWeekEvents(week.items));
  const prev = weekLoads(toWeekEvents(previous.items));
  const { cycle } = seasonAt(season, monday);
  const name = (id: string) => season.principles.find((p) => p.id === id)?.name ?? "";
  const cov = cycle
    ? await coverageBetween(team, cycle.startsOn, cycle.endsOn, season.principles, cycle.principles)
    : null;
  const count = (c: string) => readiness.filter((r) => r.readiness.color === c).length;
  const tagged = new Map(drills.map((d) => [`org:${d.id}`, d]));
  return {
    team: {
      category: team.category,
      season: team.season,
      squadSize: players.length,
      available: players.length - out.size,
      unavailable,
    },
    week: {
      monday,
      compressed: week.compressed,
      md: week.md,
      events: week.items.map((i) => ({
        day: i.day,
        kind: i.event.kind,
        md: i.session?.md ?? week.md[i.day] ?? null,
        title: i.event.title,
        minutes: i.event.durationMin,
        plannedRpe: i.session?.plannedRpe ?? null,
        focus: i.session?.focus ?? null,
        present: i.present,
        meanRpe: mean(i.rpes),
        exercises: (() => {
          const doc = readSessionDoc(i.session?.doc);
          return doc ? mainOf(doc).items.map(ex) : [];
        })(),
        ...(i.event.kind === "match" ? { opponent: i.event.match?.opponent ?? null } : {}),
      })),
    },
    loads: {
      plannedWeek: Math.round(loads.plannedWeek.load),
      realWeek: Math.round(loads.realWeek.load),
      previousRealWeek: previous.items.length ? Math.round(prev.realWeek.load) : null,
      monotony: loads.realWeek.monotony ? Math.round(loads.realWeek.monotony * 100) / 100 : null,
    },
    readiness: { red: count("red"), yellow: count("yellow"), green: count("green"), grey: count("grey") },
    cycle: cycle
      ? {
          name: cycle.name,
          goals: cycle.goals,
          principles: cycle.principles.map((p) => ({ name: name(p.principleId), weight: p.weight })),
        }
      : null,
    model: season.principles.map((p) => ({ phase: p.phase, name: p.name })),
    coverage: cov
      ? cov.rows
          .filter((r) => r.total > 0 || r.weight > 0)
          .map((r) => ({ principle: name(r.principleId), minutes: r.total, weight: r.weight }))
      : [],
    // The organisation's exercises first, then the base library; ids as the app knows them.
    library: libraryEntries(drills)
      .slice(0, 120)
      .map((e) => ({
        id: e.key,
        name: e.exercise.name,
        phase: String(e.exercise.phase),
        minutes: e.exercise.minutes,
        principles:
          tagged.get(e.key)?.tags?.principleIds.map(name).filter(Boolean) ??
          (e.exercise.principle ? [e.exercise.principle] : []),
        md: (tagged.get(e.key)?.tags?.mdDays ?? []).map((d) => (d === 0 ? "MD" : d > 0 ? `MD+${d}` : `MD${d}`)),
      })),
  };
}
