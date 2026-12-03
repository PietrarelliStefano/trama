/**
 * Access to the core on Supabase. What each user may see and change is decided by the database
 * (RLS, migration 20261120120000_core.sql): this class only validates, maps rows and turns
 * database errors into Italian messages.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { matchAnalysisSchema, type MatchAnalysisPayload, type SubmitResult } from "@trama/contracts";
import {
  readProfile,
  readReview,
  readWeekPlan,
  type MatchReview,
  type SeasonStats,
  type TrainProfile,
  type WeekPlan,
} from "@trama/method";
import { it } from "./it";
import {
  attendanceFromRow,
  entitlementFromRow,
  sessionFromRow,
  type InviteInfo,
  type StaffFunction,
  type ShareLink,
  type SharedSession,
  type SharedWeek,
  type FieldOp,
  type FieldOpResult,
  type SessionTimer,
  ratingFromRow,
  templateFromRow,
  evaluationFromRow,
  type SessionRating,
  type EvaluationTemplate,
  type Evaluation,
  callupFromRow,
  matchPlayerFromRow,
  type Callup,
  type LineupDoc,
  type MatchPlayer,
  type DisciplineRuleRow,
  principleFromRow,
  seasonFromRow,
  cycleFromRow,
  type Principle,
  type TrainWeek,
  ConflictError,
  type Expected,
  type ChatMessage,
  type WeekModel,
  type TeamTodo,
  type TeamTodoInput,
  cleanTodo,
  type WeekModelSession,
  readModelSessions,
  type DrillUsage,
  type SessionOutcome,
  hasOutcome,
  readOutcome,
  type ChatThread,
  type ChatThreadSummary,
  chatTitle,
  cleanChat,
  MAX_CHAT_THREADS,
  readStandings,
  type SessionGuest,
  type MatchAnalysis,
  type MatchPlan,
  readMatchPlan,
  type Standings,
  type Season,
  type Cycle,
  drillFromRow,
  type Drill,
  consentFromRow,
  wellnessFromRow,
  type Consent,
  type ConsentKind,
  type Wellness,
  availabilityFromRow,
  eventFromRow,
  memberFromRow,
  orgFromRow,
  playerFromRow,
  teamFromRow,
  type Attendance,
  type Availability,
  type CalendarEvent,
  type Entitlement,
  type TrainSession,
  type Member,
  type Org,
  type Player,
  type Team,
} from "./types";
import {
  attendanceInput,
  availabilityInput,
  check,
  eventInput,
  playerInput,
  sessionInput,
  templateInput,
  evaluationInput,
  type TemplateInput,
  type EvaluationInput,
  callupInput,
  lineupInput,
  matchPlayerInput,
  disciplineInput,
  type CallupInput,
  type LineupInput,
  type MatchPlayerInput,
  type DisciplineInput,
  principleInput,
  seasonInput,
  cycleInput,
  type PrincipleInput,
  type SeasonInput,
  type CycleInput,
  drillInput,
  drillTagsInput,
  type DrillInput,
  type DrillTagsInput,
  wellnessInput,
  type WellnessInput,
  teamInput,
  type AttendanceInput,
  type AvailabilityInput,
  type EventInput,
  type PlayerInput,
  type SessionInput,
  type TeamInput,
} from "./validate";

interface DbError {
  message: string;
  code?: string;
}

/** Database errors in Italian: permissions, duplicates, the triggers' own (already Italian) messages. */
export function coreError(error: DbError): Error {
  const msg = error.message ?? "";
  if (error.code === "42501" || /row-level security|permission denied/i.test(msg))
    return new Error(it.errors.forbidden);
  if (error.code === "23505") return new Error(it.errors.duplicate);
  if (/accesso richiesto/.test(msg)) return new Error(it.errors.signIn);
  // Messages raised by the core's triggers are written for people.
  if (
    /squadra|proprietario|organizzazione|giocatore|allenamento|seduta|benessere|consenso|ciclo|stagione|principi|sotto-principio|partita|link|settimana|permessi insufficienti|invito|ruolo|posti dello staff/.test(
      msg,
    )
  )
    return new Error(msg);
  return new Error(it.errors.database(msg || "errore sconosciuto"));
}

/** The data of a Supabase answer (unknown: the client has no generated database types). */
function must(r: { data: unknown; error: DbError | null }): unknown {
  if (r.error) throw coreError(r.error);
  if (r.data === null) throw new Error(it.errors.notFound);
  return r.data;
}

/** For reads of something that may not exist yet (`maybeSingle`): null instead of «not found». */
function maybe(r: { data: unknown; error: DbError | null }): unknown {
  if (r.error) throw coreError(r.error);
  return r.data;
}

const TEAM = "id, org_id, name, season, category, match_weekday";
const MEMBER = "id, org_id, team_id, user_id, role, staff_function, display_name";
const PLAYER = "id, team_id, first_name, last_name, number, positions, foot, birth_year, user_id";
const EVENT = "id, team_id, kind, starts_at, duration_min, title, location, match, source, source_uid";
const ATTENDANCE = "event_id, player_id, status, rpe, minutes, rpe_source";
const SESSION = "event_id, md, planned_rpe, focus, doc, outcome, version";
const CONSENT = "id, player_id, kind, granted_as, policy_version, granted_at, revoked_at";
const WELLNESS = "player_id, day, sleep, stress, fatigue, soreness, note, source";
const DRILL =
  "id, org_id, name, category, phase, minutes, exercise, board, version, updated_at, drill_meta(objective, load_level, players_min, players_max, md_days, categories), drill_principles(principle_id)";
const PRINCIPLE = "id, org_id, parent_id, phase, name, description, sort";
const CYCLE = "id, season_id, name, starts_on, ends_on, goals, cycle_principles(principle_id, weight)";
const SEASON = `id, team_id, name, starts_on, ends_on, cycles(${CYCLE})`;
const CALLUP = "event_id, player_id, response, note, responded_at, response_source";
const MATCH_PLAYER = "event_id, player_id, goals, assists, yellow, red";
const RATING = "event_id, player_id, rater, value, principle_id";
const EVALUATION = "id, player_id, template_id, template_snapshot, evaluated_on, scores, note, shared_with_player";
const AVAILABILITY = "id, player_id, status, from_date, to_date, matches, note";

const teamRow = (t: ReturnType<typeof teamInput.parse>) => ({
  name: t.name,
  season: t.season,
  category: t.category,
  match_weekday: t.matchWeekday,
});

const playerRow = (p: ReturnType<typeof playerInput.parse>) => ({
  first_name: p.firstName,
  last_name: p.lastName,
  number: p.number,
  positions: p.positions,
  foot: p.foot,
  birth_year: p.birthYear,
  user_id: p.userId,
});

