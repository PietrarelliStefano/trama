/**
 * The anonymous picture of a team's week sent to the AI (api/_ai/contract.ts): numbers, MD days, loads,
 * readiness as counts, the cycle and its principles, coverage, the library. Never names of players, never
 * wellness values or notes (docs/TRAIN_STAGIONE_E_GIOCATORI.md §8).
 */
import type { Player, Team } from "@trama/core-data";
import { outOn, recentlyBack, unavailableOn } from "@trama/core-data";
import { roleOf } from "@trama/lineup";
import {
  addDays,
  mainOf,
  readSessionDoc,
  seenInMatches,
  weekLoads,
  type Exercise,
  type MatchReview,
} from "@trama/method";
import type { AiContext, AiReview } from "../../../../api/_ai/contract";
import { core } from "../../../store";
import { localIso, today } from "../../../team/dates";
import { libraryEntries } from "../exercises";
import { loadReadiness } from "../readiness";
import { coverageBetween, loadSeasonData, seasonAt } from "../season";
import { loadWeek, toWeekEvents, type WeekData } from "../week";

const mean = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
const ex = (e: Exercise) => ({
  name: e.name,
  phase: String(e.phase),
  minutes: e.minutes,
  ...(e.principle ? { principle: e.principle } : {}),
});

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const isWordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

/**
 * Removes the squad's names from the coach's free texts (method, plan, review) before they leave the
 * device: whole words, accents and case ignored, longest names first. The function refuses any name anyway.
 */
export function scrubNames<T>(value: T, players: readonly Pick<Player, "firstName" | "lastName">[]): T {
  const names = [
    ...new Set(players.flatMap((p) => [`${p.firstName ?? ""} ${p.lastName}`.trim(), p.lastName, p.firstName ?? ""])),
  ]
    .map((n) => fold(n.trim()))
    .filter((n) => n.length >= 3)
    .sort((a, b) => b.length - a.length);
  const scrub = (text: string): string => {
    // One folded character per original character, so positions match.
    const chars = [...text];
    const folded = chars.map((c) => (fold(c).length === 1 ? fold(c) : c.toLowerCase().slice(0, 1) || " "));
    const out: string[] = [];
    for (let i = 0; i < chars.length;) {
      const hit = isWordChar(folded[i - 1])
        ? undefined
        : names.find((n) => folded.slice(i, i + n.length).join("") === n && !isWordChar(folded[i + n.length]));
      if (hit) {
        out.push("un giocatore");
        i += hit.length;
      } else out.push(chars[i++]!);
    }
    return out.join("");
  };
  const walk = (v: unknown): unknown =>
    typeof v === "string"
      ? scrub(v)
      : Array.isArray(v)
        ? v.map(walk)
        : v && typeof v === "object"
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
          : v;
  return names.length ? (walk(value) as T) : value;
}

/** Players available today, field players and goalkeepers (the default of the week design's expected numbers). */
export async function availableToday(team: Team): Promise<{ field: number; goalkeepers: number }> {
  const players = await core.listPlayers(team.id);
  const [availability, around] = await Promise.all([
    core.listAvailability(players.map((p) => p.id)),
    core.listEvents(team.id, localIso(addDays(today(), -42), "00:00"), localIso(addDays(today(), 1), "00:00")),
  ]);
  const out = outOn(availability, today(), around);
  const fit = players.filter((p) => !out.has(p.id));
  const goalkeepers = fit.filter((p) => roleOf(p.positions) === "GK").length;
  return { field: fit.length - goalkeepers, goalkeepers };
}

const reviewOf = (r: MatchReview, minutes: NonNullable<AiReview["minutes"]> | null): AiReview => {
  const { date: _d, ...rest } = r;
  return { ...rest, minutes };
};

/** The events of a week as the AI reads them (exercises of the main group, in order: the assistant's indexes). */
function eventsOf(items: WeekData["items"], md: WeekData["md"]): AiContext["week"]["events"] {
  return items.map((i) => ({
    day: i.day,
    kind: i.event.kind,
    md: i.session?.md ?? md[i.day] ?? null,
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
  }));
}

/**
 * `next`: also the week after (the assistant plans it with the staff after the match, 22/11); its sessions can be
 * the target of the assistant's changes.
 */
