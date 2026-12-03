import type { AnalysedMatch, MatchReview, WeekPlan } from "@trama/method";
import type { Limits, Module, Tier } from "@trama/plans";
import { it } from "./it";

/**
 * The core's records (docs/TRAINMIND_SCORPORO.md §5, migration 20261120120000_core.sql), as the
 * client sees them: camelCase fields, and the mapping from database rows.
 */

export const ROLES = ["owner", "coach", "staff", "viewer", "player", "guardian"] as const;
export type Role = (typeof ROLES)[number];

/** Roles that see the whole squad and calendar of a team; the first three also edit them. */
export const STAFF_ROLES: readonly Role[] = ["owner", "coach", "staff", "viewer"];
export const EDITOR_ROLES: readonly Role[] = ["owner", "coach", "staff"];

/** Function of a staff member (Train F11): it decides finer permissions inside Train. */
export const STAFF_FUNCTIONS = [
  "head_coach",
  "assistant",
  "fitness",
  "goalkeeping",
  "analyst",
  "team_manager",
] as const;
export type StaffFunction = (typeof STAFF_FUNCTIONS)[number];

export type OrgKind = "personal" | "club";
export type Foot = "left" | "right" | "both";
export type EventKind = "match" | "training" | "other";
export type AttendanceStatus = "present" | "absent" | "excused" | "injured" | "late";
export type AvailabilityStatus = "injured" | "ill" | "absent" | "suspended" | "doubtful" | "first_team";

export interface Org {
  id: string;
  name: string;
  kind: OrgKind;
  createdAt: string;
}

export interface Team {
  id: string;
  orgId: string;
  name: string;
  /** "2026/27". */
  season: string;
  category: string | null;
  /** ISO weekday of the usual match: 1 = Monday … 7 = Sunday. */
  matchWeekday: number | null;
}

export interface Member {
  id: string;
  orgId: string;
  /** null = the whole organisation. */
  teamId: string | null;
  userId: string;
  role: Role;
  staffFunction: StaffFunction | null;
  /** Name to show (the account's email at acceptance of an invitation), or null. */
  displayName: string | null;
}

export interface Player {
  id: string;
  teamId: string;
  firstName: string | null;
  lastName: string;
  number: number | null;
  positions: string[];
  foot: Foot | null;
  /** Only the year (minors: as little personal data as possible). */
  birthYear: number | null;
  /** The player's own account, if any. */
  userId: string | null;
}

/** Match data of a `match` event (free JSON in the database, these fields by convention). */
export interface MatchInfo {
  opponent?: string;
  home?: boolean;
  competition?: string;
  goalsFor?: number;
  goalsAgainst?: number;
}

export interface CalendarEvent {
  id: string;
  teamId: string;
  kind: EventKind;
  /** ISO date-time with offset. */
  startsAt: string;
  durationMin: number | null;
  title: string | null;
  location: string | null;
  match: MatchInfo | null;
  /** Import source ("ical") and its id: importing again updates instead of duplicating. */
  source: string | null;
  sourceUid: string | null;
}

export interface Attendance {
  eventId: string;
  playerId: string;
  status: AttendanceStatus;
  rpe: number | null;
  minutes: number | null;
  /** Who wrote the RPE last (players' app, docs/PIANO_GIOCATORI.md G2): present only when the database says it. */
  rpeSource?: "player" | "staff";
}

export interface Availability {
  id: string;
  playerId: string;
  status: AvailabilityStatus;
  /** "YYYY-MM-DD". */
  fromDate: string;
  toDate: string | null;
  matches: number | null;
  note: string | null;
}

// ── rows ────────────────────────────────────────────────────────────────

type Row = Record<string, unknown>;

export const orgFromRow = (r: Row): Org => ({
  id: r.id as string,
  name: r.name as string,
  kind: r.kind as OrgKind,
  createdAt: r.created_at as string,
});

export const teamFromRow = (r: Row): Team => ({
  id: r.id as string,
  orgId: r.org_id as string,
  name: r.name as string,
  season: r.season as string,
  category: (r.category as string | null) ?? null,
  matchWeekday: (r.match_weekday as number | null) ?? null,
});

