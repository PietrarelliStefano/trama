/**
 * The beta's functions in the database (docs/BETA_ADMIN.md §4): the user's own (notice, objection, reports,
 * events, errors) and the admin's, which return counts and timelines only. Without Supabase (development, browser
 * tests) nobody is measured; the admin pages show example data only when `trama.memory.admin` is set.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "../store";
import type { ErrorReport, TrackBody, Transport } from "../telemetry/telemetry";
import { demoOverview, demoTester, demoTesters } from "./demo";

export * from "./types";
import type { Device, FeedbackKind, MyBeta, MyFeedback, Overview, TesterDetail, TesterRow } from "./types";

function demoMode(): boolean {
  try {
    return !supabase && localStorage.getItem("trama.memory.admin") === "1";
  } catch {
    return false;
  }
}

async function rpc<T>(db: SupabaseClient, fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export async function myBeta(): Promise<MyBeta> {
  if (!supabase) return { admin: demoMode(), noticeSeen: true, optedOut: false };
  return (await rpc<MyBeta | null>(supabase, "my_beta")) ?? { admin: false, noticeSeen: true, optedOut: false };
}

export async function markNoticeSeen(): Promise<void> {
  if (supabase) await rpc(supabase, "beta_notice_seen");
}

export async function setOptOut(out: boolean): Promise<void> {
  if (supabase) await rpc(supabase, "beta_set_opt_out", { p_out: out });
}

export async function sendFeedback(input: {
  kind: FeedbackKind;
  body: string;
  route: string;
  version: string | null;
  device: Device;
  org: string | null;
}): Promise<void> {
  if (!supabase) return;
  await rpc(supabase, "send_feedback", {
    p_kind: input.kind,
    p_body: input.body,
    p_route: input.route,
    p_version: input.version,
    p_device: input.device,
    p_org: input.org,
  });
}

export async function myFeedback(): Promise<MyFeedback[]> {
  if (!supabase) return [];
  return (await rpc<MyFeedback[] | null>(supabase, "my_feedback")) ?? [];
}

export async function reportError(r: ErrorReport): Promise<void> {
  if (!supabase) return;
  await rpc(supabase, "report_error", {
    p_fingerprint: r.fingerprint,
    p_message: r.message,
    p_stack: r.stack,
    p_route: r.route,
    p_version: r.version,
    p_device: r.device,
    p_browser: r.browser,
  });
}

/**
 * Batches to `track`: through the client normally; with `fetch(keepalive)` when the page is going away, so the
 * request survives it (the client's own fetch cannot ask for that).
 */
export function supabaseTransport(db: SupabaseClient, url: string, key: string): Transport {
  let token: string | null = null;
  void db.auth.getSession().then(({ data }) => (token = data.session?.access_token ?? null));
  db.auth.onAuthStateChange((_e, s) => (token = s?.access_token ?? null));
  return async (body: TrackBody, keepalive: boolean) => {
    if (!keepalive || !token) {
      await rpc(db, "track", { ...body });
      return;
    }
    await fetch(`${url}/rest/v1/rpc/track`, {
      method: "POST",
      keepalive: true,
      headers: { "content-type": "application/json", apikey: key, authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  };
}

// ── admin ───────────────────────────────────────────────────────────────

export async function adminOverview(days: number): Promise<Overview> {
  if (!supabase) return demoOverview(days);
  return rpc<Overview>(supabase, "admin_overview", { p_days: days });
}

export async function adminTesters(): Promise<TesterRow[]> {
  if (!supabase) return demoTesters();
  return (await rpc<TesterRow[] | null>(supabase, "admin_testers")) ?? [];
}

export async function adminTester(userId: string): Promise<TesterDetail> {
  if (!supabase) return demoTester(userId);
  return rpc<TesterDetail>(supabase, "admin_tester", { p_user: userId });
}

export async function adminSetTester(
  userId: string,
  input: { cohort: string; status: TesterRow["status"]; note: string },
): Promise<void> {
  if (!supabase) return;
  await rpc(supabase, "admin_set_tester", {
    p_user: userId,
    p_cohort: input.cohort,
    p_status: input.status,
    p_note: input.note,
  });
}
