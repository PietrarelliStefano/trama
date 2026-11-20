/**
 * From a TrainMind classic backup to the core (docs/TRAINMIND_SCORPORO.md §8 «Migrazione dei dati»,
 * block 4 of docs/ARCHITETTURA.md §6). Pure: `planImport` reads the backup and returns what to create;
 * `applyImport` writes it through a `CoreApi` (Supabase with the user's rights, or memory); `compareImport`
 * checks the result against TrainMind's own rules: attendance per player (TrainMind's `attendance`) and
 * real load per week (`dailyLoads` of @mind/method, the same results as TrainMind's).
 *
 * What is carried over: team (name, category, match day), squad (name, birth year, positions, foot),
 * availability (injured, suspended, absent, doubtful until the return date), matches, the sessions of the
 * weeks as training events, attendance with the session RPE, match minutes and RPE. Not carried over (yet):
 * the content of the sessions and the drills (Train's `sessions` table, block 5), the players' free notes
 * (they may hold health details: the core never requires them), chat.
 */
import { dailyLoads, MATCH_MINUTES } from "@mind/method";
import type { CoreApi } from "./memory";
import type { AttendanceStatus, AvailabilityStatus, CalendarEvent, EventKind, Foot, MatchInfo } from "./types";

type Doc = Record<string, unknown>;

/** The file «Scarica un backup» of TrainMind classic: `{ app: "TrainMind", v: 1, collections }`. */
export interface TrainMindBackup {
  app?: string;
  v?: number;
  esportato?: string;
  collections: Record<string, Record<string, Doc>>;
}

export interface ImportPlayer {
  key: string;
  firstName: string | null;
  lastName: string;
  positions: string[];
  foot: Foot | null;
  birthYear: number | null;
  availability: { status: AvailabilityStatus; fromDate: string; toDate: string | null } | null;
}

export interface ImportEvent {
  key: string;
  kind: EventKind;
  /** "YYYY-MM-DD" and "HH:MM", local time of the team. */
  date: string;
  time: string;
  durationMin: number | null;
  title: string | null;
  location: string | null;
  match: MatchInfo | null;
  /** Monday "YYYY-MM-DD" of the TrainMind week it comes from. */
  week: string;
}

export interface ImportAttendance {
  eventKey: string;
  playerKey: string;
  status: AttendanceStatus;
  rpe: number | null;
  minutes: number | null;
}

export interface ImportPlan {
  team: { name: string; season: string; category: string | null; matchWeekday: number | null };
  players: ImportPlayer[];
  events: ImportEvent[];
  attendance: ImportAttendance[];
  /** What could not be carried over, in Italian. */
  warnings: string[];
}

const ROLE_POSITION: Record<string, string> = {
  POR: "Portiere",
  DIF: "Difensore",
  CEN: "Centrocampista",
  ATT: "Attaccante",
};
const FOOT: Record<string, Foot> = { destro: "right", sinistro: "left", ambidestro: "both" };
const STATUS: Record<string, AvailabilityStatus> = {
  infortunato: "injured",
  squalificato: "suspended",
  assente: "absent",
  acciaccato: "doubtful",
};

const str = (v: unknown) => (typeof v === "string" ? v.trim() : v === null || v === undefined ? "" : String(v).trim());
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const isTime = (v: string) => /^\d{2}:\d{2}$/.test(v);

function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
function mondayOf(date: string): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d));
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
  return t.toISOString().slice(0, 10);
}
/** Season of a date: from July "2026/27". */
function seasonOf(date: string): string {
  const [y, m] = date.split("-").map(Number) as [number, number];
  const start = m >= 7 ? y : y - 1;
  return `${start}/${String((start + 1) % 100).padStart(2, "0")}`;
}

/** Sessions TrainMind counts for attendance: done, with the attendance taken. */
const counted = (s: Doc) => s.done === true && Array.isArray(s.presenti);