export const memberFromRow = (r: Row): Member => ({
  id: r.id as string,
  orgId: r.org_id as string,
  teamId: (r.team_id as string | null) ?? null,
  userId: r.user_id as string,
  role: r.role as Role,
  staffFunction: (r.staff_function as StaffFunction | null) ?? null,
  displayName: (r.display_name as string | null) ?? null,
});

export const playerFromRow = (r: Row): Player => ({
  id: r.id as string,
  teamId: r.team_id as string,
  firstName: (r.first_name as string | null) ?? null,
  lastName: r.last_name as string,
  number: (r.number as number | null) ?? null,
  positions: (r.positions as string[] | null) ?? [],
  foot: (r.foot as Foot | null) ?? null,
  birthYear: (r.birth_year as number | null) ?? null,
  userId: (r.user_id as string | null) ?? null,
});

export const eventFromRow = (r: Row): CalendarEvent => ({
  id: r.id as string,
  teamId: r.team_id as string,
  kind: r.kind as EventKind,
  startsAt: r.starts_at as string,
  durationMin: (r.duration_min as number | null) ?? null,
  title: (r.title as string | null) ?? null,
  location: (r.location as string | null) ?? null,
  match: (r.match as MatchInfo | null) ?? null,
  source: (r.source as string | null) ?? null,
  sourceUid: (r.source_uid as string | null) ?? null,
});

export const attendanceFromRow = (r: Row): Attendance => ({
  eventId: r.event_id as string,
  playerId: r.player_id as string,
  status: r.status as AttendanceStatus,
  rpe: (r.rpe as number | null) ?? null,
  minutes: (r.minutes as number | null) ?? null,
  ...(r.rpe_source ? { rpeSource: r.rpe_source as "player" | "staff" } : {}),
});

export const availabilityFromRow = (r: Row): Availability => ({
  id: r.id as string,
  playerId: r.player_id as string,
  status: r.status as AvailabilityStatus,
  fromDate: r.from_date as string,
  toDate: (r.to_date as string | null) ?? null,
  matches: (r.matches as number | null) ?? null,
  note: (r.note as string | null) ?? null,
});

/** Display name of a player: "Nome Cognome", or the surname alone. */
export const playerName = (p: Pick<Player, "firstName" | "lastName">) =>
  p.firstName?.trim() ? `${p.firstName.trim()} ${p.lastName}` : p.lastName;

// ── rights (billing area, my_entitlements) ────────────────────────────────

/** A right of an organisation on a module (docs/TRAINMIND_SCORPORO.md §12). */
export interface Entitlement {
  orgId: string;
  module: Module;
  tier: Tier;
  status: "trialing" | "active" | "grace" | "expired";
  validUntil: string | null;
  seats: number | null;
  /** Usable now (trialing, active or in grace, not past its end). Expired = read only. */
  active: boolean;
  /** Limits of the tier (-1 = unlimited). */
  limits: Limits;
}

export const entitlementFromRow = (r: Row): Entitlement => ({
  orgId: r.org_id as string,
  module: r.module as Module,
  tier: r.tier as Tier,
  status: r.status as Entitlement["status"],
  validUntil: (r.valid_until as string | null) ?? null,
  seats: (r.seats as number | null) ?? null,
  active: r.active === true,
  limits: (r.limits as Limits | null) ?? {},
});

// ── Train: sessions (block 5) ───────────────────────────────────────────

/** What Train adds to a training event: MD day, planned RPE, focus, content (`session/n` document). */
export interface TrainSession {
  eventId: string;
  md: string | null;
  plannedRpe: number | null;
  focus: string | null;
  /** Versioned document (`session/1` today): read it with `readSessionDoc` of @trama/method. */
  doc: unknown;
  /** How the exercises went (TrainMind's «Dopo»), beside the document. */
  outcome?: SessionOutcome;
  /**
   * Raised by the database whenever md, planned RPE, focus or document change (C2), never by the outcome: saves pass
   * the version they read and a different one is a `ConflictError`.
   */
  version?: number;
}