const eventRow = (e: ReturnType<typeof eventInput.parse>) => ({
  kind: e.kind,
  starts_at: e.startsAt,
  duration_min: e.durationMin,
  title: e.title,
  location: e.location,
  match: e.match,
  source: e.source,
  source_uid: e.sourceUid,
});

type Rows = Record<string, unknown>[];

export class CoreData {
  constructor(private readonly db: SupabaseClient) {}

  // ── organisations ───────────────────────────────────────────────────────

  /**
   * Deletes the signed-in account (C7, `delete_my_account`): organisations with no other member go with it, the team
   * data left to others keep no author; refused while the user is the only owner of an organisation with members.
   */
  async deleteMyAccount(): Promise<void> {
    const { error } = await this.db.rpc("delete_my_account");
    if (error) throw coreError(error);
  }

  /** The signed-in user's personal space, created the first time. Returns its id. */
  async ensurePersonalOrg(name: string = it.personalOrg): Promise<string> {
    return must(await this.db.rpc("ensure_personal_org", { p_name: name })) as string;
  }

  /** A new club with the signed-in user as owner. Returns its id. */
  async createClub(name: string): Promise<string> {
    const n = name.trim();
    if (!n || n.length > 120) throw new Error(it.invalid(it.fields.name, it.rules.tooLong(120)));
    return must(await this.db.rpc("create_org", { p_name: n, p_kind: "club" })) as string;
  }

  /** Organisations the user belongs to. */
  async listOrgs(): Promise<Org[]> {
    const rows = must(await this.db.from("orgs").select("id, name, kind, created_at").order("created_at"));
    return (rows as Rows).map(orgFromRow);
  }

  async renameOrg(id: string, name: string): Promise<void> {
    const n = name.trim();
    if (!n || n.length > 120) throw new Error(it.invalid(it.fields.name, it.rules.tooLong(120)));
    const { error } = await this.db.from("orgs").update({ name: n }).eq("id", id);
    if (error) throw coreError(error);
  }

  /** Memberships of an organisation (staff see all; others only their own). */
  async listMembers(orgId: string): Promise<Member[]> {
    const rows = must(await this.db.from("members").select(MEMBER).eq("org_id", orgId));
    return (rows as Rows).map(memberFromRow);
  }

  /** Rights of the user's organisations, or of one of them (my_entitlements: the database decides). */
  async myEntitlements(orgId?: string): Promise<Entitlement[]> {
    const rows = must(await this.db.rpc("my_entitlements", orgId ? { p_org: orgId } : {}));
    return (rows as Rows).map(entitlementFromRow);
  }

  // ── teams ───────────────────────────────────────────────────────────────

  async listTeams(orgId?: string): Promise<Team[]> {
    let q = this.db.from("teams").select(TEAM);
    if (orgId) q = q.eq("org_id", orgId);
    const rows = must(await q.order("name"));
    return (rows as Rows).map(teamFromRow);
  }

  async createTeam(orgId: string, input: TeamInput): Promise<Team> {
    const t = check(teamInput, input);
    const row = must(
      await this.db
        .from("teams")
        .insert({ org_id: orgId, ...teamRow(t) })
        .select(TEAM)
        .single(),
    );
    return teamFromRow(row as Rows[number]);
  }

  async updateTeam(id: string, input: TeamInput): Promise<Team> {
    const t = check(teamInput, input);
    const row = must(await this.db.from("teams").update(teamRow(t)).eq("id", id).select(TEAM).maybeSingle());
    return teamFromRow(row as Rows[number]);
  }

  async deleteTeam(id: string): Promise<void> {
    const { error } = await this.db.from("teams").delete().eq("id", id);
    if (error) throw coreError(error);
  }

  // ── squad ───────────────────────────────────────────────────────────────

  /** The squad, by shirt number then surname (a player sees only themselves, a guardian their child). */
  async listPlayers(teamId: string): Promise<Player[]> {
    const rows = must(await this.db.from("players").select(PLAYER).eq("team_id", teamId));
    return (rows as Rows)
      .map(playerFromRow)
      .sort((a, b) => (a.number ?? 999) - (b.number ?? 999) || a.lastName.localeCompare(b.lastName, "it"));
  }

  async createPlayer(teamId: string, input: PlayerInput): Promise<Player> {
    const p = check(playerInput, input);
    const row = must(
      await this.db
        .from("players")
        .insert({ team_id: teamId, ...playerRow(p) })
        .select(PLAYER)
        .single(),
    );
    return playerFromRow(row as Rows[number]);
  }

  async updatePlayer(id: string, input: PlayerInput): Promise<Player> {
    const p = check(playerInput, input);
    const row = must(await this.db.from("players").update(playerRow(p)).eq("id", id).select(PLAYER).maybeSingle());
    return playerFromRow(row as Rows[number]);
  }

  async deletePlayer(id: string): Promise<void> {
    const { error } = await this.db.from("players").delete().eq("id", id);
    if (error) throw coreError(error);
  }

  // ── calendar ────────────────────────────────────────────────────────────

  /** Events of a team in [from, to) (ISO date-times), in time order. */
  async listEvents(teamId: string, from?: string, to?: string): Promise<CalendarEvent[]> {
    let q = this.db.from("events").select(EVENT).eq("team_id", teamId);
    if (from) q = q.gte("starts_at", from);
    if (to) q = q.lt("starts_at", to);
    const rows = must(await q.order("starts_at"));
    return (rows as Rows).map(eventFromRow);
  }

  async createEvent(teamId: string, input: EventInput): Promise<CalendarEvent> {
    const e = check(eventInput, input);
    const row = must(
      await this.db
        .from("events")
        .insert({ team_id: teamId, ...eventRow(e) })
        .select(EVENT)
        .single(),
    );
    return eventFromRow(row as Rows[number]);
  }

  async updateEvent(id: string, input: EventInput): Promise<CalendarEvent> {
    const e = check(eventInput, input);
    const row = must(await this.db.from("events").update(eventRow(e)).eq("id", id).select(EVENT).maybeSingle());
    return eventFromRow(row as Rows[number]);
  }

  async deleteEvent(id: string): Promise<void> {
    const { error } = await this.db.from("events").delete().eq("id", id);
    if (error) throw coreError(error);
  }

  // ── attendance and availability ─────────────────────────────────────────

  async listAttendance(eventId: string): Promise<Attendance[]> {
    const rows = must(await this.db.from("attendance").select(ATTENDANCE).eq("event_id", eventId));
    return (rows as Rows).map(attendanceFromRow);
  }

  /** The attendance of many events at once (the squad's attendance % over the season), in chunks. */
  async listAttendanceFor(eventIds: readonly string[]): Promise<Attendance[]> {
    const out: Attendance[] = [];
    for (let i = 0; i < eventIds.length; i += 150) {
      const chunk = eventIds.slice(i, i + 150);
      const rows = must(await this.db.from("attendance").select(ATTENDANCE).in("event_id", chunk));
      out.push(...(rows as Rows).map(attendanceFromRow));
    }
    return out;
  }

