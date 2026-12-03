/**
 * Accounts of players and guardians (docs/PIANO_GIOCATORI.md, corsia 6, G1), behind the per-organisation switch
 * `players` that only Stefano turns on from the SQL editor. The database decides everything (migration
 * 20261203120000_players_accounts.sql); this module maps rows, mirrors the age rules for the interface and turns
 * errors into Italian.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { it } from "./it";
import { coreError } from "./supabase";
import type { ConsentKind } from "./types";

export type OrgFeature = "players" | "clips";
export type PlayerRole = "player" | "guardian";

export interface ActiveConsent {
  kind: ConsentKind;
  grantedAs: "player" | "guardian" | "staff";
  grantedAt: string;
  policyVersion: string;
}

export interface PlayerInviteInfo {
  team: string;
  /** First name and initial of the surname, «Marco R.». */
  player: string;
  role: PlayerRole;
  expiresAt: string;
}

export interface PlayerAccounts {
  playerId: string;
  adult: boolean;
  minAge: number | null;
  accounts: { userId: string; role: PlayerRole; name: string | null }[];
  invites: { slug: string; role: PlayerRole; expiresAt: string }[];
  consents: ActiveConsent[];
}

export interface MyPlayer {
  playerId: string;
  firstName: string | null;
  lastName: string;
  number: number | null;
  teamId: string;
  teamName: string;
  orgId: string;
  /** How I am linked: the player themself or a guardian. */
  role: PlayerRole;
  adult: boolean;
  consents: ActiveConsent[];
  /** The notice version consents must name now. */
  policyVersion: string;
}

/** What the player's app shows today (`my_day`): never the values of past days. */
export interface MyDay {
  day: string;
  wellnessConsent: boolean;
  wellnessDone: boolean;
  events: {
    id: string;
    kind: "match" | "training" | "other";
    title: string | null;
    startsAt: string;
    endsAt: string;
    status: string | null;
    rpe: number | null;
    rpeSource: "player" | "staff" | null;
    rpeOpen: boolean;
  }[];
}

export interface WellnessAnswers {
  sleep: number;
  stress: number;
  fatigue: number;
  soreness: number;
}

export interface PushKeys {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** A call-up as the player's app sees it (`my_callups`): the match and the answer, never line-up or staff notes. */
export interface MyCallup {
  eventId: string;
  startsAt: string;
  title: string | null;
  location: string | null;
  opponent: string | null;
  home: boolean | null;
  competition: string | null;
  response: "pending" | "yes" | "no" | "maybe";
  note: string | null;
  respondedAt: string | null;
  source: "staff" | "player" | "guardian" | null;
  /** Before kick-off: the answer can still change. */
  open: boolean;
}

export interface PlayersApi {
  orgFeatures(orgId: string): Promise<OrgFeature[]>;
  createInvite(playerId: string, role: PlayerRole): Promise<string>;
  revokeInvite(slug: string): Promise<void>;
  inviteInfo(slug: string): Promise<PlayerInviteInfo | null>;
  acceptInvite(slug: string): Promise<string>;
  revokeAccess(playerId: string, userId: string): Promise<void>;
  accounts(teamId: string): Promise<PlayerAccounts[]>;
  myPlayers(): Promise<MyPlayer[]>;
  grantConsent(playerId: string, kind: ConsentKind, policyVersion: string): Promise<void>;
  revokeConsent(playerId: string, kind: ConsentKind): Promise<void>;
  myDay(playerId: string): Promise<MyDay | null>;
  submitRpe(eventId: string, playerId: string, rpe: number): Promise<void>;
  submitWellness(playerId: string, day: string, answers: WellnessAnswers): Promise<void>;
  savePushSubscription(keys: PushKeys): Promise<void>;
  deletePushSubscription(endpoint: string): Promise<void>;
  myCallups(playerId: string): Promise<MyCallup[]>;
  respondCallup(eventId: string, playerId: string, response: "yes" | "no" | "maybe", note: string): Promise<void>;
  /** Queues the «you have been called up» reminder for the accounts of the pending players; how many. */
  notifyCallup(eventId: string): Promise<number>;
  /** Whether the signed-in user is staff (owner, coach, staff, viewer) somewhere: then the suite opens, not the player's app. */
  staffSomewhere(): Promise<boolean>;
}

// ── age rules (same as private.player_min_age / is_adult) ───────────────

/** Youngest possible age in `year` (Europe/Rome) from the birth year; null without it. */
export function minAge(birthYear: number | null | undefined, year: number): number | null {
  return birthYear == null ? null : year - birthYear - 1;
}

/** Adult for sure: 18 even if born on 31 December. Without the year: a minor. */
export const isAdult = (birthYear: number | null | undefined, year: number): boolean =>
  (minAge(birthYear, year) ?? 0) >= 18;

/** An own account only from 14 for sure (docs/PIANO_GIOCATORI.md §0.4). */
export const canOwnAccount = (birthYear: number | null | undefined, year: number): boolean =>
  (minAge(birthYear, year) ?? 0) >= 14;

/** The current year in Europe/Rome. */
export const romeYear = (now = new Date()): number =>
  Number(new Intl.DateTimeFormat("en", { timeZone: "Europe/Rome", year: "numeric" }).format(now));

// ── Supabase ───────────────────────────────────────────────────────────

interface DbError {
  message: string;
  code?: string;
}

/** The functions of the migration raise messages written for people, also with the «forbidden» code. */
const OWN =
  /account dei giocatori|14 anni|genitore|informativa|staff di questa squadra|già collegato|invito|finiti|Trama Train|RPE|consenso|promemoria|allenamento|convocat|già iniziata|risposta|nota della convocazione/;
function playersError(error: DbError): Error {
  return OWN.test(error.message ?? "") ? new Error(error.message) : coreError(error);
}

const consentOf = (r: Record<string, unknown>): ActiveConsent => ({
  kind: r.kind as ConsentKind,
  grantedAs: r.grantedAs as ActiveConsent["grantedAs"],
  grantedAt: r.grantedAt as string,
  policyVersion: r.policyVersion as string,
});

export class SupabasePlayers implements PlayersApi {
  constructor(private readonly db: SupabaseClient) {}

