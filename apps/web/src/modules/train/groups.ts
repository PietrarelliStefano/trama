/**
 * What the proposal of the groups (F7, §5.5) needs for a session: who is present, who played 60+ minutes in
 * a match ended less than 48 hours before, red lights, gradual returns, the goalkeeping and fitness coaches.
 */
import type { CalendarEvent, Member, Player, Team } from "@trama/core-data";
import { roleOf } from "@trama/lineup";
import { addDays, type GroupPlayer } from "@trama/method";
import { core } from "../../store";
import { localIso, localParts } from "../../team/dates";
import { loadReadiness } from "./readiness";

const GRADUAL = /rientro\s+graduale/i;

export async function groupInputs(
  team: Team,
  event: CalendarEvent,
  present: readonly Player[],
): Promise<{ players: GroupPlayer[]; staff: { goalkeepingCoach: string | null; fitnessCoach: string | null } }> {
  const start = Date.parse(event.startsAt);
  const day = localParts(event.startsAt).date;
  const ids = present.map((p) => p.id);
  const [events, availability, members, readiness] = await Promise.all([
    core.listEvents(team.id, localIso(addDays(day, -3), "00:00"), event.startsAt),
    core.listAvailability(ids),
    core.listMembers(team.orgId),
    loadReadiness(team, day).catch(() => []),
  ]);
  // Matches ended in the 48 hours before the session.
  const recent = events.filter((e) => {
    if (e.kind !== "match") return false;
    const end = Date.parse(e.startsAt) + (e.durationMin ?? 95) * 60000;
    return end <= start && start - end < 48 * 3600000;
  });
  const minutes = new Map<string, number>();
  for (const m of recent)
    for (const a of await core.listAttendance(m.id))
      if (a.minutes) minutes.set(a.playerId, Math.max(minutes.get(a.playerId) ?? 0, a.minutes));
  const red = new Set(readiness.filter((r) => r.readiness.color === "red").map((r) => r.player.id));
  const gradual = new Set(
    availability
      .filter(
        (a) =>
          (a.status === "injured" || a.status === "ill") &&
          a.fromDate <= day &&
          (!a.toDate || a.toDate >= day) &&
          GRADUAL.test(a.note ?? ""),
      )
      .map((a) => a.playerId),
  );
  const staffOf = (fn: string) =>
    members.find((m) => m.staffFunction === fn && (m.teamId === null || m.teamId === team.id))?.userId ?? null;
  return {
    players: present.map((p) => ({
      id: p.id,
      goalkeeper: roleOf(p.positions) === "GK",
      recentMatchMinutes: minutes.get(p.id) ?? 0,
      red: red.has(p.id),
      gradualReturn: gradual.has(p.id),
    })),
    staff: { goalkeepingCoach: staffOf("goalkeeping"), fitnessCoach: staffOf("fitness") },
  };
}

/**
 * Group kinds a member may change on the team's sessions (F11, same rule as `private.session_scope`):
 * null = everything (owner, coach, staff head coach, assistant or without function); the fitness coach the
 * recovery groups, the goalkeeping coach the goalkeepers groups.
 */
export function sessionScope(members: readonly Member[], teamId: string, userId: string): string[] | null {
  const mine = members.filter((m) => m.userId === userId && (m.teamId === null || m.teamId === teamId));
  if (
    !mine.length ||
    mine.some(
      (m) =>
        m.role === "owner" ||
        m.role === "coach" ||
        (m.role === "staff" &&
          (m.staffFunction === null || m.staffFunction === "head_coach" || m.staffFunction === "assistant")),
    )
  )
    return null;
  return [
    ...new Set(
      mine.flatMap((m) =>
        m.role === "staff" && m.staffFunction === "fitness"
          ? ["recovery"]
          : m.role === "staff" && m.staffFunction === "goalkeeping"
            ? ["goalkeepers"]
            : [],
      ),
    ),
  ];
}
