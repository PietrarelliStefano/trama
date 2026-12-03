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
  /account dei giocatori|14 anni|genitore|informativa|staff di questa squadra|già collegato|invito|finiti|Trama Train/;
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
  async staffSomewhere() {
    return true;
  }
}
