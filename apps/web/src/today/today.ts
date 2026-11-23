/**
 * «Oggi», the page shared by the products (redesign of 21/11): only what crosses the products or needs an
 * action today. `todos` is pure (what is open, in order); `loadToday` reads the core for a team.
 */
import type { BoardSummary } from "@trama/board-store";
import type { AvailabilityStatus, CalendarEvent, MatchAnalysis, Player, Team, TrainSession } from "@trama/core-data";
import { outOn, recentlyBack, unavailableOn } from "@trama/core-data";
import { addDays, MD_INFO, mondayOf, seenInMatches, weekLoads, type MdLabel, type PrincipleSeen } from "@trama/method";
import { core } from "../store";
import { localIso, localParts, today } from "../team/dates";
import type { ProfileDay } from "@trama/ui";
import { weekProfile } from "../modules/train/profile";
import { loadWeek, toWeekEvents } from "../modules/train/week";
import { it } from "../it";

export type TodoKind =
  "lineup" | "plan" | "callups" | "rpe" | "review" | "session" | "attendance" | "result" | "emptyWeek";

export interface Todo {
  kind: TodoKind;
  product: "train" | "squad";
  href: string;
  /** Count or name the text needs (pending answers, missing RPE, opponent). */
  count?: number;
  name?: string;
}

export interface TodoInput {
  train: boolean;
  squad: boolean;
  nextMatch: { opponent: string; called: number; pending: number; hasLineup: boolean; planReady: boolean } | null;
  /** The last training of the last two days: players present without RPE. */
  lastTraining: { title: string; missingRpe: number } | null;
  /**
   * Trainings of the last 7 days (before today), most recent first: attendance saved (rows) and players present
   * without RPE. `href` opens the session in Train.
   */
  pastTrainings?: { title: string; href: string; attendance: number; missingRpe: number }[];
  /** Matches of the last 14 days without a score. */
  matchesNoResult?: { opponent: string }[];
  /** Trainings of the next 6 days (after today) without exercises; `href` opens the first. */
  emptyAhead?: { count: number; href: string } | null;
  /** The last match of the last 8 days and whether its week has the coach's review. */
  lastMatch: { opponent: string; reviewed: boolean } | null;
  /** Today's training exists but has no exercises yet. */
  emptySessionToday: boolean;
}

/** What is open, the match first (it has a deadline), then training. */
export function todos(i: TodoInput): Todo[] {
  const out: Todo[] = [];
  const m = i.nextMatch;
  if (i.squad && m) {
    if (!m.called) out.push({ kind: "callups", product: "squad", href: "#/partite", count: 0, name: m.opponent });
    else if (m.pending)
      out.push({ kind: "callups", product: "squad", href: "#/partite", count: m.pending, name: m.opponent });
    if (!m.hasLineup) out.push({ kind: "lineup", product: "squad", href: "#/partite", name: m.opponent });
    else if (!m.planReady) out.push({ kind: "plan", product: "squad", href: "#/partite", name: m.opponent });
  }
  if (i.squad && i.matchesNoResult?.length)
    out.push({
      kind: "result",
      product: "squad",
      href: "#/partite",
      count: i.matchesNoResult.length,
      name: i.matchesNoResult[0]!.opponent,
    });
  if (i.train) {
    if (i.emptySessionToday) out.push({ kind: "session", product: "train", href: "#/settimana" });
    const past = i.pastTrainings ?? [];
    // Sessions held without attendance: the load of those days is missing (the oldest opened first).
    const noAttendance = past.filter((x) => x.attendance === 0);
    if (noAttendance.length)
      out.push({
        kind: "attendance",
        product: "train",
        href: noAttendance.at(-1)!.href,
        count: noAttendance.length,
        name: noAttendance.at(-1)!.title,
      });
    const missing = past.length ? past.reduce((n, x) => n + x.missingRpe, 0) : (i.lastTraining?.missingRpe ?? 0);
    if (missing) {
      const first = past.find((x) => x.missingRpe);
      out.push({
        kind: "rpe",
        product: "train",
        href: first?.href ?? "#/squadra/calendario",
        count: missing,
        name: first?.title ?? i.lastTraining?.title ?? "",
      });
    }
    if (i.emptyAhead?.count)
      out.push({ kind: "emptyWeek", product: "train", href: i.emptyAhead.href, count: i.emptyAhead.count });
    if (i.lastMatch && !i.lastMatch.reviewed)
      out.push({ kind: "review", product: "train", href: "#/settimana", name: i.lastMatch.opponent });
  }
  return out;
}

export interface TodayDay {
  date: string;
  md: string | null;
  /** Title and planned RPE of the training of the day, if any; `href` opens it in one click. */
  session: { title: string | null; rpe: number | null; kind: string | null; href: string } | null;
  /** Opponent of the match of the day, "" when unknown, null when there is no match. */
  match: string | null;
}