  /** Writes the attendance of an event for the given players (others are left as they are). */
  async setAttendance(eventId: string, entries: AttendanceInput[]): Promise<Attendance[]> {
    if (!entries.length) return [];
    const rows = entries.map((e) => {
      const a = check(attendanceInput, e);
      return { event_id: eventId, player_id: a.playerId, status: a.status, rpe: a.rpe, minutes: a.minutes };
    });
    const out = must(
      await this.db.from("attendance").upsert(rows, { onConflict: "event_id,player_id" }).select(ATTENDANCE),
    );
    return (out as Rows).map(attendanceFromRow);
  }

  async clearAttendance(eventId: string, playerId: string): Promise<void> {
    const { error } = await this.db.from("attendance").delete().eq("event_id", eventId).eq("player_id", playerId);
    if (error) throw coreError(error);
  }

  /** Availability records of the given players (injuries, suspensions…), newest first. */
  async listAvailability(playerIds: string[]): Promise<Availability[]> {
    if (!playerIds.length) return [];
    const rows = must(
      await this.db
        .from("availability")
        .select(AVAILABILITY)
        .in("player_id", playerIds)
        .order("from_date", { ascending: false }),
    );
    return (rows as Rows).map(availabilityFromRow);
  }

  async addAvailability(input: AvailabilityInput): Promise<Availability> {
    const a = check(availabilityInput, input);
    const row = must(
      await this.db
        .from("availability")
        .insert({
          player_id: a.playerId,
          status: a.status,
          from_date: a.fromDate,
          to_date: a.toDate,
          matches: a.matches,
          note: a.note,
        })
        .select(AVAILABILITY)
        .single(),
    );
    return availabilityFromRow(row as Rows[number]);
  }