/** The import plan of a backup. Throws in Italian if the file is not a TrainMind backup. */
export function planImport(raw: unknown): ImportPlan {
  const b = raw as Partial<TrainMindBackup>;
  const cols = (b && typeof b === "object" && (b.collections ?? (b as Record<string, unknown>))) as
    Record<string, Record<string, Doc>> | undefined;
  if (!cols || typeof cols !== "object" || !cols.giocatori)
    throw new Error("Il file non è un backup di TrainMind (manca la rosa).");
  const warnings: string[] = [];
  const exported = isDate(str(b.esportato).slice(0, 10))
    ? str(b.esportato).slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const info = cols.squadra?.info ?? {};
  const matchDay =
    typeof info.matchDay === "number"
      ? info.matchDay
      : info.matchDay !== undefined && info.matchDay !== ""
        ? Number(info.matchDay)
        : null;
  const team = {
    name: str(info.nome) || "Squadra importata",
    season: seasonOf(exported),
    category: str(info.categoria) || null,
    matchWeekday:
      matchDay !== null && Number.isInteger(matchDay) && matchDay >= 0 && matchDay <= 6 ? matchDay + 1 : null,
  };
  const orari = (info.orari ?? {}) as Record<string, string>;
  const timeOf = (day: number) => {
    const t = str(orari[String(day)]);
    return isTime(t) ? t : "18:00";
  };

  // Squad.
  let notes = 0;
  const players: ImportPlayer[] = Object.entries(cols.giocatori).map(([key, p]) => {
    const words = str(p.nome).split(/\s+/).filter(Boolean);
    const firstName = words.length > 1 ? words[0]! : null;
    const lastName = words.length > 1 ? words.slice(1).join(" ") : words[0] || "Senza nome";
    const positions = [str(p.pos1), str(p.pos2)].filter(Boolean);
    if (!positions.length && ROLE_POSITION[str(p.ruolo)]) positions.push(ROLE_POSITION[str(p.ruolo)]!);
    const year = Number(String(p.nascita ?? "").slice(0, 4));
    const status = STATUS[str(p.stato)];
    const back = str(p.rientro);
    if (str(p.note)) notes++;
    return {
      key,
      firstName,
      lastName: lastName.slice(0, 80),
      positions,
      foot: FOOT[str(p.piede)] ?? null,
      birthYear: Number.isInteger(year) && year >= 1900 && year <= 2100 ? year : null,
      availability: status
        ? {
            status,
            fromDate: str(p.assenteDal) && isDate(str(p.assenteDal)) ? str(p.assenteDal) : exported,
            toDate: isDate(back) ? back : null,
          }
        : null,
    };
  });
  if (notes) warnings.push(`Note libere dei giocatori non importate (${notes}): possono contenere dati sulla salute.`);
  const known = new Set(players.map((p) => p.key));

  // Matches from the list of matches.
  const events: ImportEvent[] = [];
  const attendance: ImportAttendance[] = [];
  const matchOn = new Map<string, string>();
  for (const [key, m] of Object.entries(cols.partite ?? {})) {
    const date = str(m.data);
    if (!isDate(date)) {
      warnings.push(`Partita senza data valida non importata (${str(m.avversario) || key}).`);
      continue;
    }
    const gf = str(m.golFatti);
    const gs = str(m.golSubiti);
    const match: MatchInfo = { home: m.casa !== false };
    if (str(m.avversario)) match.opponent = str(m.avversario);
    if (str(m.competizione)) match.competition = str(m.competizione);
    if (gf !== "" && gs !== "" && Number.isInteger(+gf) && Number.isInteger(+gs)) {
      match.goalsFor = +gf;
      match.goalsAgainst = +gs;
    }
    const ev: ImportEvent = {
      key: `partita:${key}`,
      kind: "match",
      date,
      time: isTime(str(m.ora)) ? str(m.ora) : "15:00",
      durationMin: MATCH_MINUTES,
      title: null,
      location: str(m.luogo) || null,
      match,
      week: mondayOf(date),
    };
    events.push(ev);
    if (!matchOn.has(date)) matchOn.set(date, ev.key);
  }

  // Weeks: sessions as training events, attendance of the sessions TrainMind counts, match minutes and RPE.
  let rpeWithoutAttendance = 0;
  for (const [weekId, w] of Object.entries(cols.settimane ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const week = isDate(weekId) ? weekId : isDate(str(w.id)) ? str(w.id) : null;
    if (!week) continue;
    const sessions = (Array.isArray(w.sessioni) ? w.sessioni : []) as Doc[];
    sessions.forEach((s, i) => {
      const day = Number(s.giorno);
      if (!Number.isInteger(day) || day < 0 || day > 6) return;
      const key = `seduta:${week}:${i}`;
      const minutes = Number(s.durata) || null;
      events.push({
        key,
        kind: "training",
        date: addDays(week, day),
        time: timeOf(day),
        durationMin: minutes && minutes >= 1 && minutes <= 600 ? minutes : null,
        title: str(s.titolo) || null,
        location: null,
        match: null,
        week,
      });
      if (!counted(s)) {
        if (s.done === true && s.rpeReale !== null && s.rpeReale !== undefined && s.rpeReale !== "")
          rpeWithoutAttendance++;
        return;
      }
      const present = new Set((s.presenti as unknown[]).map(String));
      const rpe = s.rpeReale === null || s.rpeReale === undefined || s.rpeReale === "" ? null : Number(s.rpeReale);
      for (const p of players)
        attendance.push({
          eventKey: key,
          playerKey: p.key,
          status: present.has(p.key) ? "present" : "absent",
          // The session RPE of TrainMind, on whoever was there (absent players have none).
          rpe: present.has(p.key) && rpe !== null && rpe >= 1 && rpe <= 10 ? rpe : null,
          minutes: null,
        });
      for (const id of present)
        if (!known.has(id)) warnings.push(`Presenza di un giocatore non più in rosa ignorata (${week}).`);
    });

    // The match of the week: from the list of matches, or made from the week when it has an RPE or minutes.
    const md =
      w.matchDay === undefined ? matchDay : w.matchDay === null || w.matchDay === "" ? null : Number(w.matchDay);
    if (md === null || !Number.isInteger(md)) continue;
    const date = addDays(week, md);
    const feedback = (w.feedback ?? {}) as Doc;
    const minutes = (feedback.minuti ?? {}) as Record<string, unknown>;
    const matchRpe =
      w.rpePartita === null || w.rpePartita === undefined || w.rpePartita === "" ? null : Number(w.rpePartita);
    const played = Object.entries(minutes).filter(([id, v]) => known.has(id) && str(v) !== "");
    let key = matchOn.get(date) ?? [...matchOn.entries()].find(([d]) => mondayOf(d) === week)?.[1];
    if (!key && (matchRpe !== null || played.length)) {
      key = `partita:${week}`;
      const match: MatchInfo = { home: true };
      if (str(w.avversario)) match.opponent = str(w.avversario);
      events.push({
        key,
        kind: "match",
        date,
        time: "15:00",
        durationMin: MATCH_MINUTES,
        title: null,
        location: null,
        match,
        week,
      });
      matchOn.set(date, key);
    }
    if (!key) continue;
    for (const [id, v] of played)
      attendance.push({
        eventKey: key,
        playerKey: id,
        status: "present",
        rpe: matchRpe !== null && matchRpe >= 1 && matchRpe <= 10 ? matchRpe : null,
        minutes: Math.max(0, Math.min(600, Number(v) || 0)),
      });
    if (matchRpe !== null && !played.length)
      warnings.push(
        `Settimana del ${week}: RPE della partita senza minuti dei giocatori, il carico della partita non si può ricostruire.`,
      );
  }
  if (rpeWithoutAttendance)
    warnings.push(
      `Sedute fatte con RPE ma senza presenze (${rpeWithoutAttendance}): il loro carico non si può ricostruire.`,
    );

  return { team, players, events, attendance, warnings };
}

// ── comparison with TrainMind ────────────────────────────────────────────

export interface ImportComparison {
  players: Array<{ key: string; name: string; classic: string; imported: string; same: boolean }>;
  weeks: Array<{ week: string; classic: number; imported: number; same: boolean }>;
  /** Everything matches. */
  same: boolean;
}

/** Attendance «present/total (pct %)» as TrainMind's `attendance(pid)`, or "—". */
const rate = (present: number, total: number) =>
  total ? `${present}/${total} (${Math.round((present / total) * 100)}%)` : "—";

/** What the core holds after an import, keyed like the plan (see `readImported`). */
export interface Imported {
  players: Array<Pick<ImportPlayer, "key" | "firstName" | "lastName">>;
  events: Array<Pick<ImportEvent, "key" | "kind" | "week" | "durationMin">>;
  attendance: ImportAttendance[];
}

/**
 * Compares TrainMind's numbers (from the backup) with what the core gives (`imported`: read back from the
 * core after the import, or the plan itself): attendance per player, real load per week (sessions done ×
 * RPE, match RPE × 95).
 */
export function compareImport(raw: unknown, plan: Imported): ImportComparison {
  const cols = ((raw as TrainMindBackup).collections ?? raw) as Record<string, Record<string, Doc>>;
  const info = cols.squadra?.info ?? {};
  const weeks = Object.entries(cols.settimane ?? {});

  // TrainMind's side.
  const classicCount = new Map<string, [number, number]>();
  for (const p of plan.players) classicCount.set(p.key, [0, 0]);
  for (const [, w] of weeks)
    for (const s of (Array.isArray(w.sessioni) ? w.sessioni : []) as Doc[])
      if (counted(s))
        for (const p of plan.players) {
          const c = classicCount.get(p.key)!;
          c[1]++;
          if ((s.presenti as unknown[]).map(String).includes(p.key)) c[0]++;
        }
  const teamMatchDay = typeof info.matchDay === "number" ? info.matchDay : null;
  const classicLoads = new Map<string, number>();
  for (const [id, w] of weeks) {
    const sessions = ((Array.isArray(w.sessioni) ? w.sessioni : []) as Doc[]).map((s) => ({
      day: Number(s.giorno),
      rpe: Number(s.rpe) || 0,
      minutes: Number(s.durata) || 0,
      done: s.done === true,
      actualRpe: s.rpeReale === null || s.rpeReale === undefined || s.rpeReale === "" ? null : Number(s.rpeReale),
    }));
    const md =
      w.matchDay === undefined ? undefined : w.matchDay === null || w.matchDay === "" ? null : Number(w.matchDay);
    const loads = dailyLoads(
      {
        sessions,
        ...(md !== undefined ? { matchDay: md } : {}),
        matchRpe:
          w.rpePartita === null || w.rpePartita === undefined || w.rpePartita === "" ? null : Number(w.rpePartita),
      },
      teamMatchDay,
      "real",
    );
    classicLoads.set(
      id,
      loads.reduce((a, b) => a + b, 0),
    );
  }

  // The core's side: attendance rows, and per event the mean RPE of who was there × its minutes.
  const importedCount = new Map<string, [number, number]>();
  for (const p of plan.players) importedCount.set(p.key, [0, 0]);
  const trainingKeys = new Set(plan.events.filter((e) => e.kind === "training").map((e) => e.key));
  for (const a of plan.attendance) {
    if (!trainingKeys.has(a.eventKey)) continue;
    const c = importedCount.get(a.playerKey);
    if (!c) continue;
    c[1]++;
    if (a.status === "present" || a.status === "late") c[0]++;
  }
  const importedLoads = new Map<string, number>();
  for (const e of plan.events) {
    const rpes = plan.attendance.filter((a) => a.eventKey === e.key && a.rpe !== null).map((a) => a.rpe!);
    if (!rpes.length) continue;
    const mean = rpes.reduce((a, b) => a + b, 0) / rpes.length;
    importedLoads.set(
      e.week,
      (importedLoads.get(e.week) ?? 0) + mean * (e.kind === "match" ? MATCH_MINUTES : (e.durationMin ?? 0)),
    );
  }

  const players = plan.players.map((p) => {
    const [cp, ct] = classicCount.get(p.key)!;
    const [ip, ivt] = importedCount.get(p.key)!;
    return {
      key: p.key,
      name: [p.firstName, p.lastName].filter(Boolean).join(" "),
      classic: rate(cp, ct),
      imported: rate(ip, ivt),
      same: cp === ip && ct === ivt,
    };
  });
  const allWeeks = [...new Set([...classicLoads.keys(), ...importedLoads.keys()])].sort();
  const weekRows = allWeeks.map((week) => {
    const classic = classicLoads.get(week) ?? 0;
    const imported = Math.round((importedLoads.get(week) ?? 0) * 1000) / 1000;
    return { week, classic, imported, same: Math.abs(classic - imported) < 1e-6 };
  });
  return { players, weeks: weekRows, same: players.every((p) => p.same) && weekRows.every((w) => w.same) };
}

// ── writing ─────────────────────────────────────────────────────────────

/** Writes a plan into a new team of the organisation; returns the team id and the created events. */
export async function applyImport(
  core: Pick<CoreApi, "createTeam" | "createPlayer" | "addAvailability" | "createEvent" | "setAttendance">,
  orgId: string,
  plan: ImportPlan,
  toIso: (date: string, time: string) => string,
  onProgress?: (done: number, total: number) => void,
): Promise<{ teamId: string; events: CalendarEvent[]; playerIds: Map<string, string> }> {
  const total = plan.players.length + plan.events.length + 1;
  let done = 0;
  const step = () => onProgress?.(++done, total);
  const team = await core.createTeam(orgId, plan.team);
  step();
  const playerIds = new Map<string, string>();
  for (const p of plan.players) {
    const created = await core.createPlayer(team.id, {
      firstName: p.firstName,
      lastName: p.lastName,
      positions: p.positions,
      foot: p.foot,
      birthYear: p.birthYear,
    });
    playerIds.set(p.key, created.id);
    if (p.availability) await core.addAvailability({ playerId: created.id, ...p.availability });
    step();
  }
  const events: CalendarEvent[] = [];
  for (const e of plan.events) {
    const created = await core.createEvent(team.id, {
      kind: e.kind,
      startsAt: toIso(e.date, e.time),
      durationMin: e.durationMin,
      title: e.title,
      location: e.location,
      match: e.match,
      // Importing the same backup again does not duplicate events.
      source: "trainmind",
      sourceUid: e.key,
    });
    events.push(created);
    const rows = plan.attendance
      .filter((a) => a.eventKey === e.key && playerIds.has(a.playerKey))
      .map((a) => ({ playerId: playerIds.get(a.playerKey)!, status: a.status, rpe: a.rpe, minutes: a.minutes }));
    if (rows.length) await core.setAttendance(created.id, rows);
    step();
  }
  return { teamId: team.id, events, playerIds };
}

/**
 * Reads back from the core what an import wrote (events by their import key, players by the backup's
 * ids), so that `compareImport` checks the stored data and not the plan.
 */
export async function readImported(
  core: Pick<CoreApi, "listPlayers" | "listEvents" | "listAttendance">,
  teamId: string,
  plan: ImportPlan,
  playerIds: Map<string, string>,
): Promise<Imported> {
  const keyOfPlayer = new Map([...playerIds].map(([key, id]) => [id, key]));
  const planEvents = new Map(plan.events.map((e) => [e.key, e]));
  const stored = await core.listPlayers(teamId);
  const events = (await core.listEvents(teamId)).filter(
    (e) => e.source === "trainmind" && e.sourceUid && planEvents.has(e.sourceUid),
  );
  const attendance: ImportAttendance[] = [];
  for (const e of events)
    for (const a of await core.listAttendance(e.id)) {
      const key = keyOfPlayer.get(a.playerId);
      if (key)
        attendance.push({ eventKey: e.sourceUid!, playerKey: key, status: a.status, rpe: a.rpe, minutes: a.minutes });
    }
  return {
    // In the order of the backup, as the comparison lists them.
    players: plan.players
      .map((p) => stored.find((x) => x.id === playerIds.get(p.key)))
      .filter((p): p is NonNullable<typeof p> => !!p)
      .map((p) => ({ key: keyOfPlayer.get(p.id)!, firstName: p.firstName, lastName: p.lastName })),
    events: events.map((e) => ({
      key: e.sourceUid!,
      kind: e.kind,
      week: planEvents.get(e.sourceUid!)!.week,
      durationMin: e.durationMin,
    })),
    attendance,
  };
}