export interface TodayData {
  todos: Todo[];
  /** Today's training; `href` opens its session directly (plan 2.0 T5: one click from Oggi). */
  session: { event: CalendarEvent; session: TrainSession | null; exercises: number; href: string } | null;
  nextMatch: { event: CalendarEvent; days: number; hasLineup: boolean; planReady: boolean } | null;
  squad: { total: number; available: number; limited: number; out: { player: Player; status: AvailabilityStatus }[] };
  week: { planned: number; real: number; monotony: number | null } | null;
  /** This week (Monday to Sunday) day by day, for the profile: planned outline, done bar, match mark. */
  profile: ProfileDay[] | null;
  /** Today and the six days after it, for the strip at the top (Train only): MD label, session, match. */
  days: TodayDay[] | null;
  position: { pos: number; points: number } | null;
  toTrain: PrincipleSeen[];
  principleNames: Map<string, string>;
  boards: BoardSummary[];
}

const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

export async function loadToday(
  team: Team,
  rights: { train: boolean; squad: boolean; board: boolean },
  listBoards: () => Promise<BoardSummary[]>,
): Promise<TodayData> {
  const day = today();
  const [events, players] = await Promise.all([
    core.listEvents(team.id, localIso(addDays(day, -42), "00:00"), localIso(addDays(day, 30), "00:00")),
    core.listPlayers(team.id),
  ]);
  const dateOf = (e: CalendarEvent) => localParts(e.startsAt).date;
  const availability = await core.listAvailability(players.map((p) => p.id));
  const out = outOn(availability, day, events);
  const all = unavailableOn(availability, day, events);
  const back = recentlyBack(availability, day);
  const limited = players.filter((p) => !out.has(p.id) && (all.get(p.id) === "doubtful" || back.has(p.id))).length;

  const todayTraining = events.find((e) => e.kind === "training" && dateOf(e) === day) ?? null;
  const nextMatchEvent =
    events
      .filter((e) => e.kind === "match" && dateOf(e) >= day)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0] ?? null;
  const lastTrainingEvent =
    events
      .filter((e) => e.kind === "training" && dateOf(e) < day && dateOf(e) >= addDays(day, -2))
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0] ?? null;
  const lastMatchEvent =
    events
      .filter((e) => e.kind === "match" && dateOf(e) < day && dateOf(e) >= addDays(day, -8))
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0] ?? null;

  const quiet = <T>(p: Promise<T>, fallback: T) => p.catch(() => fallback);
  const [sessions, callups, lineup, plan, lastAtt, weeks, week, nextWeek, standings, analyses, principles, boards] =
    await Promise.all([
      rights.train && todayTraining ? quiet(core.listSessions([todayTraining.id]), []) : [],
      rights.squad && nextMatchEvent ? quiet(core.listCallups([nextMatchEvent.id]), []) : [],
      rights.squad && nextMatchEvent ? quiet(core.getLineup(nextMatchEvent.id), null) : null,
      rights.squad && nextMatchEvent ? quiet(core.getMatchPlan(nextMatchEvent.id), null) : null,
      rights.train && lastTrainingEvent ? quiet(core.listAttendance(lastTrainingEvent.id), []) : [],
      rights.train && lastMatchEvent
        ? quiet(core.listTrainWeeks(team.id, mondayOf(dateOf(lastMatchEvent)), mondayOf(dateOf(lastMatchEvent))), [])
        : [],
      rights.train ? quiet(loadWeek(team, mondayOf(day)), null) : null,
      // The strip runs from today for seven days: it reaches into next week from Tuesday on.
      rights.train && mondayOf(day) !== day ? quiet(loadWeek(team, addDays(mondayOf(day), 7)), null) : null,
      quiet(core.getStandings(team.id), null),
      rights.train ? quiet(core.listMatchAnalyses(team.id, 6), [] as MatchAnalysis[]) : [],
      rights.train ? quiet(core.listPrinciples(team.orgId), []) : [],
      rights.board ? quiet(listBoards(), []) : [],
    ]);
  // Trainings of the last 7 days and of the next 6, for «Da fare» (attendance, RPE, sessions still empty).
  const sessionHref = (e: CalendarEvent) => `#/settimana/seduta/${mondayOf(dateOf(e))}/${e.id}`;
  const recent = rights.train
    ? events
        .filter((e) => e.kind === "training" && dateOf(e) < day && dateOf(e) >= addDays(day, -7))
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
    : [];
  const ahead = rights.train
    ? events
        .filter((e) => e.kind === "training" && dateOf(e) > day && dateOf(e) <= addDays(day, 6))
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    : [];
  const [recentAtt, aheadSessions] = await Promise.all([
    Promise.all(recent.map((e) => quiet(core.listAttendance(e.id), []))),
    ahead.length ? quiet(core.listSessions(ahead.map((e) => e.id)), []) : Promise.resolve([] as TrainSession[]),
  ]);
  const itemsOf = (s: TrainSession | undefined) => {
    const d = s?.doc as { groups?: { items?: unknown[] }[]; items?: unknown[] } | null | undefined;
    return d?.groups?.reduce((a, g) => a + (g.items?.length ?? 0), 0) ?? d?.items?.length ?? 0;
  };
  const emptyAhead = ahead.filter((e) => itemsOf(aheadSessions.find((s) => s.eventId === e.id)) === 0);
  const session = sessions[0] ?? null;
  const doc = session?.doc as { groups?: { items?: unknown[] }[]; items?: unknown[] } | null | undefined;
  const exercises = doc?.groups?.reduce((a, g) => a + (g.items?.length ?? 0), 0) ?? doc?.items?.length ?? 0;
  const planReady = !!plan && (plan.concepts.some((c) => c.text.trim()) || plan.diagrams.length > 0);
  const loads = week ? weekLoads(toWeekEvents(week.items), week.matchDay) : null;
  const mine = standings?.rows.findIndex((r) => r.ours) ?? -1;

  return {
    todos: todos({
      train: rights.train,
      squad: rights.squad,
      nextMatch: nextMatchEvent
        ? {
            opponent: nextMatchEvent.match?.opponent ?? "",
            called: callups.length,
            pending: callups.filter((c) => c.response === "pending").length,
            hasLineup: !!lineup,
            planReady,
          }
        : null,
      lastTraining: lastTrainingEvent
        ? {
            title: lastTrainingEvent.title ?? "",
            missingRpe: lastAtt.filter((a) => (a.status === "present" || a.status === "late") && a.rpe === null).length,
          }
        : null,
      lastMatch: lastMatchEvent
        ? { opponent: lastMatchEvent.match?.opponent ?? "", reviewed: !!weeks[0]?.review }
        : null,
      emptySessionToday: !!todayTraining && exercises === 0,
      pastTrainings: recent.map((e, k) => ({
        title: e.title ?? "",
        href: sessionHref(e),
        attendance: recentAtt[k]!.length,
        missingRpe: recentAtt[k]!.filter((a) => (a.status === "present" || a.status === "late") && a.rpe === null)
          .length,
      })),
      matchesNoResult: events
        .filter(
          (e) =>
            e.kind === "match" &&
            dateOf(e) < day &&
            dateOf(e) >= addDays(day, -14) &&
            (e.match?.goalsFor === undefined || e.match?.goalsAgainst === undefined),
        )
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
        .map((e) => ({ opponent: e.match?.opponent ?? "" })),
      emptyAhead: emptyAhead.length ? { count: emptyAhead.length, href: sessionHref(emptyAhead[0]!) } : null,
    }),
    session: todayTraining ? { event: todayTraining, session, exercises, href: sessionHref(todayTraining) } : null,
    nextMatch: nextMatchEvent
      ? { event: nextMatchEvent, days: daysBetween(day, dateOf(nextMatchEvent)), hasLineup: !!lineup, planReady }
      : null,
    squad: {
      total: players.length,
      available: players.length - out.size,
      limited,
      out: players.flatMap((p) => (out.has(p.id) ? [{ player: p, status: out.get(p.id)! }] : [])),
    },
    week: loads
      ? {
          planned: Math.round(loads.plannedWeek.load),
          real: Math.round(loads.realWeek.load),
          monotony: loads.realWeek.monotony,
        }
      : null,
    profile:
      week && loads ? weekProfile(week.md, loads.planned, loads.real, week.monday, day, it.modules.train.days) : null,
    days: week
      ? Array.from({ length: 7 }, (_, k): TodayDay | null => {
          const date = addDays(day, k);
          const wk = date < addDays(week.monday, 7) ? week : nextWeek;
          if (!wk) return null;
          const d = daysBetween(wk.monday, date);
          const items = wk.items.filter((i) => i.day === d);
          const training = items.find((i) => i.event.kind === "training");
          const match = items.find((i) => i.event.kind === "match");
          return {
            date,
            md: wk.md[d] ?? null,
            session: training
              ? {
                  title: training.event.title ?? null,
                  rpe: training.session?.plannedRpe ?? null,
                  kind: training.session?.md ? (MD_INFO[training.session.md as MdLabel]?.kind ?? null) : null,
                  href: sessionHref(training.event),
                }
              : null,
            match: match ? (match.event.match?.opponent ?? "") : null,
          };
        }).filter((x): x is TodayDay => x !== null)
      : null,
    position: standings && mine >= 0 ? { pos: mine + 1, points: standings.rows[mine]!.points } : null,
    toTrain: seenInMatches(analyses, 3)
      .filter((s) => s.toTrain)
      .slice(0, 4),
    principleNames: new Map(principles.map((p) => [p.id, p.name])),
    boards: boards.slice(0, 3),
  };
}
