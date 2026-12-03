/**
 * The core in memory, for development without an account and for browser tests: same interface,
 * same checks and same ordering as `CoreData` on Supabase. One user, owner of everything (there is
 * no one else to protect from); nothing is kept after the page closes.
 */
import { it } from "./it";
import type { CoreData } from "./supabase";
import { matchAnalysisSchema, type MatchAnalysisPayload, type SubmitResult } from "@trama/contracts";
import { FREE_GRANTS, LIMITS, type Grant } from "@trama/plans";
import {
  readProfile,
  readReview,
  readWeekPlan,
  seasonStats,
  type MatchReview,
  type SeasonStats,
  type TrainProfile,
  type WeekPlan,
} from "@trama/method";
import type {
  TrainWeek,
  MatchAnalysis,
  MatchPlan,
  ChatMessage,
  WeekModel,
  TeamTodo,
  TeamTodoInput,
  WeekModelSession,
  DrillUsage,
  ExerciseRating,
  SessionOutcome,
  ChatThread,
  ChatThreadSummary,
  SessionGuest,
  Standings,
  Attendance,
  Availability,
  CalendarEvent,
  Entitlement,
  Member,
  Org,
  Player,
  Team,
  TrainSession,
  Consent,
  ConsentKind,
  Wellness,
  Drill,
  Principle,
  Season,
  Cycle,
  Callup,
  LineupDoc,
  MatchPlayer,
  DisciplineRuleRow,
  SessionRating,
  EvaluationTemplate,
  Evaluation,
  FieldOp,
  FieldOpResult,
  SessionTimer,
  ShareLink,
  SharedSession,
  SharedWeek,
  InviteInfo,
  StaffFunction,
  Expected,
} from "./types";
import {
  ConflictError,
  chatTitle,
  cleanChat,
  MAX_CHAT_THREADS,
  readMatchPlan,
  readModelSessions,
  cleanTodo,
  hasOutcome,
  readOutcome,
  readStandings,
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

/** What the app needs from the core, on Supabase or in memory. */
export type CoreApi = Pick<CoreData, keyof CoreData>;

const notFound = () => new Error(it.errors.notFound);

/** As the database (C2): the version read must be the stored one; null = nothing read, so nothing must be stored. */
function checkVersion(stored: number | null, expected: Expected): void {
  if (expected === undefined || expected === stored) return;
  throw new ConflictError(it.errors.conflict);
}
const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export class MemoryCoreData implements CoreApi {
  private orgs: Org[] = [];
  private teams: Team[] = [];
  private players: Player[] = [];
  private events: CalendarEvent[] = [];
  private attendance: Attendance[] = [];
  private availability: Availability[] = [];
  private sessions: TrainSession[] = [];
  private consents: Consent[] = [];
  private wellness: Wellness[] = [];
  private drills: Drill[] = [];
  private principles: Principle[] = [];
  private seasons: Season[] = [];
  private profiles = new Map<string, TrainProfile>();
  private trainWeeks: TrainWeek[] = [];
  private chats = new Map<string, ChatMessage[]>();
  private threads: (ChatThread & { teamId: string })[] = [];
  private weekModels: WeekModel[] = [];
  private todos: TeamTodo[] = [];
  private guests: SessionGuest[] = [];
  private analyses: (MatchAnalysis & { clientId: string })[] = [];
  private plans = new Map<string, { doc: MatchPlan; version: number }>();
  private standings = new Map<string, Standings>();
  private callups: Callup[] = [];
  private lineups = new Map<string, LineupDoc>();
  private matchPlayers: MatchPlayer[] = [];
  private rules = new Map<string, DisciplineRuleRow>();
  private ratings: SessionRating[] = [];
  private templates: EvaluationTemplate[] = [];
  private evaluations: Evaluation[] = [];
  private seenOps = new Set<string>();
  private timers: (SessionTimer & { at: string })[] = [];
  private fieldAt = new Map<string, string>();
  private shares: (ShareLink & { orgId: string })[] = [];
  private members: Member[] = [];
  private invites: (InviteInfo & { slug: string; teamId: string; orgId: string; used: boolean; revoked: boolean })[] =
    [];
  private seq = 0;

  /**
   * `grants`: rights of every organisation, as the catalog's free grants by default; development and
   * browser tests can pass others (e.g. train: pro) to see the modules they switch on.
   */
  constructor(
    private readonly userId = "local-user",
    private readonly now: () => string = () => new Date().toISOString(),
    private grants: readonly Grant[] = FREE_GRANTS,
  ) {}

  /** Development and browser tests only: other rights from now on (the e2e pretends a purchase arrived). */
  setGrants(grants: readonly Grant[]): void {
    this.grants = grants;
  }

  async myEntitlements(orgId?: string): Promise<Entitlement[]> {
    return this.orgs
      .filter((o) => !orgId || o.id === orgId)
      .flatMap((o) =>
        this.grants.map((g) => ({
          orgId: o.id,
          module: g.module,
          tier: g.tier,
          status: "active" as const,
          validUntil: null,
          seats: null,
          active: true,
          limits: { ...(LIMITS[g.module][g.tier] ?? {}) },
        })),
      );
  }

  private id(): string {
    return `00000000-0000-4000-8000-${(++this.seq).toString(16).padStart(12, "0")}`;
  }

  /** In memory the user is the only member of every organisation: everything goes, as the database would do. */
  async deleteMyAccount(): Promise<void> {
    const fresh = new MemoryCoreData(this.userId, this.now, this.grants) as unknown as Record<string, unknown>;
    for (const key of Object.keys(fresh)) (this as unknown as Record<string, unknown>)[key] = fresh[key];
  }

  async ensurePersonalOrg(name: string = it.personalOrg): Promise<string> {
    const found = this.orgs.find((o) => o.kind === "personal");
    if (found) return found.id;
    const org: Org = { id: this.id(), name, kind: "personal", createdAt: this.now() };
    this.orgs.push(org);
    return org.id;
  }

  async createClub(name: string): Promise<string> {
    const n = name.trim();
    if (!n || n.length > 120) throw new Error(it.invalid(it.fields.name, it.rules.tooLong(120)));
    const org: Org = { id: this.id(), name: n, kind: "club", createdAt: this.now() };
    this.orgs.push(org);
    return org.id;
  }

  async listOrgs(): Promise<Org[]> {
    return [...this.orgs];
  }

  async renameOrg(id: string, name: string): Promise<void> {
    const o = this.orgs.find((x) => x.id === id);
    if (!o) throw notFound();
    const n = name.trim();
    if (!n || n.length > 120) throw new Error(it.invalid(it.fields.name, it.rules.tooLong(120)));
    o.name = n;
  }

  async listMembers(orgId: string): Promise<Member[]> {
    return this.orgs.some((o) => o.id === orgId)
      ? [
          {
            id: `m-${orgId}`,
            orgId,
            teamId: null,
            userId: this.userId,
            role: "owner",
            staffFunction: null,
            displayName: null,
          },
          ...this.members.filter((m) => m.orgId === orgId).map((m) => ({ ...m })),
        ]
      : [];
  }

  async listTeams(orgId?: string): Promise<Team[]> {
    return this.teams.filter((t) => !orgId || t.orgId === orgId).sort((a, b) => a.name.localeCompare(b.name, "it"));
  }

  async createTeam(orgId: string, input: TeamInput): Promise<Team> {
    if (!this.orgs.some((o) => o.id === orgId)) throw notFound();
    const t = check(teamInput, input);
    const team: Team = { id: this.id(), orgId, ...t };
    this.teams.push(team);
    return { ...team };
  }

  async updateTeam(id: string, input: TeamInput): Promise<Team> {
    const team = this.teams.find((t) => t.id === id);
    if (!team) throw notFound();
    Object.assign(team, check(teamInput, input));
    return { ...team };
  }

  async deleteTeam(id: string): Promise<void> {
    const players = new Set(this.players.filter((p) => p.teamId === id).map((p) => p.id));
    const events = new Set(this.events.filter((e) => e.teamId === id).map((e) => e.id));
    this.teams = this.teams.filter((t) => t.id !== id);
    this.players = this.players.filter((p) => !players.has(p.id));
    this.events = this.events.filter((e) => !events.has(e.id));
    this.attendance = this.attendance.filter((a) => !events.has(a.eventId) && !players.has(a.playerId));
    this.availability = this.availability.filter((a) => !players.has(a.playerId));
  }

  async listPlayers(teamId: string): Promise<Player[]> {
    return this.players
      .filter((p) => p.teamId === teamId)
      .map((p) => ({ ...p, positions: [...p.positions] }))
      .sort((a, b) => (a.number ?? 999) - (b.number ?? 999) || a.lastName.localeCompare(b.lastName, "it"));
  }

  async createPlayer(teamId: string, input: PlayerInput): Promise<Player> {
    if (!this.teams.some((t) => t.id === teamId)) throw notFound();
    const p: Player = { id: this.id(), teamId, ...check(playerInput, input) };
    this.players.push(p);
    return { ...p };
  }

  async updatePlayer(id: string, input: PlayerInput): Promise<Player> {
    const p = this.players.find((x) => x.id === id);
    if (!p) throw notFound();
    Object.assign(p, check(playerInput, input));
    return { ...p };
  }

  async deletePlayer(id: string): Promise<void> {
    this.players = this.players.filter((p) => p.id !== id);
    this.attendance = this.attendance.filter((a) => a.playerId !== id);
    this.availability = this.availability.filter((a) => a.playerId !== id);
    this.consents = this.consents.filter((c) => c.playerId !== id);
    this.wellness = this.wellness.filter((w) => w.playerId !== id);
  }

  async listEvents(teamId: string, from?: string, to?: string): Promise<CalendarEvent[]> {
    const t = (s: string) => Date.parse(s);
    return this.events
      .filter((e) => e.teamId === teamId)
      .filter((e) => (!from || t(e.startsAt) >= t(from)) && (!to || t(e.startsAt) < t(to)))
      .sort((a, b) => t(a.startsAt) - t(b.startsAt))
      .map((e) => ({ ...e }));
  }

  async createEvent(teamId: string, input: EventInput): Promise<CalendarEvent> {
    if (!this.teams.some((t) => t.id === teamId)) throw notFound();
    const e = check(eventInput, input);
    if (
      e.source &&
      this.events.some((x) => x.teamId === teamId && x.source === e.source && x.sourceUid === e.sourceUid)
    )
      throw new Error(it.errors.duplicate);
    // Zod marks absent match fields as `undefined`; the record leaves them out (same data).
    const event: CalendarEvent = { id: this.id(), teamId, ...e, match: e.match as CalendarEvent["match"] };
    this.events.push(event);
    return { ...event };
  }

  async updateEvent(id: string, input: EventInput): Promise<CalendarEvent> {
    const e = this.events.find((x) => x.id === id);
    if (!e) throw notFound();
    Object.assign(e, check(eventInput, input));
    return { ...e };
  }

  async deleteEvent(id: string): Promise<void> {
    this.events = this.events.filter((e) => e.id !== id);
    this.attendance = this.attendance.filter((a) => a.eventId !== id);
    this.sessions = this.sessions.filter((s) => s.eventId !== id);
    this.callups = this.callups.filter((c) => c.eventId !== id);
    this.matchPlayers = this.matchPlayers.filter((m) => m.eventId !== id);
    this.lineups.delete(id);
  }

  async listAttendance(eventId: string): Promise<Attendance[]> {
    return this.attendance.filter((a) => a.eventId === eventId).map((a) => ({ ...a }));
  }

  async listAttendanceFor(eventIds: readonly string[]): Promise<Attendance[]> {
    const ids = new Set(eventIds);
    return this.attendance.filter((a) => ids.has(a.eventId)).map((a) => ({ ...a }));
  }

  async setAttendance(eventId: string, entries: AttendanceInput[]): Promise<Attendance[]> {
    const event = this.events.find((e) => e.id === eventId);
    if (!event) throw notFound();
    const out: Attendance[] = [];
    for (const entry of entries) {
      const a = check(attendanceInput, entry);
      const player = this.players.find((p) => p.id === a.playerId);
      // As the database: player and event of the same team.
      if (!player || player.teamId !== event.teamId) throw notFound();
      const row: Attendance = { eventId, ...a };
      this.attendance = this.attendance.filter((x) => !(x.eventId === eventId && x.playerId === a.playerId));
      this.attendance.push(row);
      out.push({ ...row });
    }
    return out;
  }

  async clearAttendance(eventId: string, playerId: string): Promise<void> {
    this.attendance = this.attendance.filter((a) => !(a.eventId === eventId && a.playerId === playerId));
  }

  async listAvailability(playerIds: string[]): Promise<Availability[]> {
    return this.availability
      .filter((a) => playerIds.includes(a.playerId))
      .sort((a, b) => (a.fromDate < b.fromDate ? 1 : a.fromDate > b.fromDate ? -1 : 0))
      .map((a) => ({ ...a }));
  }

  async addAvailability(input: AvailabilityInput): Promise<Availability> {
    const a = check(availabilityInput, input);
    if (!this.players.some((p) => p.id === a.playerId)) throw notFound();
    const row: Availability = { id: this.id(), ...a };
    this.availability.push(row);
    return { ...row };
  }

  async endAvailability(id: string, toDate: string): Promise<void> {
    const a = this.availability.find((x) => x.id === id);
    if (!a) throw notFound();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(toDate)) throw new Error(it.invalid(it.fields.toDate, it.rules.date));
    a.toDate = toDate;
  }

  async deleteAvailability(id: string): Promise<void> {
    this.availability = this.availability.filter((a) => a.id !== id);
  }

  async listSessions(eventIds: string[]): Promise<TrainSession[]> {
    return this.sessions.filter((s) => eventIds.includes(s.eventId)).map((s) => ({ ...s }));
  }

  async saveSession(eventId: string, input: SessionInput, expected?: Expected): Promise<TrainSession> {
    // As the database: only with the train right, only on a training event.
    if (!this.grants.some((g) => g.module === "train")) throw new Error(it.errors.needsTrain);
    const event = this.events.find((e) => e.id === eventId);
    if (!event || event.kind !== "training") throw notFound();
    const s = check(sessionInput, input);
    const old = this.sessions.find((x) => x.eventId === eventId);
    checkVersion(old ? (old.version ?? 1) : null, expected);
    const fields = { md: s.md, plannedRpe: s.plannedRpe, focus: s.focus, doc: s.doc };
    const same = old && sameJson([old.md, old.plannedRpe, old.focus, old.doc], [s.md, s.plannedRpe, s.focus, s.doc]);
    const row: TrainSession = {
      eventId,
      ...fields,
      ...(old?.outcome ? { outcome: old.outcome } : {}),
      version: old ? (old.version ?? 1) + (same ? 0 : 1) : 1,
    };
    this.sessions = [...this.sessions.filter((x) => x.eventId !== eventId), row];
    return { ...row };
  }

  async saveSessionOutcome(eventId: string, outcome: SessionOutcome): Promise<void> {
    if (!this.grants.some((g) => g.module === "train")) throw new Error(it.errors.needsTrain);
    const clean = readOutcome(outcome);
    this.sessions = this.sessions.map((s) => {
      if (s.eventId !== eventId) return s;
      const { outcome: _o, ...rest } = s;
      return hasOutcome(clean) ? { ...rest, outcome: clean } : rest;
    });
  }

  /** As the database's `drill_usage`: library exercises in sessions already held, not marked as skipped. */
  async drillUsage(orgId: string): Promise<DrillUsage[]> {
    const teams = new Set(this.teams.filter((t) => t.orgId === orgId).map((t) => t.id));
    const now = this.now();
    const by = new Map<string, { uses: number; last: string; rating: ExerciseRating | null; ratedOn: string }>();
    for (const s of this.sessions) {
      const e = this.events.find((x) => x.id === s.eventId);
      if (!e || !teams.has(e.teamId) || e.startsAt > now) continue;
      // Held: someone present, or marked «Svolta» (TrainMind's «Stato»), as the function in the database.
      if (
        s.outcome?.status !== "done" &&
        !this.attendance.some((a) => a.eventId === e.id && (a.status === "present" || a.status === "late"))
      )
        continue;
      const d = s.doc as {
        schema?: string;
        groups?: { id: string; items: { id?: string; drillId?: string }[] }[];
      } | null;
      const groups = d?.schema === "session/2" || d?.schema === "session/3" ? (d.groups ?? []) : [];
      const day = e.startsAt.slice(0, 10);
      for (const g of groups)
        for (const i of g.items) {
          if (!i.drillId) continue;
          const o = s.outcome?.items[`${g.id}:${i.id}`];
          if (o?.done === false) continue;
          const u = by.get(i.drillId) ?? { uses: 0, last: "", rating: null, ratedOn: "" };
          u.uses++;
          if (day > u.last) u.last = day;
          if (o?.rating && day >= u.ratedOn) {
            u.rating = o.rating;
            u.ratedOn = day;
          }
          by.set(i.drillId, u);
        }
    }
    return [...by].map(([drillId, u]) => ({ drillId, uses: u.uses, lastUsed: u.last || null, rating: u.rating }));
  }

  async deleteSession(eventId: string): Promise<void> {
    this.sessions = this.sessions.filter((s) => s.eventId !== eventId);
  }

  async listConsents(playerIds: string[]): Promise<Consent[]> {
    return this.consents.filter((c) => playerIds.includes(c.playerId)).map((c) => ({ ...c }));
  }

  async grantConsent(
    playerId: string,
    kind: ConsentKind,
    grantedAs: Consent["grantedAs"],
    policyVersion: string,
  ): Promise<Consent> {
    if (!this.players.some((p) => p.id === playerId)) throw notFound();
    if (this.consents.some((c) => c.playerId === playerId && c.kind === kind && !c.revokedAt))
      throw new Error(it.errors.duplicate);
    const row: Consent = {
      id: this.id(),
      playerId,
      kind,
      grantedAs,
      policyVersion,
      grantedAt: this.now(),
      revokedAt: null,
    };
    this.consents.push(row);
    return { ...row };
  }

  async revokeConsent(id: string): Promise<void> {
    const c = this.consents.find((x) => x.id === id && !x.revokedAt);
    if (!c) throw notFound();
    c.revokedAt = this.now();
  }

  private consentOf(playerId: string) {
    return this.consents.some((c) => c.playerId === playerId && c.kind === "wellness" && !c.revokedAt);
  }

  async listWellness(playerIds: string[], from: string, to: string): Promise<Wellness[]> {
    return this.wellness
      .filter((w) => playerIds.includes(w.playerId) && w.day >= from && w.day <= to && this.consentOf(w.playerId))
      .sort((a, b) => a.day.localeCompare(b.day))
      .map((w) => ({ ...w }));
  }

  async saveWellness(input: WellnessInput): Promise<Wellness> {
    if (!this.grants.some((g) => g.module === "train")) throw new Error(it.errors.needsTrain);
    const w = check(wellnessInput, input);
    if (!this.players.some((p) => p.id === w.playerId)) throw notFound();
    if (!this.consentOf(w.playerId)) throw new Error(it.errors.noConsent);
    if (w.day > this.now().slice(0, 10)) throw new Error(it.errors.future);
    const row: Wellness = { ...w, source: "staff" };
    this.wellness = [...this.wellness.filter((x) => !(x.playerId === w.playerId && x.day === w.day)), row];
    return { ...row };
  }

  async deleteWellness(playerId: string, day: string): Promise<void> {
    this.wellness = this.wellness.filter((w) => !(w.playerId === playerId && w.day === day));
  }

  async listDrills(orgId: string): Promise<Drill[]> {
    return this.drills
      .filter((d) => d.orgId === orgId)
      .sort((a, b) => a.name.localeCompare(b.name, "it"))
      .map((d) => structuredClone(d));
  }

  async saveDrill(orgId: string, input: DrillInput, id?: string): Promise<Drill> {
    if (!this.grants.some((g) => g.module === "board")) throw new Error(it.errors.needsBoard);
    const d = check(drillInput, input);
    const old = id ? this.drills.find((x) => x.id === id) : undefined;
    if (id && !old) throw notFound();
    const row: Drill = {
      id: old?.id ?? this.id(),
      orgId: old?.orgId ?? orgId,
      ...d,
      version: (old?.version ?? 0) + 1,
      updatedAt: this.now(),
      tags: old?.tags ?? null,
    };
    this.drills = [...this.drills.filter((x) => x.id !== row.id), row];
    return structuredClone(row);
  }

  async deleteDrill(id: string): Promise<void> {
    this.drills = this.drills.filter((d) => d.id !== id);
  }

  private needsTrain() {
    if (!this.grants.some((g) => g.module === "train")) throw new Error(it.errors.needsTrain);
  }

  async listMatchAnalyses(teamId: string, limit = 12): Promise<MatchAnalysis[]> {
    return this.analyses
      .filter((a) => a.teamId === teamId)
      .sort((a, b) => (a.playedOn < b.playedOn ? 1 : -1))
      .slice(0, limit)
      .map(({ clientId: _c, ...a }) => structuredClone(a));
  }

  async submitMatchAnalysis(payload: MatchAnalysisPayload): Promise<SubmitResult> {
    const parsed = matchAnalysisSchema.safeParse(payload);
    if (!parsed.success) throw new Error(it.errors.badAnalysis);
    if (!this.grants.some((g) => g.module === "match")) throw new Error(it.errors.needsMatch);
    const p = parsed.data;
    const team = this.teams.find((t) => t.id === p.team_id);
    if (!team) throw notFound();
    const known = new Set(this.principles.filter((x) => x.orgId === team.orgId).map((x) => x.id));
    const old = this.analyses.find((a) => a.clientId === p.client_id);
    const rejected = p.findings
      .filter((f) => !known.has(f.principle_id))
      .map((f) => ({ principle_id: f.principle_id, reason: it.errors.unknownPrinciple }));
    const findings = p.findings.filter((f) => known.has(f.principle_id));
    const row = {
      id: old?.id ?? this.id(),
      clientId: p.client_id,
      teamId: p.team_id,
      eventId: p.event_id,
      opponent: p.opponent,
      playedOn: p.played_on,
      competition: p.competition,
      scoreFor: p.score_for,
      scoreAgainst: p.score_against,
      analyzedMinutes: p.analyzed_minutes,
      sentAt: new Date().toISOString(),
      findings: findings.map((f) => ({ principleId: f.principle_id, outcome: f.outcome, clipCount: f.clip_count })),
    };
    this.analyses = [...this.analyses.filter((a) => a !== old), row];
    return { id: row.id, findings: findings.length, rejected };
  }

  async deleteMatchAnalysis(id: string): Promise<void> {
    this.analyses = this.analyses.filter((a) => a.id !== id);
  }

  async listGuests(eventIds: string[]): Promise<SessionGuest[]> {
    return this.guests.filter((g) => eventIds.includes(g.eventId)).map((g) => structuredClone(g));
  }

  async addGuest(eventId: string, guest: { name: string; positions: string[] }): Promise<SessionGuest> {
    this.needsTrain();
    const name = guest.name.trim().slice(0, 80);
    if (!name) throw new Error(it.errors.guestName);
    const row: SessionGuest = { id: this.id(), eventId, name, positions: guest.positions.slice(0, 3) };
    this.guests.push(row);
    return structuredClone(row);
  }

  async removeGuest(id: string): Promise<void> {
    this.guests = this.guests.filter((g) => g.id !== id);
  }

  async getStandings(teamId: string): Promise<Standings | null> {
    const s = this.standings.get(teamId);
    return s ? readStandings(s) : null;
  }

  async saveStandings(teamId: string, standings: Standings): Promise<Standings> {
    const clean = readStandings(standings);
    this.standings.set(teamId, clean);
    return readStandings(clean);
  }

  async getChat(teamId: string): Promise<ChatMessage[]> {
    return cleanChat(this.chats.get(teamId));
  }

  async saveChat(teamId: string, messages: ChatMessage[]): Promise<void> {
    this.chats.set(teamId, cleanChat(messages));
  }

  async listWeekModels(teamId: string): Promise<WeekModel[]> {
    return structuredClone(
      this.weekModels.filter((m) => m.teamId === teamId).sort((a, b) => a.name.localeCompare(b.name)),
    );
  }

  async saveWeekModel(teamId: string, name: string, sessions: WeekModelSession[], id?: string): Promise<WeekModel> {
    this.needsTrain();
    const clean = name.trim().slice(0, 80);
    if (!clean) throw new Error(it.errors.notFound);
    const old = id ? this.weekModels.find((m) => m.id === id) : undefined;
    if (id && !old) throw notFound();
    const row: WeekModel = {
      id: old?.id ?? this.id(),
      teamId,
      name: clean,
      sessions: readModelSessions(sessions),
      updatedAt: this.now(),
    };
    this.weekModels = [...this.weekModels.filter((m) => m.id !== row.id), row];
    return structuredClone(row);
  }

  async deleteWeekModel(id: string): Promise<void> {
    this.weekModels = this.weekModels.filter((m) => m.id !== id);
  }

  async listTodos(teamId: string): Promise<TeamTodo[]> {
    return structuredClone(this.todos.filter((x) => x.teamId === teamId));
  }

  async saveTodo(teamId: string, input: TeamTodoInput, id?: string): Promise<TeamTodo> {
    const c = cleanTodo(input);
    const old = id
      ? this.todos.find((x) => x.id === id)
      : c.key
        ? this.todos.find((x) => x.teamId === teamId && x.key === c.key)
        : undefined;
    if (id && !old) throw notFound();
    const row: TeamTodo = {
      id: old?.id ?? this.id(),
      teamId,
      key: c.key,
      text: c.text,
      due: c.due,
      snoozedUntil: c.snoozed_until,
      doneAt: c.done_at,
      updatedAt: this.now(),
    };
    this.todos = [...this.todos.filter((x) => x.id !== row.id), row];
    return structuredClone(row);
  }

  async deleteTodo(id: string): Promise<void> {
    this.todos = this.todos.filter((x) => x.id !== id);
  }

  async listChatThreads(teamId: string): Promise<ChatThreadSummary[]> {
    return this.threads
      .filter((c) => c.teamId === teamId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, MAX_CHAT_THREADS)
      .map(({ id, title, updatedAt }) => ({ id, title, updatedAt }));
  }

  async getChatThread(id: string): Promise<ChatThread | null> {
    const c = this.threads.find((x) => x.id === id);
    return c ? { id: c.id, title: c.title, updatedAt: c.updatedAt, messages: structuredClone(c.messages) } : null;
  }

  async saveChatThread(teamId: string, messages: ChatMessage[], id?: string): Promise<ChatThreadSummary> {
    const clean = cleanChat(messages);
    const old = id ? this.threads.find((x) => x.id === id) : undefined;
    const row = {
      id: old?.id ?? this.id(),
      teamId,
      title: old?.title || chatTitle(clean),
      updatedAt: this.now(),
      messages: clean,
    };
    this.threads = [...this.threads.filter((x) => x.id !== row.id), row];
    // As the database's trigger: only the most recent ones of the person and team stay.
    const keep = new Set((await this.listChatThreads(teamId)).map((c) => c.id));
    this.threads = this.threads.filter((c) => c.teamId !== teamId || keep.has(c.id));
    return { id: row.id, title: row.title, updatedAt: row.updatedAt };
  }

  async deleteChatThread(id: string): Promise<void> {
    this.threads = this.threads.filter((c) => c.id !== id);
  }

  async getTrainProfile(teamId: string): Promise<TrainProfile> {
    return readProfile(this.profiles.get(teamId));
  }

  async saveTrainProfile(teamId: string, profile: TrainProfile): Promise<TrainProfile> {
    this.needsTrain();
    const clean = readProfile(profile);
    this.profiles.set(teamId, clean);
    return readProfile(clean);
  }

  async listTrainWeeks(teamId: string, from: string, to: string): Promise<TrainWeek[]> {
    return this.trainWeeks
      .filter((w) => w.teamId === teamId && w.weekStart >= from && w.weekStart <= to)
      .sort((a, b) => (a.weekStart < b.weekStart ? -1 : 1))
      .map((w) => structuredClone(w));
  }

  async saveTrainWeek(
    teamId: string,
    weekStart: string,
    change: { plan?: WeekPlan; review?: MatchReview | null },
    expected?: Expected,
  ): Promise<TrainWeek> {
    this.needsTrain();
    const d = new Date(`${weekStart}T12:00:00Z`);
    if (Number.isNaN(d.getTime()) || d.getUTCDay() !== 1) throw new Error(it.errors.weekStart);
    const old = this.trainWeeks.find((w) => w.teamId === teamId && w.weekStart === weekStart);
    checkVersion(old ? (old.version ?? 1) : null, expected);
    const plan = readWeekPlan(change.plan ?? old?.plan);
    const review = change.review === undefined ? (old?.review ?? null) : readReview(change.review);
    const same = old && sameJson([old.plan, old.review], [plan, review]);
    const row: TrainWeek = {
      teamId,
      weekStart,
      plan,
      review,
      version: old ? (old.version ?? 1) + (same ? 0 : 1) : 1,
    };
    this.trainWeeks = [...this.trainWeeks.filter((w) => w !== old), row];
    return structuredClone(row);
  }

  async listPrinciples(orgId: string): Promise<Principle[]> {
    const order = ["possession", "non_possession", "transition_pos", "transition_neg", "set_pieces"];
    return this.principles
      .filter((p) => p.orgId === orgId)
      .sort((a, b) => order.indexOf(a.phase) - order.indexOf(b.phase) || a.sort - b.sort)
      .map((p) => ({ ...p }));
  }

  async savePrinciple(orgId: string, input: PrincipleInput, id?: string): Promise<Principle> {
    this.needsTrain();
    const p = check(principleInput, input);
    if (p.parentId) {
      const parent = this.principles.find((x) => x.id === p.parentId);
      if (!parent) throw notFound();
      if (parent.parentId) throw new Error(it.errors.subLevel);
      if (parent.phase !== p.phase) throw new Error(it.errors.subPhase);
    }
    const old = id ? this.principles.find((x) => x.id === id) : undefined;
    if (id && !old) throw notFound();
    const row: Principle = { id: old?.id ?? this.id(), orgId: old?.orgId ?? orgId, ...p };
    this.principles = [...this.principles.filter((x) => x.id !== row.id), row];
    return { ...row };
  }

  async deletePrinciple(id: string): Promise<void> {
    const gone = new Set([id, ...this.principles.filter((p) => p.parentId === id).map((p) => p.id)]);
    this.principles = this.principles.filter((p) => !gone.has(p.id));
    for (const d of this.drills) if (d.tags) d.tags.principleIds = d.tags.principleIds.filter((x) => !gone.has(x));
    for (const s of this.seasons)
      for (const c of s.cycles) c.principles = c.principles.filter((x) => !gone.has(x.principleId));
  }

  async listSeasons(teamId: string): Promise<Season[]> {
    return this.seasons
      .filter((s) => s.teamId === teamId)
      .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
      .map((s) => structuredClone(s));
  }

  async saveSeason(teamId: string, input: SeasonInput, id?: string): Promise<Season> {
    this.needsTrain();
    const v = check(seasonInput, input);
    const old = id ? this.seasons.find((x) => x.id === id) : undefined;
    if (id && !old) throw notFound();
    const team = old?.teamId ?? teamId;
    if (this.seasons.some((s) => s.teamId === team && s.id !== id && s.startsOn <= v.endsOn && v.startsOn <= s.endsOn))
      throw new Error(it.errors.seasonOverlap);
    const row: Season = { id: old?.id ?? this.id(), teamId: team, ...v, cycles: old?.cycles ?? [] };
    this.seasons = [...this.seasons.filter((x) => x.id !== row.id), row];
    return structuredClone(row);
  }

  async deleteSeason(id: string): Promise<void> {
    this.seasons = this.seasons.filter((s) => s.id !== id);
  }

  async saveCycle(seasonId: string, input: CycleInput, id?: string): Promise<Cycle> {
    this.needsTrain();
    const c = check(cycleInput, input);
    const season = this.seasons.find((s) => s.id === seasonId || s.cycles.some((x) => x.id === id));
    if (!season) throw notFound();
    if (c.startsOn < season.startsOn || c.endsOn > season.endsOn) throw new Error(it.errors.cycleOutside);
    if (season.cycles.some((x) => x.id !== id && x.startsOn <= c.endsOn && c.startsOn <= x.endsOn))
      throw new Error(it.errors.cycleOverlap);
    const row: Cycle = { id: id ?? this.id(), seasonId: season.id, ...c };
    season.cycles = [...season.cycles.filter((x) => x.id !== row.id), row].sort((a, b) =>
      a.startsOn.localeCompare(b.startsOn),
    );
    return structuredClone(row);
  }

  async deleteCycle(id: string): Promise<void> {
    for (const s of this.seasons) s.cycles = s.cycles.filter((c) => c.id !== id);
  }

  async saveDrillTags(drillId: string, input: DrillTagsInput): Promise<void> {
    if (!this.grants.some((g) => g.module === "train" || g.module === "board")) throw new Error(it.errors.needsBoard);
    const d = this.drills.find((x) => x.id === drillId);
    if (!d) throw notFound();
    const t = check(drillTagsInput, input);
    d.tags = { ...t, principleIds: t.principleIds.filter((id) => this.principles.some((p) => p.id === id)) };
  }

  private needsSquad() {
    if (!this.grants.some((g) => g.module === "squad")) throw new Error(it.errors.needsSquad);
  }

  /** As the database: call-ups, line-up and figures only on a match, players of its team. */
  private matchOf(eventId: string, playerIds: readonly string[] = []) {
    const e = this.events.find((x) => x.id === eventId);
    if (!e || e.kind !== "match") throw new Error(it.errors.notAMatch);
    for (const id of playerIds)
      if (this.players.find((p) => p.id === id)?.teamId !== e.teamId) throw new Error(it.errors.notInTeam);
    return e;
  }

  async listCallups(eventIds: string[]): Promise<Callup[]> {
    return this.callups.filter((c) => eventIds.includes(c.eventId)).map((c) => ({ ...c }));
  }

  async setCallups(eventId: string, input: CallupInput[]): Promise<Callup[]> {
    this.needsSquad();
    const list = input.map((c) => check(callupInput, c));
    this.matchOf(
      eventId,
      list.map((c) => c.playerId),
    );
    const old = this.callups.filter((c) => c.eventId === eventId);
    const rows: Callup[] = list.map((c) => {
      const before = old.find((o) => o.playerId === c.playerId);
      const respondedAt =
        c.response === "pending" ? null : before?.response === c.response ? before.respondedAt : this.now();
      return { eventId, playerId: c.playerId, response: c.response, note: c.note, respondedAt };
    });
    this.callups = [...this.callups.filter((c) => c.eventId !== eventId), ...rows];
    return rows.map((c) => ({ ...c }));
  }

  async getLineup(eventId: string): Promise<LineupDoc | null> {
    const d = this.lineups.get(eventId);
    return d ? structuredClone(d) : null;
  }

  async saveLineup(eventId: string, input: LineupInput): Promise<void> {
    this.needsSquad();
    this.matchOf(eventId);
    this.lineups.set(eventId, structuredClone(check(lineupInput, input)) as LineupDoc);
  }

  async getMatchPlan(eventId: string): Promise<MatchPlan | null> {
    const p = this.plans.get(eventId);
    return p ? readMatchPlan(structuredClone(p.doc)) : null;
  }

  async loadMatchPlan(eventId: string): Promise<{ plan: MatchPlan; version: number } | null> {
    const p = this.plans.get(eventId);
    return p ? { plan: readMatchPlan(structuredClone(p.doc)), version: p.version } : null;
  }

  async saveMatchPlan(
    eventId: string,
    plan: MatchPlan,
    expected?: Expected,
  ): Promise<{ plan: MatchPlan; version: number }> {
    this.needsSquad();
    this.matchOf(eventId);
    const doc = readMatchPlan(plan);
    if (JSON.stringify(doc).length > 512 * 1024) throw new Error(it.errors.planTooLarge);
    const old = this.plans.get(eventId);
    checkVersion(old ? old.version : null, expected);
    const version = old ? old.version + (sameJson(old.doc, doc) ? 0 : 1) : 1;
    this.plans.set(eventId, { doc: structuredClone(doc), version });
    return { plan: structuredClone(doc), version };
  }

  async listMatchPlayers(eventIds: string[]): Promise<MatchPlayer[]> {
    return this.matchPlayers.filter((m) => eventIds.includes(m.eventId)).map((m) => ({ ...m }));
  }

  async setMatchPlayers(eventId: string, input: MatchPlayerInput[]): Promise<void> {
    this.needsSquad();
    const list = input.map((x) => check(matchPlayerInput, x));
    this.matchOf(
      eventId,
      list.map((x) => x.playerId),
    );
    this.matchPlayers = [
      ...this.matchPlayers.filter((m) => m.eventId !== eventId),
      ...list.filter((x) => x.goals || x.assists || x.yellow || x.red).map((x) => ({ eventId, ...x })),
    ];
  }

  /** As the database's `season_stats` (F3): the same pure function on the rows of this team. */
  async seasonStats(teamId: string, from: string, to: string, competition: string | null = null): Promise<SeasonStats> {
    const events = this.events.filter((e) => e.teamId === teamId);
    const ids = new Set(events.map((e) => e.id));
    return seasonStats({
      from,
      to,
      competition,
      players: this.players.filter((p) => p.teamId === teamId),
      events: events.map((e) => ({
        id: e.id,
        kind: e.kind,
        date: e.startsAt.slice(0, 10),
        competition: e.match?.competition ?? null,
        goalsFor: e.match?.goalsFor ?? null,
        goalsAgainst: e.match?.goalsAgainst ?? null,
      })),
      attendance: this.attendance.filter((a) => ids.has(a.eventId)),
      callups: this.callups.filter((c) => ids.has(c.eventId)),
      lineups: [...this.lineups].filter(([id]) => ids.has(id)).map(([eventId, d]) => ({ eventId, slots: d.slots })),
      figures: this.matchPlayers.filter((m) => ids.has(m.eventId)),
    });
  }

  async getDisciplineRule(teamId: string): Promise<DisciplineRuleRow> {
    return { ...(this.rules.get(teamId) ?? { yellowLimit: 5, redMatches: 1 }) };
  }

  async saveDisciplineRule(teamId: string, input: DisciplineInput): Promise<void> {
    this.needsSquad();
    this.rules.set(teamId, check(disciplineInput, input));
  }

  async listRatings(eventIds: string[]): Promise<SessionRating[]> {
    return this.ratings.filter((r) => eventIds.includes(r.eventId)).map((r) => ({ ...r }));
  }

  async rate(
    eventId: string,
    playerId: string,
    value: 1 | 2 | 3 | null,
    principleId: string | null = null,
  ): Promise<void> {
    this.needsTrain();
    const e = this.events.find((x) => x.id === eventId);
    if (!e || this.players.find((p) => p.id === playerId)?.teamId !== e.teamId) throw notFound();
    this.ratings = this.ratings.filter(
      (r) => !(r.eventId === eventId && r.playerId === playerId && r.rater === this.userId),
    );
    if (value !== null) this.ratings.push({ eventId, playerId, rater: this.userId, value, principleId });
  }

  async listTemplates(orgId: string): Promise<EvaluationTemplate[]> {
    return this.templates.filter((t) => t.orgId === orgId).map((t) => structuredClone(t));
  }

  async saveTemplate(orgId: string, input: TemplateInput, id?: string): Promise<EvaluationTemplate> {
    this.needsTrain();
    const t = check(templateInput, input);
    const row: EvaluationTemplate = { id: id ?? this.id(), orgId, ...t };
    this.templates = [...this.templates.filter((x) => x.id !== row.id), row];
    return structuredClone(row);
  }

  async listEvaluations(playerId: string): Promise<Evaluation[]> {
    return this.evaluations
      .filter((e) => e.playerId === playerId)
      .sort((a, b) => a.evaluatedOn.localeCompare(b.evaluatedOn))
      .map((e) => structuredClone(e));
  }

  async saveEvaluation(input: EvaluationInput, id?: string): Promise<Evaluation> {
    this.needsTrain();
    const e = check(evaluationInput, input);
    if (!this.players.some((p) => p.id === e.playerId)) throw notFound();
    const row: Evaluation = { id: id ?? this.id(), ...e };
    this.evaluations = [...this.evaluations.filter((x) => x.id !== row.id), row];
    return structuredClone(row);
  }

  async deleteEvaluation(id: string): Promise<void> {
    this.evaluations = this.evaluations.filter((e) => e.id !== id);
  }

  /** Same rules as `apply_field_ops`: once per op id, latest device time wins on attendance, reasons in Italian. */
  async applyFieldOps(ops: FieldOp[]): Promise<FieldOpResult[]> {
    const out: FieldOpResult[] = [];
    for (const op of [...ops].sort((a, b) => a.clientAt.localeCompare(b.clientAt) || a.opId.localeCompare(b.opId))) {
      if (this.seenOps.has(op.opId)) {
        out.push({ opId: op.opId, result: "duplicate" });
        continue;
      }
      this.seenOps.add(op.opId);
      const reason = this.applyFieldOp(op);
      out.push({ opId: op.opId, result: reason ? "rejected" : "applied", reason });
    }
    return out;
  }

  private applyFieldOp(op: FieldOp): string | null {
    const p = op.payload as Record<string, unknown>;
    const event = this.events.find((e) => e.id === p.eventId);
    if (!event) return "evento non trovato";
    if (!this.grants.some((g) => g.module === "train")) return "permessi insufficienti";
    const playerId = p.playerId as string | undefined;
    if (playerId && this.players.find((x) => x.id === playerId)?.teamId !== event.teamId)
      return "giocatore non della squadra";
    const key = `${event.id}:${playerId}`;
    switch (op.kind) {
      case "attendance": {
        if (this.fieldAt.has(key) && this.fieldAt.get(key)! > op.clientAt) return null;
        this.fieldAt.set(key, op.clientAt);
        const old = this.attendance.find((a) => a.eventId === event.id && a.playerId === playerId);
        const row = {
          eventId: event.id,
          playerId: playerId!,
          status: p.status as Attendance["status"],
          rpe: old?.rpe ?? null,
          minutes: old?.minutes ?? null,
        };
        this.attendance = [...this.attendance.filter((a) => a !== old), row];
        return null;
      }
      case "rpe": {
        const a = this.attendance.find((x) => x.eventId === event.id && x.playerId === playerId);
        if (!a || (a.status !== "present" && a.status !== "late")) return "RPE per un giocatore non presente";
        a.rpe = Number(p.rpe);
        return null;
      }
      case "timer": {
        const groupId = (p.groupId as string) ?? "main";
        const old = this.timers.find((t) => t.eventId === event.id && t.itemId === p.itemId && t.groupId === groupId);
        if (old && old.at > op.clientAt) return null;
        this.timers = [
          ...this.timers.filter((t) => t !== old),
          {
            eventId: event.id,
            itemId: p.itemId as string,
            groupId,
            seconds: Math.min(14400, Number(p.seconds)),
            at: op.clientAt,
          },
        ];
        return null;
      }
      case "rating":
        this.ratings = this.ratings.filter(
          (r) => !(r.eventId === event.id && r.playerId === playerId && r.rater === this.userId),
        );
        if (p.value !== null && p.value !== undefined)
          this.ratings.push({
            eventId: event.id,
            playerId: playerId!,
            rater: this.userId,
            value: Number(p.value),
            principleId: (p.principleId as string) ?? null,
          });
        return null;
      case "note":
      case "group_move": {
        const s = this.sessions.find((x) => x.eventId === event.id);
        const doc = s?.doc as {
          schema?: string;
          notes?: string;
          groups?: { id: string; playerIds: string[] | "rest" }[];
        } | null;
        if (!s || !doc || (doc.schema !== "session/2" && doc.schema !== "session/3")) return "seduta non trovata";
        if (op.kind === "note") doc.notes = String(p.text ?? "").slice(0, 500);
        else {
          if (!doc.groups?.some((g) => g.id === p.groupId)) return "gruppo non più nella seduta";
          for (const g of doc.groups) {
            if (!Array.isArray(g.playerIds)) continue;
            g.playerIds = g.playerIds.filter((x) => x !== playerId);
            if (g.id === p.groupId && g.id !== "main") g.playerIds.push(playerId!);
          }
        }
        return null;
      }
    }
    return "azione sconosciuta";
  }

  async listTimers(eventId: string): Promise<SessionTimer[]> {
    return this.timers.filter((t) => t.eventId === eventId).map(({ at: _at, ...t }) => ({ ...t }));
  }

  async createShare(kind: "session" | "week", targetId: string, ref: string | null = null, days = 30): Promise<string> {
    this.needsTrain();
    const teamId =
      kind === "session" ? this.events.find((e) => e.id === targetId && e.kind === "training")?.teamId : targetId;
    const team = this.teams.find((t) => t.id === teamId);
    if (!team) throw new Error(it.errors.forbidden);
    const slug = `m${this.id().replace(/-/g, "")}`;
    const expires = new Date(Date.parse(this.now()) + days * 86400000).toISOString();
    this.shares.push({ slug, kind, targetId, targetRef: ref, expiresAt: expires, revokedAt: null, orgId: team.orgId });
    return slug;
  }

  async revokeShare(slug: string): Promise<void> {
    const s = this.shares.find((x) => x.slug === slug && !x.revokedAt);
    if (!s) throw notFound();
    s.revokedAt = this.now();
  }

  async listShares(orgId: string): Promise<ShareLink[]> {
    return this.shares.filter((s) => s.orgId === orgId).map(({ orgId: _o, ...s }) => ({ ...s }));
  }

  async getShared(slug: string): Promise<SharedSession | SharedWeek | null> {
    const l = this.shares.find((s) => s.slug === slug && !s.revokedAt && s.expiresAt > this.now());
    if (!l) return null;
    const pick = (i: Record<string, unknown>) => {
      const out: Record<string, unknown> = {};
      for (const k of ["name", "phase", "minutes", "space", "players", "description", "coaching", "board", "schema"])
        if (i[k] !== undefined && i[k] !== null) out[k] = i[k];
      return out;
    };
    const groupsOf = (doc: unknown) => {
      const d = doc as {
        schema?: string;
        items?: unknown[];
        groups?: { id: string; name: string; items: unknown[] }[];
      } | null;
      if (d?.schema === "session/2" || d?.schema === "session/3") return d.groups ?? [];
      if (d?.schema === "session/1") return [{ id: "main", name: "Principale", items: d.items ?? [] }];
      return [];
    };
    if (l.kind === "session") {
      const e = this.events.find((x) => x.id === l.targetId)!;
      const s = this.sessions.find((x) => x.eventId === e.id);
      return {
        kind: "session",
        team: this.teams.find((t) => t.id === e.teamId)?.name ?? "",
        title: e.title,
        startsAt: e.startsAt,
        durationMin: e.durationMin,
        location: e.location,
        focus: s?.focus ?? null,
        md: s?.md ?? null,
        groups: groupsOf(s?.doc)
          .filter((g) => !l.targetRef || g.id === l.targetRef)
          .map((g) => ({ name: g.name, items: (g.items as Record<string, unknown>[]).map(pick) })),
      };
    }
    const from = Date.parse(`${l.targetRef}T00:00:00`);
    const events = this.events
      .filter(
        (e) =>
          e.teamId === l.targetId && Date.parse(e.startsAt) >= from && Date.parse(e.startsAt) < from + 7 * 86400000,
      )
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return {
      kind: "week",
      team: this.teams.find((t) => t.id === l.targetId)?.name ?? "",
      monday: l.targetRef!,
      events: events.map((e) => {
        const s = this.sessions.find((x) => x.eventId === e.id);
        const att = this.attendance.filter((a) => a.eventId === e.id);
        const here = att.filter((a) => a.status === "present" || a.status === "late");
        return {
          kind: e.kind,
          startsAt: e.startsAt,
          durationMin: e.durationMin,
          title: e.title,
          opponent: e.match?.opponent ?? null,
          goalsFor: e.match?.goalsFor ?? null,
          goalsAgainst: e.match?.goalsAgainst ?? null,
          md: s?.md ?? null,
          plannedRpe: s?.plannedRpe ?? null,
          focus: s?.focus ?? null,
          exercises: ((groupsOf(s?.doc)[0]?.items ?? []) as Record<string, unknown>[]).map((i) => ({
            name: String(i.name ?? ""),
            minutes: Number(i.minutes ?? 0),
            principle: (i.principle as string) ?? null,
          })),
          present: here.length,
          taken: att.length,
          rpes: here.map((a) => a.rpe).filter((r): r is number => r !== null),
        };
      }),
    };
  }

  /** Same rule as the database (`team_staff_seats`): owner, coaches and staff of the team plus open staff invitations. */
  async teamStaffSeats(teamId: string): Promise<{ used: number; seats: number | null }> {
    const team = this.teams.find((t) => t.id === teamId);
    if (!team) throw notFound();
    const members = (await this.listMembers(team.orgId)).filter(
      (m) => (m.teamId === null || m.teamId === teamId) && ["owner", "coach", "staff"].includes(m.role),
    );
    const open = this.invites.filter(
      (i) => i.teamId === teamId && i.role !== "viewer" && !i.used && !i.revoked && i.expiresAt > this.now(),
    ).length;
    const train = this.grants.filter((g) => g.module === "train").map((g) => LIMITS.train[g.tier]?.staff_seats);
    const limit = train.length ? Math.max(...train.map((v) => (typeof v === "number" ? v : -1))) : -1;
    const unlimited = train.some((v) => v === -1 || v === undefined) || limit < 0;
    return { used: new Set(members.map((m) => m.userId)).size + open, seats: unlimited ? null : limit };
  }

  async createInvite(
    teamId: string,
    role: "coach" | "staff" | "viewer",
    staffFunction: StaffFunction | null,
  ): Promise<string> {
    const team = this.teams.find((t) => t.id === teamId);
    if (!team) throw notFound();
    if (role !== "viewer") {
      const s = await this.teamStaffSeats(teamId);
      if (s.seats !== null && s.used >= s.seats)
        throw new Error(
          `posti dello staff finiti: il piano Pro di Trama Train ne ha ${s.seats} per squadra (contano anche gli inviti aperti)`,
        );
    }
    const slug = `i${this.id().replace(/-/g, "")}`;
    const expiresAt = new Date(Date.parse(this.now()) + 7 * 86400000).toISOString();
    this.invites.push({
      slug,
      teamId,
      orgId: team.orgId,
      team: team.name,
      role,
      staffFunction,
      expiresAt,
      used: false,
      revoked: false,
    });
    return slug;
  }

  async revokeInvite(slug: string): Promise<void> {
    const i = this.invites.find((x) => x.slug === slug && !x.used && !x.revoked);
    if (!i) throw notFound();
    i.revoked = true;
  }

  async inviteInfo(slug: string): Promise<InviteInfo | null> {
    const i = this.invites.find((x) => x.slug === slug && !x.used && !x.revoked && x.expiresAt > this.now());
    return i ? { team: i.team, role: i.role, staffFunction: i.staffFunction, expiresAt: i.expiresAt } : null;
  }

  /** In memory there is one user: accepting adds a stand-in member, to see the staff list work. */
  async acceptInvite(slug: string): Promise<string> {
    const i = this.invites.find((x) => x.slug === slug && !x.used && !x.revoked && x.expiresAt > this.now());
    if (!i) throw new Error(it.errors.inviteGone);
    i.used = true;
    const n = this.members.length + 1;
    this.members.push({
      id: this.id(),
      orgId: i.orgId,
      teamId: i.teamId,
      userId: `invited-${n}`,
      role: i.role,
      staffFunction: i.staffFunction,
      displayName: `staff${n}@example.test`,
    });
    return i.teamId;
  }

  async updateMember(
    id: string,
    patch: { role?: "coach" | "staff" | "viewer"; staffFunction?: StaffFunction | null },
  ): Promise<void> {
    const m = this.members.find((x) => x.id === id);
    if (!m) throw notFound();
    if (patch.role) m.role = patch.role;
    if (patch.staffFunction !== undefined) m.staffFunction = patch.staffFunction;
  }

  async removeMember(id: string): Promise<void> {
    this.members = this.members.filter((m) => m.id !== id);
  }
}
