/**
 * A backup of the team to download (TrainMind's «Scarica un backup»): one JSON file with the squad, the calendar
 * with attendance and RPE, availability, Train's sessions, weeks and method, the game model and season, the
 * club's library and the week models. Wellness values stay out (health data, docs/TRAIN_STAGIONE_E_GIOCATORI.md §8).
 */
import type { Team } from "@trama/core-data";
import { core } from "../store";

export const BACKUP_FORMAT = "trama-backup/1";

export async function teamBackup(team: Team, now = new Date()) {
  const [players, events, profile, weeks, drills, principles, seasons, analyses, models] = await Promise.all([
    core.listPlayers(team.id),
    core.listEvents(team.id),
    core.getTrainProfile(team.id).catch(() => null),
    core.listTrainWeeks(team.id, "2000-01-03", "2100-01-04").catch(() => []),
    core.listDrills(team.orgId).catch(() => []),
    core.listPrinciples(team.orgId).catch(() => []),
    core.listSeasons(team.id).catch(() => []),
    core.listMatchAnalyses(team.id, 200).catch(() => []),
    core.listWeekModels(team.id).catch(() => []),
  ]);
  const ids = events.map((e) => e.id);
  const trainings = events.filter((e) => e.kind === "training").map((e) => e.id);
  const [attendance, availability, sessions, guests] = await Promise.all([
    core.listAttendanceFor(ids).catch(() => []),
    core.listAvailability(players.map((p) => p.id)).catch(() => []),
    core.listSessions(trainings).catch(() => []),
    core.listGuests(trainings).catch(() => []),
  ]);
  return {
    format: BACKUP_FORMAT,
    exportedAt: now.toISOString(),
    team,
    players,
    events,
    attendance,
    availability,
    sessions,
    guests,
    train: { profile, weeks, principles, seasons, weekModels: models },
    library: drills,
    matchAnalyses: analyses,
  };
}

/** File name of the backup: «Trama backup <team> <dd-mm-yyyy>.json». */
export function backupFileName(team: Pick<Team, "name">, now = new Date()): string {
  const d = `${String(now.getDate()).padStart(2, "0")}-${String(now.getMonth() + 1).padStart(2, "0")}-${now.getFullYear()}`;
  return `Trama backup ${team.name
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()} ${d}.json`;
}