/** «Funzionato» or «da rivedere». */
export type ExerciseRating = "good" | "review";
/** One exercise after the session: done (default yes) and the coach's rating. */
export interface ExerciseOutcome {
  done?: boolean;
  rating?: ExerciseRating;
}
/** The exercises' outcome by "<group>:<item>" (the keys of the field timers). */
export interface SessionOutcome {
  items: Record<string, ExerciseOutcome>;
  /** TrainMind's «Stato»: the session was held («Svolta»); absent = to be done. */
  status?: "done";
}

/** An outcome as stored, kept to what is known (other keys and values dropped). */
export function readOutcome(raw: unknown): SessionOutcome {
  const items = (raw as { items?: unknown } | null)?.items;
  const out: SessionOutcome = { items: {} };
  if ((raw as { status?: unknown } | null)?.status === "done") out.status = "done";
  if (!items || typeof items !== "object") return out;
  for (const [k, v] of Object.entries(items as Record<string, unknown>).slice(0, 200)) {
    if (!/^[\w-]{1,40}:[\w-]{1,40}$/.test(k) || !v || typeof v !== "object") continue;
    const o = v as ExerciseOutcome;
    const one: ExerciseOutcome = {};
    if (o.done === false) one.done = false;
    if (o.rating === "good" || o.rating === "review") one.rating = o.rating;
    if (Object.keys(one).length) out.items[k] = one;
  }
  return out;
}

/** True when an outcome carries something worth storing (a status or an exercise's result). */
export const hasOutcome = (o: SessionOutcome) => o.status === "done" || Object.keys(o.items).length > 0;

/** Uses of a library exercise in sessions already held (TrainMind's `usi`, `ultimoUso`, `valutazione`). */
export interface DrillUsage {
  drillId: string;
  uses: number;
  lastUsed: string | null;
  rating: ExerciseRating | null;
}

export const sessionFromRow = (r: Row): TrainSession => ({
  eventId: r.event_id as string,
  md: (r.md as string | null) ?? null,
  plannedRpe: (r.planned_rpe as number | null) ?? null,
  focus: (r.focus as string | null) ?? null,
  doc: r.doc ?? null,
  ...(r.outcome ? { outcome: readOutcome(r.outcome) } : {}),
  ...(typeof r.version === "number" ? { version: r.version } : {}),
});

// ── Train: consents and wellness (F3, block 5b) ─────────────────────────

export type ConsentKind = "wellness" | "video";
export interface Consent {
  id: string;
  playerId: string;
  kind: ConsentKind;
  grantedAs: "player" | "guardian" | "staff";
  policyVersion: string;
  grantedAt: string;
  revokedAt: string | null;
}

export const consentFromRow = (r: Row): Consent => ({
  id: r.id as string,
  playerId: r.player_id as string,
  kind: r.kind as ConsentKind,
  grantedAs: r.granted_as as Consent["grantedAs"],
  policyVersion: r.policy_version as string,
  grantedAt: r.granted_at as string,
  revokedAt: (r.revoked_at as string | null) ?? null,
});

/** Hooper wellness of a day (1 = very good … 7 = very bad); health data, staff sees it only with consent. */
export interface Wellness {
  playerId: string;
  day: string;
  sleep: number;
  stress: number;
  fatigue: number;
  soreness: number;
  note: string | null;
  source: "player" | "staff";
}

export const wellnessFromRow = (r: Row): Wellness => ({
  playerId: r.player_id as string,
  day: r.day as string,
  sleep: r.sleep as number,
  stress: r.stress as number,
  fatigue: r.fatigue as number,
  soreness: r.soreness as number,
  note: (r.note as string | null) ?? null,
  source: r.source as Wellness["source"],
});

// ── Library of exercises (block 6) ──────────────────────────────────────

