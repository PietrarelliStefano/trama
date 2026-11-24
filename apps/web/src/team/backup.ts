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

type Backup = Awaited<ReturnType<typeof teamBackup>>;

/** What a backup file holds, before restoring it; null when it is not a Trama backup. */
export function readBackup(raw: unknown): { backup: Backup; summary: BackupSummary } | null {
  const b = raw as Partial<Backup> | null;
  if (!b || b.format !== BACKUP_FORMAT || !b.team || !Array.isArray(b.players) || !Array.isArray(b.events)) return null;
  const backup = {
    ...b,
    attendance: b.attendance ?? [],
    availability: b.availability ?? [],
    sessions: b.sessions ?? [],
    guests: b.guests ?? [],
    train: {
      profile: b.train?.profile ?? null,
      weeks: b.train?.weeks ?? [],
      principles: b.train?.principles ?? [],
      seasons: b.train?.seasons ?? [],
      weekModels: b.train?.weekModels ?? [],
    },
    library: b.library ?? [],
    matchAnalyses: b.matchAnalyses ?? [],
  } as Backup;
  return {
    backup,
    summary: {
      team: backup.team.name,
      exportedAt: backup.exportedAt,
      players: backup.players.length,
      events: backup.events.length,
      sessions: backup.sessions.length,
      weeks: backup.train.weeks.length,
      drills: backup.library.length,
    },
  };
}

export interface BackupSummary {
  team: string;
  exportedAt: string;
  players: number;
  events: number;
  sessions: number;
  weeks: number;
  drills: number;
}

/** Every string equal to an old id becomes the new one, anywhere in a document (players in teams and groups…). */
function remap<T>(value: T, ids: ReadonlyMap<string, string>): T {
  const walk = (v: unknown): unknown =>
    typeof v === "string"
      ? (ids.get(v) ?? v)
      : Array.isArray(v)
        ? v.map(walk)
        : v && typeof v === "object"
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
          : v;
  return walk(value) as T;
}

/**
 * Restores a backup as a NEW team of the organisation (never over an existing one): squad, calendar, attendance,
 * availability, guests, sessions with their outcome, Train's weeks, method, season and week models; the game model and
 * the library go to the organisation only where a principle or an exercise with the same name is not there yet (the
 * existing ones are used). Every reference inside the documents follows the new ids. The analyses from Trama Match are
 * not restored (they come from the app on the Mac). `progress` tells how far it is (0–1).
 */
