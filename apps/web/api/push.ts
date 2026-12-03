/**
 * Sends the reminders of the players' app (docs/PIANO_GIOCATORI.md §4.3). Called by pg_cron through pg_net
 * (private.push_tick, only when Stefano has written the address and the secret in private.push_settings) or by hand,
 * with `Authorization: Bearer CRON_SECRET`. It claims the queue with the secret key (`push_take`, the only caller),
 * signs with the VAPID keys and sends fixed texts; devices that answer 404/410 are forgotten (`push_report`).
 * Variables on Vercel: CRON_SECRET, SUPABASE_SECRET_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
 * (e.g. «mailto:privacy@tramafootball.app»), optional APP_URL. Without them it answers 503 and does nothing.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import webpush from "web-push";
import { payloadOf } from "./_push/messages.js";

const supabaseUrl = () => process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;

export interface Due {
  kind: string;
  ref: string | null;
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Sends one message per row; returns the devices reached and those gone. Pure apart from `send`, for the test. */
export async function deliver(
  rows: Due[],
  appUrl: string,
  send: (sub: { endpoint: string; keys: { p256dh: string; auth: string } }, payload: string) => Promise<unknown>,
): Promise<{ ok: string[]; gone: string[]; failed: number }> {
  const ok: string[] = [];
  const gone: string[] = [];
  let failed = 0;
  for (const r of rows) {
    const payload = payloadOf(r.kind, appUrl);
    if (!payload) continue;
    try {
      await send({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, payload);
      ok.push(r.endpoint);
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) gone.push(r.endpoint);
      else failed++;
    }
  }
  return { ok, gone, failed };
}

function reply(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(body));
}

async function rpc(name: string, body: unknown): Promise<Response> {
  const key = process.env.SUPABASE_SECRET_KEY!;
  return fetch(`${supabaseUrl()}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: key,
      // The old service_role keys are JWTs and go in Authorization too; the new secret keys only in apikey.
      ...(key.startsWith("eyJ") ? { authorization: `Bearer ${key}` } : {}),
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "GET" && req.method !== "POST") return reply(res, 405, { error: "method" });
  const secret = process.env.CRON_SECRET;
  const need = ["CRON_SECRET", "SUPABASE_SECRET_KEY", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"];
  // Names only, never values.
  const missing = [...need.filter((k) => !process.env[k]), ...(supabaseUrl() ? [] : ["VITE_SUPABASE_URL"])];
  if (missing.length) return reply(res, 503, { error: "not_configured", missing });
  if (req.headers.authorization !== `Bearer ${secret}`) return reply(res, 401, { error: "unauthorized" });

  const taken = await rpc("push_take", { p_limit: 200 });
  if (!taken.ok) return reply(res, 502, { error: "database", status: taken.status });
  const rows = (await taken.json()) as Due[];
  if (!rows.length) return reply(res, 200, { sent: 0 });

  webpush.setVapidDetails(process.env.VAPID_SUBJECT!, process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  const app = process.env.APP_URL || "https://tramafootball.app";
  const out = await deliver(rows, app, (sub, payload) => webpush.sendNotification(sub, payload, { TTL: 6 * 3600 }));
  await rpc("push_report", { p_ok: out.ok, p_gone: out.gone });
  return reply(res, 200, { sent: out.ok.length, gone: out.gone.length, failed: out.failed });
}