/** An exercise of the organisation's library: texts (an `Exercise` of @trama/method) and drawing (`board/n`). */
export interface Drill {
  id: string;
  orgId: string;
  name: string;
  category: string | null;
  phase: string | null;
  minutes: number | null;
  /** The other texts of the exercise (space, players, description, coaching…). */
  exercise: Record<string, unknown>;
  board: unknown;
  version: number;
  updatedAt: string;
  /** Tags for the suggestions (F2), null when the exercise has none. */
  tags: DrillTags | null;
}

/** Tags of a library exercise (F2): same shape as `DrillTags` of @trama/method. */
export interface DrillTags {
  objective: "technical" | "tactical" | "physical" | "mixed" | null;
  loadLevel: number | null;
  playersMin: number | null;
  playersMax: number | null;
  /** MD offsets −4 … +3 (0 = match day). */
  mdDays: number[];
  categories: string[];
  principleIds: string[];
}

function tagsFromRow(r: Row): DrillTags | null {
  const raw = r.drill_meta as Row | Row[] | null | undefined;
  const m = Array.isArray(raw) ? raw[0] : raw;
  const principleIds = ((r.drill_principles as Row[] | null) ?? []).map((x) => x.principle_id as string);
  if (!m && !principleIds.length) return null;
  return {
    objective: ((m?.objective as string | null) ?? null) as DrillTags["objective"],
    loadLevel: (m?.load_level as number | null) ?? null,
    playersMin: (m?.players_min as number | null) ?? null,
    playersMax: (m?.players_max as number | null) ?? null,
    mdDays: (m?.md_days as number[] | null) ?? [],
    categories: (m?.categories as string[] | null) ?? [],
    principleIds,
  };
}

export const drillFromRow = (r: Row): Drill => ({
  id: r.id as string,
  orgId: r.org_id as string,
  name: r.name as string,
  category: (r.category as string | null) ?? null,
  phase: (r.phase as string | null) ?? null,
  minutes: (r.minutes as number | null) ?? null,
  exercise: (r.exercise as Record<string, unknown> | null) ?? {},
  board: r.board ?? null,
  version: r.version as number,
  updatedAt: r.updated_at as string,
  tags: tagsFromRow(r),
});

// ── Train F1: game model, season, cycles ────────────────────────────────

export type GamePhase = "possession" | "non_possession" | "transition_pos" | "transition_neg" | "set_pieces";

export interface Principle {
  id: string;
  orgId: string;
  parentId: string | null;
  phase: GamePhase;
  name: string;
  description: string | null;
  sort: number;
}

export const principleFromRow = (r: Row): Principle => ({
  id: r.id as string,
  orgId: r.org_id as string,
  parentId: (r.parent_id as string | null) ?? null,
  phase: r.phase as GamePhase,
  name: r.name as string,
  description: (r.description as string | null) ?? null,
  sort: (r.sort as number | null) ?? 0,
});

export interface Cycle {
  id: string;
  seasonId: string;
  name: string;
  startsOn: string;
  endsOn: string;
  goals: string | null;
  /** Highlighted principles (1–6) with their weight 1–3. */
  principles: { principleId: string; weight: number }[];
}

export interface Season {
  id: string;
  teamId: string;
  name: string;
  startsOn: string;
  endsOn: string;
  /** In date order. */
  cycles: Cycle[];
}

export const cycleFromRow = (r: Row): Cycle => ({
  id: r.id as string,
  seasonId: r.season_id as string,
  name: r.name as string,
  startsOn: r.starts_on as string,
  endsOn: r.ends_on as string,
  goals: (r.goals as string | null) ?? null,
  principles: ((r.cycle_principles as Row[] | null) ?? []).map((x) => ({
    principleId: x.principle_id as string,
    weight: x.weight as number,
  })),
});

export const seasonFromRow = (r: Row): Season => ({
  id: r.id as string,
  teamId: r.team_id as string,
  name: r.name as string,
  startsOn: r.starts_on as string,
  endsOn: r.ends_on as string,
  cycles: ((r.cycles as Row[] | null) ?? []).map(cycleFromRow).sort((a, b) => a.startsOn.localeCompare(b.startsOn)),
});

// ── Trama Squad base (docs/SQUAD_BASE.md) ──────────────────────────────