export async function restoreBackup(
  orgId: string,
  backup: Backup,
  name: string,
  progress: (done: number) => void = () => undefined,
): Promise<{ team: Team; skipped: string[] }> {
  const ids = new Map<string, string>();
  // What cannot be written (e.g. Train not active on the organisation) is left out and said, the rest goes on.
  const skipped = new Set<string>();
  const soft = async <T>(fn: () => Promise<T>): Promise<T | null> => {
    try {
      return await fn();
    } catch (e) {
      skipped.add((e as Error).message);
      return null;
    }
  };
  const src = backup.team;
  const team = await core.createTeam(orgId, {
    name,
    season: src.season,
    category: src.category,
    matchWeekday: src.matchWeekday,
  });
  progress(0.05);

  // Game model: the organisation's principles by phase and name, the missing ones created (parents first).
  const have = await core.listPrinciples(orgId).catch(() => []);
  const key = (p: { phase: string; name: string }) => `${p.phase}:${p.name.trim().toLowerCase()}`;
  const principles = [...backup.train.principles].sort((a, b) => Number(!!a.parentId) - Number(!!b.parentId));
  for (const p of principles) {
    const same = have.find((x) => key(x) === key(p));
    if (same) ids.set(p.id, same.id);
    else {
      const made = await soft(() =>
        core.savePrinciple(orgId, {
          phase: p.phase,
          name: p.name,
          parentId: p.parentId ? (ids.get(p.parentId) ?? null) : null,
          description: p.description,
          sort: p.sort,
        }),
      );
      if (made) ids.set(p.id, made.id);
    }
  }

  // Library: an exercise with the same name is the same; the others are created with their tags.
  const drills = await core.listDrills(orgId).catch(() => []);
  for (const d of backup.library) {
    const same = drills.find((x) => x.name.trim().toLowerCase() === d.name.trim().toLowerCase());
    if (same) {
      ids.set(d.id, same.id);
      continue;
    }
    // Without the right to write the library the sessions keep their own copy of the exercise.
    const made = await core
      .saveDrill(orgId, {
        name: d.name,
        category: d.category,
        phase: d.phase,
        minutes: d.minutes,
        exercise: d.exercise,
        board: d.board as never,
      })
      .catch(() => null);
    if (!made) continue;
    ids.set(d.id, made.id);
    if (d.tags)
      await core
        .saveDrillTags(made.id, {
          ...d.tags,
          principleIds: d.tags.principleIds.map((x) => ids.get(x)).filter((x): x is string => !!x),
        })
        .catch(() => undefined);
  }
  progress(0.2);

  for (const p of backup.players) {
    const made = await core.createPlayer(team.id, {
      firstName: p.firstName,
      lastName: p.lastName,
      number: p.number,
      positions: p.positions,
      foot: p.foot,
      birthYear: p.birthYear,
    });
    ids.set(p.id, made.id);
  }
  for (const a of backup.availability) {
    const playerId = ids.get(a.playerId);
    if (playerId)
      await core.addAvailability({
        playerId,
        status: a.status,
        fromDate: a.fromDate,
        toDate: a.toDate,
        matches: a.matches,
        note: a.note,
      });
  }
  progress(0.35);

  for (const [k, e] of backup.events.entries()) {
    const made = await core.createEvent(team.id, {
      kind: e.kind,
      startsAt: e.startsAt,
      durationMin: e.durationMin,
      title: e.title,
      location: e.location,
      match: e.match,
    });
    ids.set(e.id, made.id);
    for (const g of backup.guests.filter((x) => x.eventId === e.id)) {
      const guest = await soft(() => core.addGuest(made.id, { name: g.name, positions: g.positions }));
      if (guest) ids.set(g.id, guest.id);
    }
    const entries = backup.attendance
      .filter((a) => a.eventId === e.id && ids.has(a.playerId))
      .map((a) => ({ playerId: ids.get(a.playerId)!, status: a.status, rpe: a.rpe, minutes: a.minutes }));
    if (entries.length) await core.setAttendance(made.id, entries);
    progress(0.35 + (0.4 * (k + 1)) / Math.max(1, backup.events.length));
  }

  for (const s of backup.sessions) {
    const eventId = ids.get(s.eventId);
    if (!eventId) continue;
    const saved = await soft(() =>
      core.saveSession(eventId, {
        md: s.md as never,
        plannedRpe: s.plannedRpe,
        focus: s.focus,
        doc: remap(s.doc, ids) as never,
      }),
    );
    if (saved && s.outcome) await soft(() => core.saveSessionOutcome(eventId, s.outcome!));
  }
  progress(0.85);

  if (backup.train.profile) await soft(() => core.saveTrainProfile(team.id, backup.train.profile!));
  for (const w of backup.train.weeks)
    await soft(() => core.saveTrainWeek(team.id, w.weekStart, { plan: w.plan, review: w.review }));
  for (const season of backup.train.seasons) {
    const made = await soft(() =>
      core.saveSeason(team.id, { name: season.name, startsOn: season.startsOn, endsOn: season.endsOn }),
    );
    if (!made) continue;
    for (const c of season.cycles)
      await soft(() =>
        core.saveCycle(made.id, {
          name: c.name,
          startsOn: c.startsOn,
          endsOn: c.endsOn,
          goals: c.goals,
          principles: c.principles
            .map((p) => ({ principleId: ids.get(p.principleId) ?? "", weight: p.weight }))
            .filter((p) => p.principleId),
        }),
      );
  }
  for (const m of backup.train.weekModels)
    await soft(() => core.saveWeekModel(team.id, m.name, remap(m.sessions, ids)));
  progress(1);
  return { team, skipped: [...skipped] };
}