  private async rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
    const { data, error } = await this.db.rpc(fn, args);
    if (error) throw playersError(error);
    return data as T;
  }

  async orgFeatures(orgId: string) {
    return ((await this.rpc<string[] | null>("org_features", { p_org: orgId })) ?? []) as OrgFeature[];
  }
  createInvite(playerId: string, role: PlayerRole) {
    return this.rpc<string>("create_player_invite", { p_player: playerId, p_role: role });
  }
  async revokeInvite(slug: string) {
    await this.rpc("revoke_player_invite", { p_slug: slug });
  }
  async inviteInfo(slug: string) {
    return (await this.rpc<PlayerInviteInfo | null>("player_invite_info", { p_slug: slug })) ?? null;
  }
  acceptInvite(slug: string) {
    return this.rpc<string>("accept_player_invite", { p_slug: slug });
  }
  async revokeAccess(playerId: string, userId: string) {
    await this.rpc("revoke_player_access", { p_player: playerId, p_user: userId });
  }
  async accounts(teamId: string) {
    const rows = (await this.rpc<Record<string, unknown>[] | null>("player_accounts", { p_team: teamId })) ?? [];
    return rows.map((r) => ({
      playerId: r.playerId as string,
      adult: Boolean(r.adult),
      minAge: (r.minAge as number | null) ?? null,
      accounts: (r.accounts as PlayerAccounts["accounts"]) ?? [],
      invites: (r.invites as PlayerAccounts["invites"]) ?? [],
      consents: ((r.consents as Record<string, unknown>[]) ?? []).map(consentOf),
    }));
  }
  async myPlayers() {
    const rows = (await this.rpc<Record<string, unknown>[] | null>("my_players")) ?? [];
    return rows.map((r) => ({
      playerId: r.playerId as string,
      firstName: (r.firstName as string | null) ?? null,
      lastName: r.lastName as string,
      number: (r.number as number | null) ?? null,
      teamId: r.teamId as string,
      teamName: r.teamName as string,
      orgId: r.orgId as string,
      role: r.role as PlayerRole,
      adult: Boolean(r.adult),
      consents: ((r.consents as Record<string, unknown>[]) ?? []).map(consentOf),
      policyVersion: r.policyVersion as string,
    }));
  }
  async grantConsent(playerId: string, kind: ConsentKind, policyVersion: string) {
    await this.rpc("grant_consent", { p_player: playerId, p_kind: kind, p_policy_version: policyVersion });
  }
  async revokeConsent(playerId: string, kind: ConsentKind) {
    await this.rpc("revoke_consent", { p_player: playerId, p_kind: kind });
  }
  async myDay(playerId: string) {
    return (await this.rpc<MyDay | null>("my_day", { p_player: playerId })) ?? null;
  }
  async submitRpe(eventId: string, playerId: string, rpe: number) {
    await this.rpc("submit_rpe", { p_event: eventId, p_player: playerId, p_rpe: rpe });
  }
  async submitWellness(playerId: string, day: string, a: WellnessAnswers) {
    await this.rpc("submit_wellness", {
      p_player: playerId,
      p_day: day,
      p_sleep: a.sleep,
      p_stress: a.stress,
      p_fatigue: a.fatigue,
      p_soreness: a.soreness,
    });
  }
  async savePushSubscription(k: PushKeys) {
    await this.rpc("save_push_subscription", { p_endpoint: k.endpoint, p_p256dh: k.p256dh, p_auth: k.auth });
  }
  async deletePushSubscription(endpoint: string) {
    await this.rpc("delete_push_subscription", { p_endpoint: endpoint });
  }
  async myCallups(playerId: string) {
    return ((await this.rpc<MyCallup[] | null>("my_callups", { p_player: playerId })) ?? []).map((c) => ({
      ...c,
      source: c.source ?? null,
    }));
  }
  async respondCallup(eventId: string, playerId: string, response: "yes" | "no" | "maybe", note: string) {
    await this.rpc("respond_callup", {
      p_event: eventId,
      p_player: playerId,
      p_response: response,
      p_note: note || null,
    });
  }
  notifyCallup(eventId: string) {
    return this.rpc<number>("notify_callup", { p_event: eventId });
  }
  async staffSomewhere() {
    const { data: auth } = await this.db.auth.getUser();
    if (!auth.user) return false;
    const { data, error } = await this.db
      .from("members")
      .select("role")
      .eq("user_id", auth.user.id)
      .in("role", ["owner", "coach", "staff", "viewer"])
      .limit(1);
    if (error) throw playersError(error);
    return (data ?? []).length > 0;
  }
}