export type CallupResponse = "pending" | "yes" | "no" | "maybe";

export interface Callup {
  eventId: string;
  playerId: string;
  response: CallupResponse;
  note: string | null;
  respondedAt: string | null;
  /** Who answered last, when the database says it (players' app, docs/PIANO_GIOCATORI.md G3). */
  source?: "staff" | "player" | "guardian";
}

export const callupFromRow = (r: Row): Callup => ({
  eventId: r.event_id as string,
  playerId: r.player_id as string,
  response: r.response as CallupResponse,
  note: (r.note as string | null) ?? null,
  respondedAt: (r.responded_at as string | null) ?? null,
  ...(r.response_source ? { source: r.response_source as "staff" | "player" | "guardian" } : {}),
});

/** Line-up of a match, `lineup/1`: player id per place of the system ("" empty), bench, captain. */
export interface LineupDoc {
  schema: "lineup/1";
  system: string;
  slots: string[];
  bench: string[];
  captain?: string;
}

export interface MatchPlayer {
  eventId: string;
  playerId: string;
  goals: number;
  assists: number;
  yellow: number;
  red: boolean;
}

export const matchPlayerFromRow = (r: Row): MatchPlayer => ({
  eventId: r.event_id as string,
  playerId: r.player_id as string,
  goals: (r.goals as number) ?? 0,
  assists: (r.assists as number) ?? 0,
  yellow: (r.yellow as number) ?? 0,
  red: r.red === true,
});

export interface DisciplineRuleRow {
  yellowLimit: number;
  redMatches: number;
}

// ── Train F9 and F4: quick ratings, evaluations ─────────────────────────

export interface SessionRating {
  eventId: string;
  playerId: string;
  rater: string;
  /** 1 below, 2 in line, 3 above. */
  value: number;
  principleId: string | null;
}

export const ratingFromRow = (r: Row): SessionRating => ({
  eventId: r.event_id as string,
  playerId: r.player_id as string,
  rater: r.rater as string,
  value: r.value as number,
  principleId: (r.principle_id as string | null) ?? null,
});

export interface EvaluationCriterion {
  id: string;
  label: string;
  group: "technical" | "tactical" | "physical" | "attitude";
}

export interface EvaluationTemplate {
  id: string;
  orgId: string;
  name: string;
  criteria: EvaluationCriterion[];
}

export const templateFromRow = (r: Row): EvaluationTemplate => ({
  id: r.id as string,
  orgId: r.org_id as string,
  name: r.name as string,
  criteria: (r.criteria as EvaluationCriterion[]) ?? [],
});

export interface Evaluation {
  id: string;
  playerId: string;
  templateId: string | null;
  criteria: EvaluationCriterion[];
  evaluatedOn: string;
  scores: Record<string, number>;
  note: string | null;
  shared: boolean;
}

export const evaluationFromRow = (r: Row): Evaluation => ({
  id: r.id as string,
  playerId: r.player_id as string,
  templateId: (r.template_id as string | null) ?? null,
  criteria: (r.template_snapshot as EvaluationCriterion[]) ?? [],
  evaluatedOn: r.evaluated_on as string,
  scores: (r.scores as Record<string, number>) ?? {},
  note: (r.note as string | null) ?? null,
  shared: r.shared_with_player === true,
});

// ── Train F6: field mode ────────────────────────────────────────────────

export type FieldOpKind = "attendance" | "timer" | "group_move" | "rpe" | "rating" | "note";

/** An action taken on the pitch, queued on the device and applied once (`apply_field_ops`). */
export interface FieldOp {
  /** Generated on the device (uuid). */
  opId: string;
  deviceId: string;
  /** Device time (ISO): order of the actions; the latest wins on the same attendance. */
  clientAt: string;
  kind: FieldOpKind;
  payload: Record<string, unknown> & { eventId: string };
}

export interface FieldOpResult {
  opId: string;
  result: "applied" | "duplicate" | "rejected";
  reason?: string | null;
}

export interface SessionTimer {
  eventId: string;
  itemId: string;
  groupId: string;
  seconds: number;
}

