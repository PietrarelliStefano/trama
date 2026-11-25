/**
 * The weekly summary of the beta (docs/BETA_ADMIN.md §10, P3): a Vercel cron calls it on Monday morning
 * (vercel.json), it reads `beta_digest()` with the project's secret key (the only function that key can call) and
 * sends the email to the admins through Resend. Variables on Vercel: CRON_SECRET (Vercel sends it to the cron),
 * SUPABASE_SECRET_KEY, RESEND_API_KEY, BETA_DIGEST_FROM (e.g. «Trama <beta@tramafootball.app>»), optional
 * BETA_DIGEST_TO (instead of the admins' addresses) and APP_URL (default https://tramafootball.app).
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { digestEmail, type Digest } from "./_beta/digest.js";

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(body));
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "GET" && req.method !== "POST") return send(res, 405, { error: "method" });
  const secret = process.env.CRON_SECRET;
  // Which variables are missing (names only, never values), to fix them on Vercel.
  const missing = [
    ...(secret ? [] : ["CRON_SECRET"]),
    ...(SUPABASE_URL ? [] : ["VITE_SUPABASE_URL"]),
    ...(process.env.SUPABASE_SECRET_KEY ? [] : ["SUPABASE_SECRET_KEY"]),
    ...(process.env.RESEND_API_KEY ? [] : ["RESEND_API_KEY"]),
    ...(process.env.BETA_DIGEST_FROM ? [] : ["BETA_DIGEST_FROM"]),
  ];
  if (missing.length) return send(res, 503, { error: "not_configured", missing });
  if (req.headers.authorization !== `Bearer ${secret}`) return send(res, 401, { error: "unauthorized" });

  const key = process.env.SUPABASE_SECRET_KEY!;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/beta_digest`, {
    method: "POST",
    headers: {
      apikey: key,
      // The old service_role keys are JWTs and go in Authorization too; the new secret keys only in apikey.
      ...(key.startsWith("eyJ") ? { authorization: `Bearer ${key}` } : {}),
      "content-type": "application/json",
    },
    body: "{}",
  });
  if (!r.ok) return send(res, 502, { error: "database", status: r.status });
  const digest = (await r.json()) as Digest;
  const to = process.env.BETA_DIGEST_TO
    ? process.env.BETA_DIGEST_TO.split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : digest.to;
  if (!to.length) return send(res, 200, { sent: false, reason: "no_recipients" });

  const app = (process.env.APP_URL || "https://tramafootball.app").replace(/\/+$/, "");
  const email = digestEmail(digest, `${app}/#/admin`);
  const mail = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: process.env.BETA_DIGEST_FROM, to, ...email }),
  });
  if (!mail.ok) return send(res, 502, { error: "email", status: mail.status });
  return send(res, 200, { sent: true, recipients: to.length });
}
