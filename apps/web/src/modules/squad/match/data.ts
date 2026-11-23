/** Data of one match, loaded once for the four steps (call-up, line-up, plan, result). */
import type {
  SessionGuest,
  Attendance,
  Availability,
  CalendarEvent,
  Callup,
  LineupDoc,
  MatchPlayer,
  Player,
  Team,
} from "@trama/core-data";
import { recentlyBack } from "@trama/core-data";
import { type PlayerCondition } from "@trama/lineup";
import { addDays } from "@trama/method";
import { it } from "../../../it";
import { core } from "../../../store";
import { loadReadiness } from "../../train/readiness";
import { localParts } from "../../../team/dates";

const t = it.modules.squad;

export const SYSTEMS = ["1-4-3-3", "1-4-4-2", "1-4-2-3-1", "1-3-5-2", "1-3-4-3", "1-4-3-1-2", "1-5-3-2"];
export type Tab = "callup" | "lineup" | "result" | "plan";

export interface MatchData {
  players: Player[];
  callups: Callup[];
  lineup: LineupDoc | null;
  figures: MatchPlayer[];
  attendance: Attendance[];
  availability: Availability[];
  /** Trainings of the week before the match: present / total per player. */
  trainings: Map<string, [number, number]>;
  /** The match plan has something written or drawn. */
  planReady: boolean;
  /** Extra players of this match only (lent by another team): called up by definition, never in the roster. */
  guests: Player[];
  /** How each player arrives at the match (readiness, trainings, limits), for the proposed line-up. */
  condition: Map<string, PlayerCondition>;
}

/** A guest of the match as a player of the line-up and of the plan (same shape as in Train's session). */
const guestPlayer = (g: SessionGuest, teamId: string): Player => ({
  id: g.id,
  teamId,
  firstName: null,
  lastName: g.name,
  number: null,
  positions: g.positions,
  foot: null,
  birthYear: null,
  userId: null,
});

export async function loadMatch(team: Team, e: CalendarEvent): Promise<MatchData> {
  const day = localParts(e.startsAt).date;
  const players = await core.listPlayers(team.id);
  const [callups, lineup, figures, attendance, availability, week, plan, guests] = await Promise.all([
    core.listCallups([e.id]),
    core.getLineup(e.id),
    core.listMatchPlayers([e.id]),
    core.listAttendance(e.id),
    core.listAvailability(players.map((p) => p.id)),
    core.listEvents(team.id, `${addDays(day, -7)}T00:00:00Z`, e.startsAt),
    core.getMatchPlan(e.id).catch(() => null),
    core.listGuests([e.id]).catch(() => []),
  ]);
  const planReady = !!plan && (plan.concepts.some((c) => c.text.trim()) || plan.diagrams.length > 0);
  const trainings = new Map<string, [number, number]>();
  const done = week.filter((x) => x.kind === "training");
  const att = await Promise.all(done.map((x) => core.listAttendance(x.id)));
  for (const p of players) {
    const counted = att.filter((rows) => rows.length);
    const present = counted.filter((rows) =>
      rows.some((a) => a.playerId === p.id && (a.status === "present" || a.status === "late")),
    );
    trainings.set(p.id, [present.length, counted.length]);
  }
  // Readiness of the match day (Train, when the team has it) and who trains with a limit.
  const readiness = await loadReadiness(team, day).catch(() => []);
  const back = recentlyBack(availability, day);
  const doubtful = new Set(
    availability
      .filter((r) => r.status === "doubtful" && r.fromDate <= day && (!r.toDate || r.toDate >= day))
      .map((r) => r.playerId),
  );
  const condition = new Map<string, PlayerCondition>(
    players.map((p) => [
      p.id,
      {
        readiness: readiness.find((r) => r.player.id === p.id)?.readiness.color ?? null,
        trained: trainings.get(p.id) ?? [0, 0],
        limited: doubtful.has(p.id) || back.has(p.id),
      },
    ]),
  );
  return {
    condition,
    players,
    callups,
    lineup,
    figures,
    attendance,
    availability,
    trainings,
    planReady,
    guests: guests.map((g) => guestPlayer(g, team.id)),
  };
}
export const STEPS = ["callup", "lineup", "plan", "result"] as const;

export function countdown(match: CalendarEvent, now: string): string {
  const day = localParts(match.startsAt).date;
  if (day < now) return t.played;
  const days = Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${now}T12:00:00Z`)) / 86_400_000);
  return it.home.inDays(days);
}

/** Where each of the four steps of a match stands, in a line. */
export function stepState(step: Tab, match: CalendarEvent, data: MatchData): { text: string; done: boolean } {
  if (step === "callup") {
    const called = data.callups.length;
    return called
      ? { text: t.stepCalled(called, data.callups.filter((c) => c.response === "yes").length), done: true }
      : { text: t.stepTodo, done: false };
  }
  if (step === "lineup") {
    const l = data.lineup;
    return l
      ? { text: t.stepLineup(l.system, l.slots.filter(Boolean).length, l.bench.length), done: true }
      : { text: t.stepTodo, done: false };
  }
  if (step === "plan")
    return data.planReady ? { text: t.stepPlanReady, done: true } : { text: t.stepPlanTodo, done: false };
  const m = match.match;
  return m?.goalsFor !== undefined && m.goalsAgainst !== undefined
    ? { text: `${m.goalsFor}–${m.goalsAgainst}`, done: true }
    : { text: t.stepAfter, done: false };
}