// ── Train F5: shared links ──────────────────────────────────────────────

export interface ShareLink {
  slug: string;
  kind: "session" | "week";
  targetId: string;
  targetRef: string | null;
  expiresAt: string;
  revokedAt: string | null;
}

/** What a session link shows (publishable fields only). */
export interface SharedSession {
  kind: "session";
  team: string;
  title: string | null;
  startsAt: string;
  durationMin: number | null;
  location: string | null;
  focus: string | null;
  md: string | null;
  groups: { name: string; items: Record<string, unknown>[] }[];
}

/** What a week link shows to the sporting director: counts and means, never names. */
export interface SharedWeek {
  kind: "week";
  team: string;
  monday: string;
  events: {
    kind: "training" | "match" | "other";
    startsAt: string;
    durationMin: number | null;
    title: string | null;
    opponent: string | null;
    goalsFor: number | null;
    goalsAgainst: number | null;
    md: string | null;
    plannedRpe: number | null;
    focus: string | null;
    exercises: { name: string; minutes: number; principle: string | null }[];
    present: number;
    taken: number;
    rpes: number[];
  }[];
}

// ── F11: staff invitations ──────────────────────────────────────────────

export interface InviteInfo {
  team: string;
  role: "coach" | "staff" | "viewer";
  staffFunction: StaffFunction | null;
  expiresAt: string;
}

// ── Parity with TrainMind: the team's method, week plan and post-match review ──

/** A week of Train: the tactical plan and, after the match, the review (documents of `@trama/method`). */
export interface TrainWeek {
  teamId: string;
  /** The Monday, ISO date. */
  weekStart: string;
  plan: WeekPlan;
  review: MatchReview | null;
  /** Raised by the database when plan or review change (C2); missing on a week never saved. */
  version?: number;
}

/**
 * Someone else saved the same thing after it was read (C2): the app asks «Ricarica» or «Tieni la mia», never
 * overwrites in silence. Thrown by the saves that get the version they read.
 */
export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}

/**
 * The version a save expects (C2): the one read, `null` when nothing was read (the row must not exist yet: a first
 * save), `undefined` to write without the check (imports and restores of new rows only).
 */
export type Expected = number | null | undefined;

/** A message of the assistant's conversation (kept per user and team). */
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  /** The week (Monday) an answer was about: its proposed changes apply there. */
  week?: string;
  /** How many of the proposed changes were applied (set once the coach applies them). */
  applied?: number;
}

/** At most the last 60 messages, texts capped (the database caps the size too). */
export function cleanChat(list: unknown): ChatMessage[] {
  return (Array.isArray(list) ? list : [])
    .filter(
      (m): m is ChatMessage =>
        !!m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content !== "",
    )
    .slice(-60)
    .map((m) => ({
      role: m.role,
      content: m.content.slice(0, 12000),
      ...(typeof m.week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(m.week) ? { week: m.week } : {}),
      ...(Number.isInteger(m.applied) && (m.applied as number) >= 0 ? { applied: m.applied } : {}),
    }));
}

/** A session of a saved week model (23/11): day 0 = Monday, the time, Train's fields and the document. */
export interface WeekModelSession {
  day: number;
  time: string;
  minutes: number | null;
  title: string | null;
  md: string | null;
  plannedRpe: number | null;
  focus: string | null;
  /** The session document (`session/2`), without the teams of the day; null for an empty session. */
  doc: unknown;
}

export interface WeekModel {
  id: string;
  teamId: string;
  name: string;
  sessions: WeekModelSession[];
  updatedAt: string;
}

