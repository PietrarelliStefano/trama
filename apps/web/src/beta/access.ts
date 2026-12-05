/**
 * Invite-only beta (docs/BETA_INVITO.md, lane 8, block 2): the signed-in account's access and its waiting-list row, the
 * administrator's invitations and waiting list. The database decides (20261204150000_beta_invite); this only reads and asks.
 * Pure and the account's own calls; the administrator's, with demo rows without accounts, are in inviteAdmin.ts.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export type AccessMode = "invite" | "open";
export type WaitStatus = "waiting" | "invited" | "dismissed";

export interface MyAccess {
  admitted: boolean;
  mode: AccessMode;
  /** A player or guardian account: it goes to its own pages, not to the waiting list. */
  player: boolean;
  waitlist: { since: string; status: WaitStatus } | null;
}

export const ROLES = ["coach", "assistant", "fitness", "analyst", "other"] as const;
export const CATEGORIES = ["grassroots", "youth", "u19", "senior_amateur", "other"] as const;
export type WaitRole = (typeof ROLES)[number];
export type WaitCategory = (typeof CATEGORIES)[number];

export interface WaitForm {
  role: WaitRole | "";
  category: WaitCategory | "";
  expectation: string;
}

export const EXPECTATION_MAX = 280;

export interface Invite {
  email: string;
  cohort: string;
  note: string | null;
  invitedAt: string;
  usedAt: string | null;
  used: boolean;
}

export interface WaitRow {
  /** `account`: asked from the app (has a user); `site`: asked from the site without an account (docs/BETA_INVITO.md §10). */
  kind: "account" | "site";
  /** Null for a request from the site. */
  userId: string | null;
  /** An account row whose address also asked from the site. */
  fromSite: boolean;
  email: string;
  role: WaitRole | null;
  category: WaitCategory | null;
  expectation: string | null;
  origin: string | null;
  status: WaitStatus;
  createdAt: string;
  updatedAt: string;
}

/** The addresses typed in the dashboard: split on commas, semicolons, spaces and new lines, cleaned, without doubles. */
export function parseEmails(text: string): { valid: string[]; invalid: string[] } {
  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const raw of text.split(/[\s,;]+/)) {
    const email = raw.trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? valid : invalid).push(email);
  }
  return { valid, invalid };
}

/** The link to send with an invitation: the app with the origin `invito` (what counts is the address, not the link). */
export const INVITE_LINK = "https://tramafootball.app/?da=invito";

/** A cohort name as the database accepts it (`ondata-1`). */
export const validCohort = (c: string): boolean => /^[a-z0-9][a-z0-9-]{0,29}$/.test(c);

export async function rpc<T>(db: SupabaseClient, fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const myAccess = (db: SupabaseClient) => rpc<MyAccess>(db, "my_access");

export const joinWaitlist = (db: SupabaseClient, form: WaitForm, origin: string | null) =>
  rpc<void>(db, "join_waitlist", {
    p_role: form.role || null,
    p_category: form.category || null,
    p_expectation: form.expectation.trim().slice(0, EXPECTATION_MAX) || null,
    p_origin: origin,
    p_privacy: true,
  });

export const leaveWaitlist = (db: SupabaseClient) => rpc<void>(db, "leave_waitlist");