export async function aiContext(team: Team, monday: string, opts: { next?: boolean } = {}): Promise<AiContext> {
  const [week, previous, players, season, drills, profile, trainWeeks, following] = await Promise.all([
    loadWeek(team, monday),
    loadWeek(team, addDays(monday, -7)),
    core.listPlayers(team.id),
    loadSeasonData(team),
    core.listDrills(team.orgId).catch(() => []),
    core.getTrainProfile(team.id).catch(() => null),
    core.listTrainWeeks(team.id, addDays(monday, -7), addDays(monday, 7)).catch(() => []),
    opts.next ? loadWeek(team, addDays(monday, 7)) : Promise.resolve(null),
  ]);
  const thisWeek = trainWeeks.find((w) => w.weekStart === monday);
  const lastWeek = trainWeeks.find((w) => w.weekStart === addDays(monday, -7));
  const nextPlan = trainWeeks.find((w) => w.weekStart === addDays(monday, 7))?.plan ?? null;
  // Minutes in the week's match as counts (Trama Squad writes them on the attendance).
  const minutesOf = (items: typeof week.items): NonNullable<AiReview["minutes"]> | null => {
    const match = items.find((i) => i.event.kind === "match");
    if (!match) return null;
    const mins = match.played;
    if (!mins.some((m) => m > 0)) return null;
    return {
      heavy: mins.filter((m) => m >= 75).length,
      little: mins.filter((m) => m > 0 && m < 45).length,
      none: mins.filter((m) => m === 0).length,
    };
  };
  const [availability, readiness, around, table] = await Promise.all([
    core.listAvailability(players.map((p) => p.id)),
    loadReadiness(team, today()).catch(() => []),
    core.listEvents(team.id, localIso(addDays(today(), -42), "00:00"), localIso(addDays(today(), 1), "00:00")),
    core.getStandings(team.id).catch(() => null),
  ]);
  const analyses = await core.listMatchAnalyses(team.id, 6).catch(() => []);
  // As in TrainMind: an absence without end date holds for its training only; «acciaccato» trains, limited.
  const out = outOn(availability, today(), around);
  const all = unavailableOn(availability, today(), around);
  const back = recentlyBack(availability, today());
  const limitedCount = players.filter((p) => !out.has(p.id) && (all.get(p.id) === "doubtful" || back.has(p.id))).length;
  const fit = players.filter((p) => !out.has(p.id));
  const goalkeepers = fit.filter((p) => roleOf(p.positions) === "GK").length;
  const unavailable: Record<string, number> = {};
  for (const s of out.values()) unavailable[s] = (unavailable[s] ?? 0) + 1;
  const loads = weekLoads(toWeekEvents(week.items), week.matchDay);
  const prev = weekLoads(toWeekEvents(previous.items), previous.matchDay);
  const { cycle } = seasonAt(season, monday);
  const name = (id: string) => season.principles.find((p) => p.id === id)?.name ?? "";
  const cov = cycle
    ? await coverageBetween(team, cycle.startsOn, cycle.endsOn, season.principles, cycle.principles)
    : null;
  const count = (c: string) => readiness.filter((r) => r.readiness.color === c).length;
  const tagged = new Map(drills.map((d) => [`org:${d.id}`, d]));
  return scrubNames<AiContext>(
    {
      available: { field: fit.length - goalkeepers, goalkeepers, limited: limitedCount },
      matchSeen: seenInMatches(analyses, 3)
        .filter((s) => s.negative + s.positive > 0)
        .slice(0, 5)
        .map((s) => ({ principle: name(s.principleId), neg90: s.neg90, pos90: s.pos90, toTrain: s.toTrain }))
        .filter((s) => s.principle),
      standings: table?.rows.length
        ? {
            updated: table.updated,
            position: table.rows.findIndex((r) => r.ours) + 1 || null,
            points: table.rows.find((r) => r.ours)?.points ?? null,
            table: table.rows.map((r, i) => `${i + 1}. ${r.team} ${r.points}pt`).join("; "),
          }
        : null,
      method: profile,
      plan: thisWeek?.plan ?? null,
      review: thisWeek?.review ? reviewOf(thisWeek.review, minutesOf(week.items)) : null,
      previousWeek: lastWeek
        ? {
            goal: lastWeek.plan.goal,
            idea: lastWeek.plan.idea,
            review: lastWeek.review ? reviewOf(lastWeek.review, minutesOf(previous.items)) : null,
          }
        : null,
      team: {
        category: team.category,
        season: team.season,
        squadSize: players.length,
        available: players.length - out.size,
        unavailable,
      },
      ...(following
        ? {
            nextWeek: {
              monday: following.monday,
              compressed: following.compressed,
              md: following.md,
              events: eventsOf(following.items, following.md),
              plan: nextPlan,
            },
          }
        : {}),
      week: {
        monday,
        compressed: week.compressed,
        md: week.md,
        events: eventsOf(week.items, week.md),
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
    },
    players,
  );
}
