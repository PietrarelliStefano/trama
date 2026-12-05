/**
 * The beta's functions in the database (docs/BETA_ADMIN.md §4): the user's own (notice, objection, reports,
 * events, errors) and the admin's, which return counts and timelines only. Without Supabase (development, browser
 * tests) nobody is measured; the admin pages show example data only when `trama.memory.admin` is set.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "../store";
import type { ErrorReport, TrackBody, Transport } from "../telemetry/telemetry";
import {
  demoAiOverview,
  demoErrors,
  demoFeatures,
  demoInbox,
  demoOverview,
  demoSurvey,
  demoTester,
  demoTesters,
} from "./demo";

export * from "./types";
import type {
  AiOverview,
  BetaSettings,
  Device,
  ErrorGroup,
  Features,
  FeedbackKind,
  FeedbackStatus,
  GrantModule,
  GrantTier,
  InboxItem,
  MyBeta,
  MyFeedback,
  Overview,
  TesterDetail,
  Survey,
  TesterRow,
} from "./types";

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

/** The tester's origin, once (docs/PIANO_BETA_PUBBLICA.md, block 3): the database keeps only the first and none for objectors. */
export async function saveOrigin(da: string | null): Promise<void> {
  if (supabase) await rpc(supabase, "beta_origin", { p_da: da });
}

export async function markNoticeSeen(): Promise<void> {
  if (supabase) await rpc(supabase, "beta_notice_seen");
}

export async function setOptOut(out: boolean): Promise<void> {
  if (supabase) await rpc(supabase, "beta_set_opt_out", { p_out: out });
}

/**
 * A report, with the screenshot the tester covered (decision 2): the report first, then the picture in the
 * private bucket under the tester's folder, then the link between the two. A failed upload keeps the report.
 */
export async function sendFeedback(input: {
  kind: FeedbackKind;
  body: string;
  route: string;
  version: string | null;
  device: Device;
  org: string | null;
  screenshot?: Blob | null;
}): Promise<{ screenshotSaved: boolean }> {
  if (!supabase) return { screenshotSaved: false };
  const id = await rpc<string>(supabase, "send_feedback", {
    p_kind: input.kind,
    p_body: input.body,
    p_route: input.route,
    p_version: input.version,
    p_device: input.device,
    p_org: input.org,
  });
  if (!input.screenshot) return { screenshotSaved: false };
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user.id;
  if (!user) return { screenshotSaved: false };
  const up = await supabase.storage
    .from("feedback")
    .upload(`${user}/${id}.jpg`, input.screenshot, { contentType: "image/jpeg", upsert: false });
  if (up.error) return { screenshotSaved: false };
  await rpc(supabase, "attach_feedback_screenshot", { p_id: id });
  return { screenshotSaved: true };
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

/** What the AI cost this month, by plan, and the cap of the free plan. */
export async function adminAiOverview(): Promise<AiOverview> {
  if (!supabase) return demoAiOverview();
  return rpc<AiOverview>(supabase, "admin_ai_overview");
}

/** The cap in euro of what the free plan spends on the AI in a month (0 = AI of the free plan off). */
export async function adminAiSetCap(eur: number): Promise<void> {
  if (supabase) await rpc(supabase, "admin_ai_set_cap", { p_eur: eur });
}

/** The public beta's settings (block 4); without Supabase, an example. */
export async function adminBetaSettings(): Promise<BetaSettings> {
  if (!supabase)
    return {
      open: true,
      until: "2027-06-30T21:59:59Z",
      aiCredits: 40,
      orgs: 12,
      accessMode: "invite",
      invites: 3,
      invitesUsed: 1,
      waiting: 3,
      requestCap: 30,
    };
  return rpc<BetaSettings>(supabase, "admin_beta_settings");
}

/** Opens or closes the public beta, moves its end (applied at once to every `beta` right), changes its AI credits. */
export async function adminBetaSet(open: boolean, until: string | null, aiCredits: number): Promise<void> {
  if (supabase) await rpc(supabase, "admin_beta_set", { p_open: open, p_until: until, p_ai_credits: aiCredits });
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

// ── admin, P2 ───────────────────────────────────────────────────────────

export async function adminInbox(status: FeedbackStatus | null): Promise<InboxItem[]> {
  if (!supabase) return demoInbox().filter((f) => !status || f.status === status);
  return (await rpc<InboxItem[] | null>(supabase, "admin_feedback", { p_status: status })) ?? [];
}

export async function adminAnswer(id: string, status: FeedbackStatus, reply: string): Promise<void> {
  if (!supabase) return;
  await rpc(supabase, "admin_feedback_update", { p_id: id, p_status: status, p_reply: reply });
}

/** Deletes a report (personal data in it) and its screenshot. */
export async function adminDeleteFeedback(id: string): Promise<void> {
  if (!supabase) return;
  const path = await rpc<string | null>(supabase, "admin_feedback_delete", { p_id: id });
  if (path) await supabase.storage.from("feedback").remove([path]);
}

/** A short-lived address of a screenshot (private bucket: 10 minutes, as the clips). */
export async function screenshotUrl(path: string): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.storage.from("feedback").createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}

export async function adminFeatures(days: number): Promise<Features> {
  if (!supabase) return demoFeatures();
  return rpc<Features>(supabase, "admin_features", { p_days: days });
}

export async function adminErrors(days: number): Promise<ErrorGroup[]> {
  if (!supabase) return demoErrors();
  return (await rpc<ErrorGroup[] | null>(supabase, "admin_errors", { p_days: days })) ?? [];
}

/** A module switched on by hand (`tier`), or given back to the plan (`null`). */
export async function adminGrant(org: string, module: GrantModule, tier: GrantTier | null): Promise<void> {
  if (!supabase) return;
  await rpc(supabase, "admin_grant", { p_org: org, p_module: module, p_tier: tier, p_until: null });
}

// ── P3: the question after 14 days ──────────────────────────────────────

export async function answerSurvey(score: number, reason: string): Promise<void> {
  if (supabase) await rpc(supabase, "answer_survey", { p_score: score, p_reason: reason });
}

export async function dismissSurvey(): Promise<void> {
  if (supabase) await rpc(supabase, "dismiss_survey");
}

export async function adminSurvey(): Promise<Survey> {
  if (!supabase) return demoSurvey();
  return rpc<Survey>(supabase, "admin_survey");
}