// ── in memory (no account backend: the switch is off unless a test turns it on) ──

export class MemoryPlayers implements PlayersApi {
  /** Organisations with the switch on (tests only). */
  readonly on = new Set<string>();
  private mine: MyPlayer[] = [];

  /** For tests: the players linked to the signed-in user. */
  link(p: MyPlayer) {
    this.mine.push(p);
  }

  async orgFeatures(orgId: string) {
    return this.on.has(orgId) ? (["players"] as OrgFeature[]) : [];
  }
  async createInvite(): Promise<string> {
    throw new Error(it.players.off);
  }
  async revokeInvite() {}
  async inviteInfo() {
    return null;
  }
  async acceptInvite(): Promise<string> {
    throw new Error(it.players.off);
  }
  async revokeAccess() {}
  async accounts() {
    return [];
  }
  async myPlayers() {
    return this.mine.filter((p) => this.on.has(p.orgId)).map((p) => ({ ...p, consents: [...p.consents] }));
  }
  async grantConsent(playerId: string, kind: ConsentKind, policyVersion: string) {
    const p = this.mine.find((x) => x.playerId === playerId && this.on.has(x.orgId));
    if (!p) throw new Error(it.errors.forbidden);
    if (policyVersion !== p.policyVersion) throw new Error(it.players.policyChanged);
    if (p.role === "player" && !p.adult) throw new Error(it.players.minorConsent);
    if (!p.consents.some((c) => c.kind === kind))
      p.consents.push({ kind, grantedAs: p.role, grantedAt: new Date().toISOString(), policyVersion });
  }
  async revokeConsent(playerId: string, kind: ConsentKind) {
    const p = this.mine.find((x) => x.playerId === playerId && this.on.has(x.orgId));
    if (!p || (p.role === "player" && !p.adult)) throw new Error(it.errors.forbidden);
    p.consents = p.consents.filter((c) => c.kind !== kind);
  }
  async myDay() {
    return null;
  }
  async submitRpe() {
    throw new Error(it.players.off);
  }
  async submitWellness() {
    throw new Error(it.players.off);
  }
  async savePushSubscription() {
    throw new Error(it.players.off);
  }
  async deletePushSubscription() {}
  async myCallups() {
    return [];
  }
  async respondCallup() {
    throw new Error(it.players.off);
  }
  async notifyCallup(): Promise<number> {
    throw new Error(it.players.off);
  }
  async staffSomewhere() {
    return true;
  }
}