/** The sessions of a model as stored, kept in range (at most 14, days 0–6, times HH:MM). */
export function readModelSessions(raw: unknown): WeekModelSession[] {
  return (Array.isArray(raw) ? raw : []).slice(0, 14).flatMap((x): WeekModelSession[] => {
    const s = x as Partial<WeekModelSession> | null;
    if (!s || !Number.isInteger(s.day) || (s.day as number) < 0 || (s.day as number) > 6) return [];
    const num = (v: unknown, lo: number, hi: number) =>
      typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : null;
    return [
      {
        day: s.day as number,
        time: typeof s.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s.time) ? s.time : "18:00",
        minutes: num(s.minutes, 1, 600),
        title: typeof s.title === "string" ? s.title.slice(0, 200) : null,
        md: typeof s.md === "string" ? s.md : null,
        plannedRpe: num(s.plannedRpe, 1, 10),
        focus: typeof s.focus === "string" ? s.focus.slice(0, 500) : null,
        doc: s.doc && typeof s.doc === "object" ? s.doc : null,
      },
    ];
  });
}

/** A saved conversation of the assistant (TrainMind's «Storico»): the person's own, at most `MAX_CHAT_THREADS`. */
export interface ChatThreadSummary {
  id: string;
  title: string;
  updatedAt: string;
}
export interface ChatThread extends ChatThreadSummary {
  messages: ChatMessage[];
}
export const MAX_CHAT_THREADS = 30;

/** The title of a conversation: its first question, on one line (empty when there is none yet). */
export function chatTitle(messages: readonly ChatMessage[]): string {
  const first = messages.find((m) => m.role === "user")?.content ?? "";
  return first.replace(/\s+/g, " ").trim().slice(0, 70);
}

/** A player added to one session only (TrainMind's `ospiti`): name and positions, not in the squad. */
export interface SessionGuest {
  id: string;
  eventId: string;
  name: string;
  positions: string[];
}

export interface StandingRow {
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  /** The team's own row. */
  ours: boolean;
}

/** The league table (TrainMind's `classifica`), as the coach copies it. */
export interface Standings {
  /** Free label, e.g. «Dopo la 10ª giornata». */
  updated: string;
  note: string;
  rows: StandingRow[];
}

const int0 = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(999, Math.round(n))) : 0;
};

/** A stored table, kept in range (at most 40 rows, one «ours»). */
export function readStandings(raw: unknown): Standings {
  const d = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  let ours = false;
  const rows = (Array.isArray(d.rows) ? d.rows : [])
    .map((r) => {
      const x = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
      const row: StandingRow = {
        team: typeof x.team === "string" ? x.team.trim().slice(0, 80) : "",
        played: int0(x.played),
        won: int0(x.won),
        drawn: int0(x.drawn),
        lost: int0(x.lost),
        goalsFor: int0(x.goalsFor),
        goalsAgainst: int0(x.goalsAgainst),
        points: int0(x.points),
        ours: x.ours === true && !ours,
      };
      if (row.ours) ours = true;
      return row;
    })
    .filter((r) => r.team)
    .slice(0, 40);
  return {
    updated: typeof d.updated === "string" ? d.updated.slice(0, 80) : "",
    note: typeof d.note === "string" ? d.note.slice(0, 500) : "",
    rows,
  };
}

/** TrainMind's `squadra/classifica` as Trama's table. */
export function standingsFromTrainMind(raw: unknown): Standings {
  const c = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return readStandings({
    updated: c.aggiornata,
    note: c.nota,
    rows: (Array.isArray(c.righe) ? c.righe : []).map((r: Record<string, unknown>) => ({
      team: r.squadra,
      played: r.g,
      won: r.v,
      drawn: r.n,
      lost: r.p,
      goalsFor: r.gf,
      goalsAgainst: r.gs,
      points: r.pt,
      ours: r.nostra === true,
    })),
  });
}

// ── Trama Squad: match plan (docs/SQUAD_BASE.md §4) ─────────────────────

export interface PlanConcept {
  title: string;
  text: string;
}

export interface PlanDiagram {
  id: string;
  title: string;
  section: "play" | "setPieces";
  note: string;
  /** A Trama Board document (`board/n`), read with `migrate` of board-core. */
  board: unknown;
}

/** `match-plan/1`: what the coach gives the players before a match, on top of the line-up. */
export interface MatchPlan {
  schema: "match-plan/1";
  viceCaptain?: string;
  /** Short names on the pitch («Nico», «Preso»), by player id. */
  labels: Record<string, string>;
  concepts: PlanConcept[];
  diagrams: PlanDiagram[];
  /** Penalty takers in order. */
  penalties: string[];
  notes: string;
}

