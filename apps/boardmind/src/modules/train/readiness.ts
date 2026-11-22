/**
 * Data of today's readiness for a team (F3, §5.2): consents, wellness of the last 28 days and
 * per-player daily loads of the last 35 days (RPE × minutes from attendance), read with the staff's
 * rights; the traffic light itself is `readiness` of @trama/method.
 */
import type { Consent, Player, Team, Wellness } from "@trama/core-data";
import { addDays, loadRatio, playerMinutes, readSessionDoc, readiness, type Readiness } from "@trama/method";
import { core } from "../../store";
import { localIso, localParts } from "../../team/dates";
import { timersOf } from "./week";

/** Version of the wellness notice the consent refers to (docs/TRAIN_STAGIONE_E_GIOCATORI.md §8). */
export const WELLNESS_POLICY = "benessere-2026-11";

export interface PlayerReadiness {
  player: Player;
  consent: Consent | null;
  today: Wellness | null;
  readiness: Readiness;
  load7: number;
  reference: number | null;
}

export async function loadReadiness(team: Team, day: string): Promise<PlayerReadiness[]> {
  const players = await core.listPlayers(team.id);
  const ids = players.map((p) => p.id);
  const [consents, wellness, events] = await Promise.all([
    core.listConsents(ids),
    core.listWellness(ids, addDays(day, -27), day),
    core.listEvents(team.id, localIso(addDays(day, -35), "00:00"), localIso(addDays(day, 1), "00:00")),
  ]);
  const trainingIds = events.filter((e) => e.kind === "training").map((e) => e.id);
  const [attendance, sessions, timers] = await Promise.all([
    Promise.all(events.map((e) => core.listAttendance(e.id))),
    core.listSessions(trainingIds),
    Promise.all(trainingIds.map((id) => core.listTimers(id).catch(() => []))).then((x) => x.flat()),
  ]);
  const loads = new Map<string, { day: string; load: number }[]>();
  events.forEach((e, k) => {
    const d = localParts(e.startsAt).date;
    for (const a of attendance[k]!) {
      if (a.rpe === null || (a.status !== "present" && a.status !== "late")) continue;
      // F7: in a session with groups a player's minutes are those of their group's exercises.
      const doc = e.kind === "training" ? readSessionDoc(sessions.find((x) => x.eventId === e.id)?.doc) : null;
      // Group minutes, with the real length of the exercises timed in the field (F6, §5.1).
      const timed = timersOf(e.id, timers);
      const groupMin = doc && (doc.groups.length > 1 || timed.size) ? playerMinutes(doc, a.playerId, timed) : 0;
      const minutes = a.minutes ?? (groupMin || e.durationMin || 0);
      const list = loads.get(a.playerId) ?? [];
      list.push({ day: d, load: a.rpe * minutes });
      loads.set(a.playerId, list);
    }
  });
  return players.map((player) => {
    const consent = consents.find((c) => c.playerId === player.id && c.kind === "wellness" && !c.revokedAt) ?? null;
    const own = wellness.filter((w) => w.playerId === player.id);
    const { load7, reference } = loadRatio(loads.get(player.id) ?? [], day);
    return {
      player,
      consent,
      today: own.find((w) => w.day === day) ?? null,
      readiness: readiness({ today: day, consent: consent !== null, wellness: own, load7, reference }),
      load7,
      reference,
    };
  });
}