  /** Closes an open record (e.g. back from injury) on `toDate`. */
  async endAvailability(id: string, toDate: string): Promise<void> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(toDate)) throw new Error(it.invalid(it.fields.toDate, it.rules.date));
    const { error } = await this.db.from("availability").update({ to_date: toDate }).eq("id", id);
    if (error) throw coreError(error);
  }

  async deleteAvailability(id: string): Promise<void> {
    const { error } = await this.db.from("availability").delete().eq("id", id);
    if (error) throw coreError(error);
  }

  // ── Train: sessions ─────────────────────────────────────────────────────

  /** Train's part of the given training events (staff only; others get nothing). */
  async listSessions(eventIds: string[]): Promise<TrainSession[]> {
    if (!eventIds.length) return [];
    const rows = must(await this.db.from("sessions").select(SESSION).in("event_id", eventIds));
    return (rows as Rows).map(sessionFromRow);
  }

  /**
   * Creates or replaces Train's part of a training event (needs the `train` right). `expected` is the version read
   * (C2): another one in the database is a `ConflictError`, never a silent overwrite.
   */
  async saveSession(eventId: string, input: SessionInput, expected?: Expected): Promise<TrainSession> {
    const s = check(sessionInput, input);
    const fields = { md: s.md, planned_rpe: s.plannedRpe, focus: s.focus, doc: s.doc };
    if (expected === undefined) {
      const row = must(
        await this.db
          .from("sessions")
          .upsert({ event_id: eventId, ...fields }, { onConflict: "event_id" })
          .select(SESSION)
          .single(),
      );
      return sessionFromRow(row as Rows[number]);
    }
    if (expected === null) {
      const r = await this.db
        .from("sessions")
        .insert({ event_id: eventId, ...fields })
        .select(SESSION)
        .single();
      if (r.error?.code === "23505") throw new ConflictError(it.errors.conflict);
      return sessionFromRow(must(r) as Rows[number]);
    }
    const rows = must(
      await this.db.from("sessions").update(fields).eq("event_id", eventId).eq("version", expected).select(SESSION),
    ) as Rows;
    if (!rows.length) await this.noRowUpdated("sessions", "event_id", eventId, expected);
    return sessionFromRow(rows[0]!);
  }

  /**
   * An update filtered on the version touched nothing: someone saved in between (or deleted the row), unless the row
   * is still at that version, which means the policies refused the write.
   */
  private async noRowUpdated(
    table: string,
    key: string,
    id: string,
    expected: number,
    more: Record<string, string> = {},
  ): Promise<never> {
    let q = this.db.from(table).select("version").eq(key, id);
    for (const [k, v] of Object.entries(more)) q = q.eq(k, v);
    const row = maybe(await q.maybeSingle()) as { version: number } | null;
    if (row && row.version === expected) throw new Error(it.errors.forbidden);
    throw new ConflictError(it.errors.conflict);
  }

  /** How the exercises of a held session went; the session's other fields stay. */
  async saveSessionOutcome(eventId: string, outcome: SessionOutcome): Promise<void> {
    const clean = readOutcome(outcome);
    must(
      await this.db
        .from("sessions")
        .update({ outcome: hasOutcome(clean) ? clean : null })
        .eq("event_id", eventId)
        .select("event_id"),
    );
  }

  /** Uses of the organisation's library exercises, from the sessions held. */
  async drillUsage(orgId: string): Promise<DrillUsage[]> {
    const rows = must(await this.db.rpc("drill_usage", { p_org: orgId })) as {
      drill_id: string;
      uses: number;
      last_used: string | null;
      rating: string | null;
    }[];
    return rows.map((r) => ({
      drillId: r.drill_id,
      uses: r.uses,
      lastUsed: r.last_used,
      rating: r.rating === "good" || r.rating === "review" ? r.rating : null,
    }));
  }

  async deleteSession(eventId: string): Promise<void> {
    const { error } = await this.db.from("sessions").delete().eq("event_id", eventId);
    if (error) throw coreError(error);
  }

  // ── Train: consents and wellness (F3) ───────────────────────────────────

  /** Consents of the team's players (active and revoked), for the staff who sees wellness. */
  async listConsents(playerIds: string[]): Promise<Consent[]> {
    if (!playerIds.length) return [];
    const rows = must(
      await this.db
        .from("consents")
        .select(CONSENT)
        .in("player_id", playerIds)
        .order("granted_at", { ascending: true }),
    );
    return (rows as Rows).map(consentFromRow);
  }

  /**
   * Records a consent: `staff` = collected on paper by the staff (who and when are saved by the
   * database); `player`/`guardian` = given in the app by the player or the parent.
   */
  async grantConsent(
    playerId: string,
    kind: ConsentKind,
    grantedAs: Consent["grantedAs"],
    policyVersion: string,
  ): Promise<Consent> {
    const row = must(
      await this.db
        .from("consents")
        .insert({ player_id: playerId, kind, granted_as: grantedAs, policy_version: policyVersion })
        .select(CONSENT)
        .single(),
    );
    return consentFromRow(row as Rows[number]);
  }

  /** Revokes a consent: from now the staff no longer sees the data it covered. */
  async revokeConsent(id: string): Promise<void> {
    const { error } = await this.db.from("consents").update({ revoked_at: new Date().toISOString() }).eq("id", id);
    if (error) throw coreError(error);
  }

  /** Wellness of the players between two days (inclusive), only where visible (consent). */
  async listWellness(playerIds: string[], from: string, to: string): Promise<Wellness[]> {
    if (!playerIds.length) return [];
    const rows = must(
      await this.db
        .from("wellness")
        .select(WELLNESS)
        .in("player_id", playerIds)
        .gte("day", from)
        .lte("day", to)
        .order("day", { ascending: true }),
    );
    return (rows as Rows).map(wellnessFromRow);
  }

  /** Wellness entered by the staff for a player (needs the consent and the `train` right). */
  async saveWellness(input: WellnessInput): Promise<Wellness> {
    const w = check(wellnessInput, input);
    const row = must(
      await this.db
        .from("wellness")
        .upsert(
          {
            player_id: w.playerId,
            day: w.day,
            sleep: w.sleep,
            stress: w.stress,
            fatigue: w.fatigue,
            soreness: w.soreness,
            note: w.note,
            source: "staff",
          },
          { onConflict: "player_id,day" },
        )
        .select(WELLNESS)
        .single(),
    );
    return wellnessFromRow(row as Rows[number]);
  }

  async deleteWellness(playerId: string, day: string): Promise<void> {
    const { error } = await this.db.from("wellness").delete().eq("player_id", playerId).eq("day", day);
    if (error) throw coreError(error);
  }

  // ── Library of exercises ────────────────────────────────────────────────

  async listDrills(orgId: string): Promise<Drill[]> {
    const rows = must(
      await this.db.from("drills").select(DRILL).eq("org_id", orgId).order("name", { ascending: true }),
    );
    return (rows as Rows).map(drillFromRow);
  }

  /** Adds an exercise to the library, or changes it (`id`): the database raises its version. */
  async saveDrill(orgId: string, input: DrillInput, id?: string): Promise<Drill> {
    const d = check(drillInput, input);
    const values = {
      name: d.name,
      category: d.category,
      phase: d.phase,
      minutes: d.minutes,
      exercise: d.exercise,
      board: d.board,
    };
    const q = id
      ? this.db.from("drills").update(values).eq("id", id)
      : this.db.from("drills").insert({ org_id: orgId, ...values });
    return drillFromRow(must(await q.select(DRILL).single()) as Rows[number]);
  }

  async deleteDrill(id: string): Promise<void> {
    const { error } = await this.db.from("drills").delete().eq("id", id);
    if (error) throw coreError(error);
  }

  // ── Parity with TrainMind: method of the team, week plan and review ──────

  /** The team's method, completed with the defaults (also when nothing is stored yet). */
  async getTrainProfile(teamId: string): Promise<TrainProfile> {
    const row = maybe(await this.db.from("train_profiles").select("profile").eq("team_id", teamId).maybeSingle()) as {
      profile: unknown;
    } | null;
    return readProfile(row?.profile);
  }

  async saveTrainProfile(teamId: string, profile: TrainProfile): Promise<TrainProfile> {
    const clean = readProfile(profile);
    must(await this.db.from("train_profiles").upsert({ team_id: teamId, profile: clean }).select("team_id"));
    return clean;
  }

  /** Weeks with a plan or a review between two Mondays (included), oldest first. */
  async listTrainWeeks(teamId: string, from: string, to: string): Promise<TrainWeek[]> {
    const rows = must(
      await this.db
        .from("train_weeks")
        .select("team_id, week_start, plan, review, version")
        .eq("team_id", teamId)
        .gte("week_start", from)
        .lte("week_start", to)
        .order("week_start", { ascending: true }),
    ) as { team_id: string; week_start: string; plan: unknown; review: unknown; version: number }[];
    return rows.map((r) => ({
      teamId: r.team_id,
      weekStart: r.week_start,
      plan: readWeekPlan(r.plan),
      review: readReview(r.review),
      version: r.version,
    }));
  }

  /**
   * Changes the plan and/or the review of a week (null review = removed). With `expected` (C2) only the parts given
   * are written, on the version read; another version is a `ConflictError`.
   */
  async saveTrainWeek(
    teamId: string,
    weekStart: string,
    change: { plan?: WeekPlan; review?: MatchReview | null },
    expected?: Expected,
  ): Promise<TrainWeek> {
    if (expected === undefined) {
      const [old] = await this.listTrainWeeks(teamId, weekStart, weekStart);
      const plan = readWeekPlan(change.plan ?? old?.plan);
      const review = change.review === undefined ? (old?.review ?? null) : readReview(change.review);
      const rows = must(
        await this.db
          .from("train_weeks")
          .upsert({ team_id: teamId, week_start: weekStart, plan, review })
          .select("version"),
      ) as { version: number }[];
      return { teamId, weekStart, plan, review, ...(rows[0] ? { version: rows[0].version } : {}) };
    }
    const parts = {
      ...(change.plan ? { plan: readWeekPlan(change.plan) } : {}),
      ...(change.review !== undefined ? { review: change.review && readReview(change.review) } : {}),
    };
    const WEEK = "team_id, week_start, plan, review, version";
    const toWeek = (r: Rows[number]): TrainWeek => ({
      teamId,
      weekStart,
      plan: readWeekPlan(r.plan),
      review: readReview(r.review),
      version: r.version as number,
    });
    if (expected === null) {
      const r = await this.db
        .from("train_weeks")
        .insert({ team_id: teamId, week_start: weekStart, plan: readWeekPlan(change.plan), review: null, ...parts })
        .select(WEEK)
        .single();
      if (r.error?.code === "23505") throw new ConflictError(it.errors.conflict);
      return toWeek(must(r) as Rows[number]);
    }
    const rows = must(
      await this.db
        .from("train_weeks")
        .update(parts)
        .eq("team_id", teamId)
        .eq("week_start", weekStart)
        .eq("version", expected)
        .select(WEEK),
    ) as Rows;
    if (!rows.length) await this.noRowUpdated("train_weeks", "team_id", teamId, expected, { week_start: weekStart });
    return toWeek(rows[0]!);
  }

  // ── Match → Train link ──────────────────────────────────────────────────

  /** The team's analysed matches with their findings, most recent first. */
  async listMatchAnalyses(teamId: string, limit = 12): Promise<MatchAnalysis[]> {
    const rows = must(
      await this.db
        .from("match_analyses")
        .select(
          "id, team_id, event_id, opponent, played_on, competition, score_for, score_against, analyzed_minutes, sent_at, match_findings(principle_id, outcome, clip_count)",
        )
        .eq("team_id", teamId)
        .order("played_on", { ascending: false })
        .limit(limit),
    ) as Rows;
    return rows.map((r) => ({
      id: r.id as string,
      teamId: r.team_id as string,
      eventId: (r.event_id as string | null) ?? null,
      opponent: r.opponent as string,
      playedOn: r.played_on as string,
      competition: (r.competition as string | null) ?? null,
      scoreFor: (r.score_for as number | null) ?? null,
      scoreAgainst: (r.score_against as number | null) ?? null,
      analyzedMinutes: r.analyzed_minutes as number,
      sentAt: r.sent_at as string,
      findings: ((r.match_findings as Rows | null) ?? []).map((f) => ({
        principleId: f.principle_id as string,
        outcome: f.outcome as "positive" | "negative" | "neutral",
        clipCount: f.clip_count as number,
      })),
    }));
  }

  /** Sends (or replaces, same `client_id`) the summary of a match: what Trama Match does when linked. */
  async submitMatchAnalysis(payload: MatchAnalysisPayload): Promise<SubmitResult> {
    const parsed = matchAnalysisSchema.safeParse(payload);
    if (!parsed.success) throw new Error(it.errors.badAnalysis);
    return must(await this.db.rpc("submit_match_analysis", { p_payload: parsed.data })) as SubmitResult;
  }

  async deleteMatchAnalysis(id: string): Promise<void> {
    const { error } = await this.db.from("match_analyses").delete().eq("id", id);
    if (error) throw coreError(error);
  }

  /** Guests of these sessions (TrainMind's `ospiti`). */
  async listGuests(eventIds: string[]): Promise<SessionGuest[]> {
    if (!eventIds.length) return [];
    const rows = must(
      await this.db
        .from("session_guests")
        .select("id, event_id, name, positions")
        .in("event_id", eventIds)
        .order("created_at", { ascending: true }),
    ) as { id: string; event_id: string; name: string; positions: string[] }[];
    return rows.map((r) => ({ id: r.id, eventId: r.event_id, name: r.name, positions: r.positions ?? [] }));
  }

  async addGuest(eventId: string, guest: { name: string; positions: string[] }): Promise<SessionGuest> {
    const name = guest.name.trim().slice(0, 80);
    if (!name) throw new Error(it.errors.guestName);
    const row = must(
      await this.db
        .from("session_guests")
        .insert({ event_id: eventId, name, positions: guest.positions.slice(0, 3) })
        .select("id, event_id, name, positions")
        .single(),
    ) as { id: string; event_id: string; name: string; positions: string[] };
    return { id: row.id, eventId: row.event_id, name: row.name, positions: row.positions ?? [] };
  }

  async removeGuest(id: string): Promise<void> {
    const { error } = await this.db.from("session_guests").delete().eq("id", id);
    if (error) throw coreError(error);
  }

  /** The team's league table, or null when none was entered. */
  async getStandings(teamId: string): Promise<Standings | null> {
    const row = maybe(await this.db.from("standings").select("data").eq("team_id", teamId).maybeSingle()) as {
      data: unknown;
    } | null;
    return row ? readStandings(row.data) : null;
  }

  async saveStandings(teamId: string, standings: Standings): Promise<Standings> {
    const clean = readStandings(standings);
    must(await this.db.from("standings").upsert({ team_id: teamId, data: clean }).select("team_id"));
    return clean;
  }

  /** The assistant's conversation of this user on the team (empty when none). */
  async getChat(teamId: string): Promise<ChatMessage[]> {
    const row = maybe(await this.db.from("train_chats").select("messages").eq("team_id", teamId).maybeSingle()) as {
      messages: unknown;
    } | null;
    return cleanChat(row?.messages);
  }

  async saveChat(teamId: string, messages: ChatMessage[]): Promise<void> {
    must(
      await this.db
        .from("train_chats")
        .upsert({ team_id: teamId, messages: cleanChat(messages) }, { onConflict: "team_id,user_id" })
        .select("team_id"),
    );
  }

  /** The team's saved models of a week, by name. */
  async listWeekModels(teamId: string): Promise<WeekModel[]> {
    const rows = must(
      await this.db
        .from("week_models")
        .select("id, team_id, name, sessions, updated_at")
        .eq("team_id", teamId)
        .order("name"),
    ) as { id: string; team_id: string; name: string; sessions: unknown; updated_at: string }[];
    return rows.map((r) => ({
      id: r.id,
      teamId: r.team_id,
      name: r.name,
      sessions: readModelSessions(r.sessions),
      updatedAt: r.updated_at,
    }));
  }

  /** Saves a model (a new one without `id`, or replaces the sessions and name of an existing one). */
  async saveWeekModel(teamId: string, name: string, sessions: WeekModelSession[], id?: string): Promise<WeekModel> {
    const clean = { name: name.trim().slice(0, 80), sessions: readModelSessions(sessions) };
    const q = id
      ? this.db.from("week_models").update(clean).eq("id", id)
      : this.db.from("week_models").insert({ team_id: teamId, ...clean });
    const rows = must(await q.select("id, team_id, name, sessions, updated_at")) as {
      id: string;
      team_id: string;
      name: string;
      sessions: unknown;
      updated_at: string;
    }[];
    const r = rows[0];
    if (!r) throw new Error(it.errors.notFound);
    return {
      id: r.id,
      teamId: r.team_id,
      name: r.name,
      sessions: readModelSessions(r.sessions),
      updatedAt: r.updated_at,
    };
  }

  async deleteWeekModel(id: string): Promise<void> {
    const { error } = await this.db.from("week_models").delete().eq("id", id);
    if (error) throw coreError(error);
  }

  /** «Da fare» of the team: written tasks and what the staff did with the automatic items. */
  async listTodos(teamId: string): Promise<TeamTodo[]> {
    const rows = must(
      await this.db.from("team_todos").select(TODO_COLUMNS).eq("team_id", teamId).order("updated_at"),
    ) as TodoRow[];
    return rows.map(todoFromRow);
  }

  /**
   * Saves a todo: by `id` (a written task), else by `key` (an automatic item: one row per key, upserted),
   * else a new written task.
   */
  async saveTodo(teamId: string, input: TeamTodoInput, id?: string): Promise<TeamTodo> {
    const c = cleanTodo(input);
    const q = id
      ? this.db.from("team_todos").update(c).eq("id", id)
      : c.key
        ? this.db.from("team_todos").upsert({ team_id: teamId, ...c }, { onConflict: "team_id,key" })
        : this.db.from("team_todos").insert({ team_id: teamId, ...c });
    const r = (must(await q.select(TODO_COLUMNS)) as TodoRow[])[0];
    if (!r) throw new Error(it.errors.notFound);
    return todoFromRow(r);
  }

  async deleteTodo(id: string): Promise<void> {
    const { error } = await this.db.from("team_todos").delete().eq("id", id);
    if (error) throw coreError(error);
  }

  /** The person's saved conversations with the assistant for this team, newest first. */
  async listChatThreads(teamId: string): Promise<ChatThreadSummary[]> {
    const rows = must(
      await this.db
        .from("train_chat_threads")
        .select("id, title, updated_at")
        .eq("team_id", teamId)
        .order("updated_at", { ascending: false })
        .limit(MAX_CHAT_THREADS),
    ) as { id: string; title: string; updated_at: string }[];
    return rows.map((r) => ({ id: r.id, title: r.title, updatedAt: r.updated_at }));
  }

  async getChatThread(id: string): Promise<ChatThread | null> {
    const r = maybe(
      await this.db.from("train_chat_threads").select("id, title, updated_at, messages").eq("id", id).maybeSingle(),
    ) as { id: string; title: string; updated_at: string; messages: unknown } | null;
    return r ? { id: r.id, title: r.title, updatedAt: r.updated_at, messages: cleanChat(r.messages) } : null;
  }

  /** Saves a conversation (a new one without `id`); the title is its first question. */
  async saveChatThread(teamId: string, messages: ChatMessage[], id?: string): Promise<ChatThreadSummary> {
    const clean = cleanChat(messages);
    const q = id
      ? this.db.from("train_chat_threads").update({ messages: clean }).eq("id", id)
      : this.db.from("train_chat_threads").insert({ team_id: teamId, title: chatTitle(clean), messages: clean });
    const rows = must(await q.select("id, title, updated_at")) as { id: string; title: string; updated_at: string }[];
    const r = rows[0];
    if (!r) throw new Error(it.errors.notFound);
    return { id: r.id, title: r.title, updatedAt: r.updated_at };
  }

  async deleteChatThread(id: string): Promise<void> {
    const { error } = await this.db.from("train_chat_threads").delete().eq("id", id);
    if (error) throw coreError(error);
  }

  // ── Train F1: game model, season, cycles ───────────────────────────────

  async listPrinciples(orgId: string): Promise<Principle[]> {
    const rows = must(
      await this.db
        .from("principles")
        .select(PRINCIPLE)
        .eq("org_id", orgId)
        .order("phase", { ascending: true })
        .order("sort", { ascending: true }),
    );
    return (rows as Rows).map(principleFromRow);
  }

  async savePrinciple(orgId: string, input: PrincipleInput, id?: string): Promise<Principle> {
    const p = check(principleInput, input);
    const values = { phase: p.phase, name: p.name, parent_id: p.parentId, description: p.description, sort: p.sort };
    const q = id
      ? this.db.from("principles").update(values).eq("id", id)
      : this.db.from("principles").insert({ org_id: orgId, ...values });
    return principleFromRow(must(await q.select(PRINCIPLE).single()) as Rows[number]);
  }

  async deletePrinciple(id: string): Promise<void> {
    const { error } = await this.db.from("principles").delete().eq("id", id);
    if (error) throw coreError(error);
  }

  /** Seasons of a team with their cycles and highlighted principles, in date order. */
  async listSeasons(teamId: string): Promise<Season[]> {
    const rows = must(
      await this.db.from("seasons").select(SEASON).eq("team_id", teamId).order("starts_on", { ascending: true }),
    );
    return (rows as Rows).map(seasonFromRow);
  }

  async saveSeason(teamId: string, input: SeasonInput, id?: string): Promise<Season> {
    const v = check(seasonInput, input);
    const values = { name: v.name, starts_on: v.startsOn, ends_on: v.endsOn };
    const q = id
      ? this.db.from("seasons").update(values).eq("id", id)
      : this.db.from("seasons").insert({ team_id: teamId, ...values });
    return seasonFromRow(must(await q.select(SEASON).single()) as Rows[number]);
  }

  async deleteSeason(id: string): Promise<void> {
    const { error } = await this.db.from("seasons").delete().eq("id", id);
    if (error) throw coreError(error);
  }

  /** Creates or changes a cycle and replaces its highlighted principles. */
  async saveCycle(seasonId: string, input: CycleInput, id?: string): Promise<Cycle> {
    const c = check(cycleInput, input);
    const values = { name: c.name, starts_on: c.startsOn, ends_on: c.endsOn, goals: c.goals };
    const q = id
      ? this.db.from("cycles").update(values).eq("id", id)
      : this.db.from("cycles").insert({ season_id: seasonId, ...values });
    const row = must(await q.select("id").single()) as { id: string };
    const del = await this.db.from("cycle_principles").delete().eq("cycle_id", row.id);
    if (del.error) throw coreError(del.error);
    if (c.principles.length) {
      const ins = await this.db
        .from("cycle_principles")
        .insert(c.principles.map((p) => ({ cycle_id: row.id, principle_id: p.principleId, weight: p.weight })));
      if (ins.error) throw coreError(ins.error);
    }
    return cycleFromRow(must(await this.db.from("cycles").select(CYCLE).eq("id", row.id).single()) as Rows[number]);
  }

  async deleteCycle(id: string): Promise<void> {
    const { error } = await this.db.from("cycles").delete().eq("id", id);
    if (error) throw coreError(error);
  }

  /** Replaces the tags of a library exercise (F2). */
  async saveDrillTags(drillId: string, input: DrillTagsInput): Promise<void> {
    const t = check(drillTagsInput, input);
    const meta = await this.db.from("drill_meta").upsert(
      {
        drill_id: drillId,
        objective: t.objective,
        load_level: t.loadLevel,
        players_min: t.playersMin,
        players_max: t.playersMax,
        md_days: t.mdDays,
        categories: t.categories,
      },
      { onConflict: "drill_id" },
    );
    if (meta.error) throw coreError(meta.error);
    const del = await this.db.from("drill_principles").delete().eq("drill_id", drillId);
    if (del.error) throw coreError(del.error);
    if (t.principleIds.length) {
      const ins = await this.db
        .from("drill_principles")
        .insert(t.principleIds.map((principle_id) => ({ drill_id: drillId, principle_id })));
      if (ins.error) throw coreError(ins.error);
    }
  }

  // ── Trama Squad base ───────────────────────────────────────────────────

  async listCallups(eventIds: string[]): Promise<Callup[]> {
    if (!eventIds.length) return [];
    const rows = must(await this.db.from("callups").select(CALLUP).in("event_id", eventIds));
    return (rows as Rows).map(callupFromRow);
  }

  /** Sets the call-up of a match: the players listed are called (response and note), the others are removed. */
  async setCallups(eventId: string, input: CallupInput[]): Promise<Callup[]> {
    const list = input.map((c) => check(callupInput, c));
    const keep = list.map((c) => c.playerId);
    const old = (await this.listCallups([eventId])).filter((c) => !keep.includes(c.playerId));
    if (old.length) {
      const del = await this.db
        .from("callups")
        .delete()
        .eq("event_id", eventId)
        .in(
          "player_id",
          old.map((c) => c.playerId),
        );
      if (del.error) throw coreError(del.error);
    }
    if (!list.length) return [];
    const rows = must(
      await this.db
        .from("callups")
        .upsert(
          list.map((c) => ({ event_id: eventId, player_id: c.playerId, response: c.response, note: c.note })),
          { onConflict: "event_id,player_id" },
        )
        .select(CALLUP),
    );
    return (rows as Rows).map(callupFromRow);
  }

  async getLineup(eventId: string): Promise<LineupDoc | null> {
    const { data, error } = await this.db.from("lineups").select("doc").eq("event_id", eventId).maybeSingle();
    if (error) throw coreError(error);
    return ((data as { doc?: LineupDoc } | null)?.doc ?? null) as LineupDoc | null;
  }

  async saveLineup(eventId: string, input: LineupInput): Promise<void> {
    const doc = check(lineupInput, input);
    const { error } = await this.db.from("lineups").upsert({ event_id: eventId, doc }, { onConflict: "event_id" });
    if (error) throw coreError(error);
  }

  /** The match plan, or null when none was written. */
  async getMatchPlan(eventId: string): Promise<MatchPlan | null> {
    const row = maybe(await this.db.from("match_plans").select("doc").eq("event_id", eventId).maybeSingle()) as {
      doc: unknown;
    } | null;
    return row ? readMatchPlan(row.doc) : null;
  }

  /** The match plan with its version (C2), for who edits it; null when none was written. */
  async loadMatchPlan(eventId: string): Promise<{ plan: MatchPlan; version: number } | null> {
    const row = maybe(
      await this.db.from("match_plans").select("doc, version").eq("event_id", eventId).maybeSingle(),
    ) as { doc: unknown; version: number } | null;
    return row ? { plan: readMatchPlan(row.doc), version: row.version } : null;
  }

  /** Writes the match plan on the version read (C2: another one is a `ConflictError`); returns the new version. */
  async saveMatchPlan(
    eventId: string,
    plan: MatchPlan,
    expected?: Expected,
  ): Promise<{ plan: MatchPlan; version: number }> {
    const doc = readMatchPlan(plan);
    const r =
      expected === undefined
        ? await this.db
            .from("match_plans")
            .upsert({ event_id: eventId, doc }, { onConflict: "event_id" })
            .select("version")
        : expected === null
          ? await this.db.from("match_plans").insert({ event_id: eventId, doc }).select("version")
          : await this.db
              .from("match_plans")
              .update({ doc })
              .eq("event_id", eventId)
              .eq("version", expected)
              .select("version");
    if (r.error) {
      if (r.error.code === "23505") throw new ConflictError(it.errors.conflict);
      if (/match_plans_doc_check|value too long|pg_column_size/.test(r.error.message))
        throw new Error(it.errors.planTooLarge);
      throw coreError(r.error);
    }
    const rows = (r.data ?? []) as { version: number }[];
    if (!rows.length && typeof expected === "number")
      await this.noRowUpdated("match_plans", "event_id", eventId, expected);
    return { plan: doc, version: rows[0]?.version ?? 1 };
  }

  async listMatchPlayers(eventIds: string[]): Promise<MatchPlayer[]> {
    if (!eventIds.length) return [];
    const rows = must(await this.db.from("match_players").select(MATCH_PLAYER).in("event_id", eventIds));
    return (rows as Rows).map(matchPlayerFromRow);
  }

  /** Replaces the players' figures of a match (rows with all zeros are not kept). */
  async setMatchPlayers(eventId: string, input: MatchPlayerInput[]): Promise<void> {
    const list = input.map((x) => check(matchPlayerInput, x));
    const del = await this.db.from("match_players").delete().eq("event_id", eventId);
    if (del.error) throw coreError(del.error);
    const rows = list
      .filter((x) => x.goals || x.assists || x.yellow || x.red)
      .map((x) => ({
        event_id: eventId,
        player_id: x.playerId,
        goals: x.goals,
        assists: x.assists,
        yellow: x.yellow,
        red: x.red,
      }));
    if (rows.length) {
      const ins = await this.db.from("match_players").insert(rows);
      if (ins.error) throw coreError(ins.error);
    }
  }

  /** Season statistics of the team (F3, docs/SQUAD_BASE.md §4.3), from the database's `season_stats`. */
  async seasonStats(teamId: string, from: string, to: string, competition: string | null = null): Promise<SeasonStats> {
    return must(
      await this.db.rpc("season_stats", { p_team: teamId, p_from: from, p_to: to, p_competition: competition }),
    ) as SeasonStats;
  }

  async getDisciplineRule(teamId: string): Promise<DisciplineRuleRow> {
    const { data, error } = await this.db
      .from("discipline_rules")
      .select("yellow_limit, red_matches")
      .eq("team_id", teamId)
      .maybeSingle();
    if (error) throw coreError(error);
    const r = data as { yellow_limit: number; red_matches: number } | null;
    return { yellowLimit: r?.yellow_limit ?? 5, redMatches: r?.red_matches ?? 1 };
  }

  async saveDisciplineRule(teamId: string, input: DisciplineInput): Promise<void> {
    const r = check(disciplineInput, input);
    const { error } = await this.db
      .from("discipline_rules")
      .upsert({ team_id: teamId, yellow_limit: r.yellowLimit, red_matches: r.redMatches }, { onConflict: "team_id" });
    if (error) throw coreError(error);
  }

  // ── Train F9 and F4 ─────────────────────────────────────────────────────

  async listRatings(eventIds: string[]): Promise<SessionRating[]> {
    if (!eventIds.length) return [];
    const rows = must(await this.db.from("session_ratings").select(RATING).in("event_id", eventIds));
    return (rows as Rows).map(ratingFromRow);
  }

  /** The signed-in rater's quick rating of a player in a session; null removes it. */
  async rate(
    eventId: string,
    playerId: string,
    value: 1 | 2 | 3 | null,
    principleId: string | null = null,
  ): Promise<void> {
    const me = (await this.db.auth.getUser()).data.user?.id;
    if (!me) throw new Error(it.errors.signIn);
    if (value === null) {
      const { error } = await this.db
        .from("session_ratings")
        .delete()
        .eq("event_id", eventId)
        .eq("player_id", playerId)
        .eq("rater", me);
      if (error) throw coreError(error);
      return;
    }
    const { error } = await this.db
      .from("session_ratings")
      .upsert(
        { event_id: eventId, player_id: playerId, rater: me, value, principle_id: principleId },
        { onConflict: "event_id,player_id,rater" },
      );
    if (error) throw coreError(error);
  }

  async listTemplates(orgId: string): Promise<EvaluationTemplate[]> {
    const rows = must(
      await this.db.from("evaluation_templates").select("id, org_id, name, criteria").eq("org_id", orgId),
    );
    return (rows as Rows).map(templateFromRow);
  }

  async saveTemplate(orgId: string, input: TemplateInput, id?: string): Promise<EvaluationTemplate> {
    const t = check(templateInput, input);
    const q = id
      ? this.db.from("evaluation_templates").update(t).eq("id", id)
      : this.db.from("evaluation_templates").insert({ org_id: orgId, ...t });
    return templateFromRow(must(await q.select("id, org_id, name, criteria").single()) as Rows[number]);
  }

  async listEvaluations(playerId: string): Promise<Evaluation[]> {
    const rows = must(
      await this.db
        .from("evaluations")
        .select(EVALUATION)
        .eq("player_id", playerId)
        .order("evaluated_on", { ascending: true }),
    );
    return (rows as Rows).map(evaluationFromRow);
  }

  async saveEvaluation(input: EvaluationInput, id?: string): Promise<Evaluation> {
    const e = check(evaluationInput, input);
    const values = {
      player_id: e.playerId,
      template_id: e.templateId,
      template_snapshot: e.criteria,
      evaluated_on: e.evaluatedOn,
      scores: e.scores,
      note: e.note,
      shared_with_player: e.shared,
    };
    const q = id ? this.db.from("evaluations").update(values).eq("id", id) : this.db.from("evaluations").insert(values);
    return evaluationFromRow(must(await q.select(EVALUATION).single()) as Rows[number]);
  }

  async deleteEvaluation(id: string): Promise<void> {
    const { error } = await this.db.from("evaluations").delete().eq("id", id);
    if (error) throw coreError(error);
  }

  // ── Train F6: field mode ────────────────────────────────────────────────

  /** Sends the queued actions of the field mode; each comes back applied, duplicate or rejected (with the reason). */
  async applyFieldOps(ops: FieldOp[]): Promise<FieldOpResult[]> {
    if (!ops.length) return [];
    const { data, error } = await this.db.rpc("apply_field_ops", { p_ops: ops });
    if (error) throw coreError(error);
    return (data as FieldOpResult[]) ?? [];
  }

  async listTimers(eventId: string): Promise<SessionTimer[]> {
    const rows = must(
      await this.db
        .from("session_timers")
        .select("event_id, item_id, group_id, actual_seconds")
        .eq("event_id", eventId),
    );
    return (rows as Rows).map((r) => ({
      eventId: r.event_id as string,
      itemId: r.item_id as string,
      groupId: r.group_id as string,
      seconds: r.actual_seconds as number,
    }));
  }

  // ── Train F5: shared links ──────────────────────────────────────────────

  /** A read-only link: the session (for one group or all) or the week for the sporting director. */
  async createShare(kind: "session" | "week", targetId: string, ref: string | null = null, days = 30): Promise<string> {
    const { data, error } = await this.db.rpc("create_share", {
      p_kind: kind,
      p_target: targetId,
      p_ref: ref,
      p_days: days,
    });
    if (error) throw coreError(error);
    return data as string;
  }

  async revokeShare(slug: string): Promise<void> {
    const { error } = await this.db.rpc("revoke_share", { p_slug: slug });
    if (error) throw coreError(error);
  }

  async listShares(orgId: string): Promise<ShareLink[]> {
    const rows = must(
      await this.db
        .from("share_links")
        .select("slug, kind, target_id, target_ref, expires_at, revoked_at")
        .eq("org_id", orgId)
        .order("created_at", { ascending: false }),
    );
    return (rows as Rows).map((r) => ({
      slug: r.slug as string,
      kind: r.kind as ShareLink["kind"],
      targetId: r.target_id as string,
      targetRef: (r.target_ref as string | null) ?? null,
      expiresAt: r.expires_at as string,
      revokedAt: (r.revoked_at as string | null) ?? null,
    }));
  }

  /** What a link shows, also without an account; null if it does not exist, is expired or revoked. */
  async getShared(slug: string): Promise<SharedSession | SharedWeek | null> {
    const { data, error } = await this.db.rpc("get_shared", { p_slug: slug });
    if (error) throw coreError(error);
    return (data as SharedSession | SharedWeek | null) ?? null;
  }

  // ── F11: staff ──────────────────────────────────────────────────────────

  /** An invitation link to join the team with a role and a staff function (owner or coach of the team). */
  async createInvite(
    teamId: string,
    role: "coach" | "staff" | "viewer",
    staffFunction: StaffFunction | null,
  ): Promise<string> {
    const { data, error } = await this.db.rpc("create_invite", {
      p_team: teamId,
      p_role: role,
      p_function: staffFunction,
    });
    if (error) throw coreError(error);
    return data as string;
  }

  async revokeInvite(slug: string): Promise<void> {
    const { error } = await this.db.rpc("revoke_invite", { p_slug: slug });
    if (error) throw coreError(error);
  }

  /** Staff seats of the team (F11): used, open invitations included, and the plan's limit (null = no limit). */
  async teamStaffSeats(teamId: string): Promise<{ used: number; seats: number | null }> {
    const { data, error } = await this.db.rpc("team_staff_seats", { p_team: teamId });
    if (error) throw coreError(error);
    const row = (data as { used: number; seats: number | null }[] | null)?.[0];
    return { used: row?.used ?? 0, seats: row?.seats ?? null };
  }

  async inviteInfo(slug: string): Promise<InviteInfo | null> {
    const { data, error } = await this.db.rpc("invite_info", { p_slug: slug });
    if (error) throw coreError(error);
    return (data as InviteInfo | null) ?? null;
  }

  /** The signed-in user joins the team of the invitation; returns the team id. */
  async acceptInvite(slug: string): Promise<string> {
    const { data, error } = await this.db.rpc("accept_invite", { p_slug: slug });
    if (error) throw coreError(error);
    return data as string;
  }

  /** Changes the role or function of a member (owner, or coach for the non-owners of their team). */
  async updateMember(
    id: string,
    patch: { role?: "coach" | "staff" | "viewer"; staffFunction?: StaffFunction | null },
  ): Promise<void> {
    const values: Record<string, unknown> = {};
    if (patch.role) values.role = patch.role;
    if (patch.staffFunction !== undefined) values.staff_function = patch.staffFunction;
    const { error } = await this.db.from("members").update(values).eq("id", id);
    if (error) throw coreError(error);
  }

  async removeMember(id: string): Promise<void> {
    const { error } = await this.db.from("members").delete().eq("id", id);
    if (error) throw coreError(error);
  }
}

const TODO_COLUMNS = "id, team_id, key, text, due, snoozed_until, done_at, updated_at";
interface TodoRow {
  id: string;
  team_id: string;
  key: string | null;
  text: string | null;
  due: string | null;
  snoozed_until: string | null;
  done_at: string | null;
  updated_at: string;
}
const todoFromRow = (r: TodoRow): TeamTodo => ({
  id: r.id,
  teamId: r.team_id,
  key: r.key,
  text: r.text,
  due: r.due,
  snoozedUntil: r.snoozed_until,
  doneAt: r.done_at,
  updatedAt: r.updated_at,
});