export const MAX_PLAN_DIAGRAMS = 12;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** A stored plan, kept in range (unknown keys dropped); a new plan when `raw` is not one. */
export function readMatchPlan(raw: unknown, defaults: PlanConcept[] = []): MatchPlan {
  const d = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const labels: Record<string, string> = {};
  for (const [k, v] of Object.entries((d.labels && typeof d.labels === "object" ? d.labels : {}) as object))
    if (typeof v === "string" && v.trim()) labels[k] = v.trim().slice(0, 24);
  const concepts = Array.isArray(d.concepts)
    ? d.concepts
        .map((c: Record<string, unknown>) => ({ title: str(c?.title, 120), text: str(c?.text, 2000) }))
        .filter((c) => c.title || c.text)
        .slice(0, 12)
    : defaults;
  const diagrams = (Array.isArray(d.diagrams) ? d.diagrams : [])
    .filter((x: Record<string, unknown>) => x && typeof x === "object" && x.board && typeof x.id === "string")
    .map((x: Record<string, unknown>) => ({
      id: String(x.id).slice(0, 40),
      title: str(x.title, 120),
      section: x.section === "setPieces" ? ("setPieces" as const) : ("play" as const),
      note: str(x.note, 1500),
      board: x.board,
    }))
    .slice(0, MAX_PLAN_DIAGRAMS);
  return {
    schema: "match-plan/1",
    ...(typeof d.viceCaptain === "string" && d.viceCaptain ? { viceCaptain: d.viceCaptain } : {}),
    labels,
    concepts,
    diagrams,
    penalties: (Array.isArray(d.penalties) ? d.penalties : [])
      .filter((x): x is string => typeof x === "string")
      .slice(0, 11),
    notes: str(d.notes, 3000),
  };
}

// ── Match → Train link (docs/MATCH_TRAIN_COLLEGAMENTO.md) ───────────────

/** A match analysed in Trama Match: counts by principle and outcome, nothing personal. */
export interface MatchAnalysis extends AnalysedMatch {
  teamId: string;
  competition: string | null;
  scoreFor: number | null;
  scoreAgainst: number | null;
}

/**
 * «Da fare» in Oggi (24/11): a task the staff wrote (`text`, optional day `due`, `doneAt` once ticked) or what the
 * staff did with an automatic item of the list (`key`, e.g. `result:<event id>`: `snoozedUntil` = put off to that
 * day, `doneAt` = ignored).
 */
export interface TeamTodo {
  id: string;
  teamId: string;
  key: string | null;
  text: string | null;
  due: string | null;
  snoozedUntil: string | null;
  doneAt: string | null;
  updatedAt: string;
}

/** A written task (`text`) or the state of an automatic item (`key`): exactly one of the two. */
export type TeamTodoInput =
  | { text: string; due?: string | null; snoozedUntil?: string | null; doneAt?: string | null }
  | { key: string; snoozedUntil?: string | null; doneAt?: string | null };

const TODO_KEY = /^[a-z]+:[A-Za-z0-9_-]{1,80}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The columns of a todo as stored; throws (in Italian) when the input is not a valid todo. */
export function cleanTodo(input: TeamTodoInput): {
  key: string | null;
  text: string | null;
  due: string | null;
  snoozed_until: string | null;
  done_at: string | null;
} {
  const day = (v: string | null | undefined) => (typeof v === "string" && DAY.test(v) ? v : null);
  const doneAt = typeof input.doneAt === "string" && input.doneAt ? input.doneAt : null;
  if ("key" in input) {
    if (!TODO_KEY.test(input.key)) throw new Error(it.errors.todoKey);
    return { key: input.key, text: null, due: null, snoozed_until: day(input.snoozedUntil), done_at: doneAt };
  }
  const text = input.text.trim().slice(0, 300);
  if (!text) throw new Error(it.errors.todoText);
  return { key: null, text, due: day(input.due), snoozed_until: day(input.snoozedUntil), done_at: doneAt };
}
