/**
 * Paddle's customer portal (`POST /api/billing/portal`, docs/PIANO_VENDITA.md V3): payment method, invoices,
 * cancellation. The subscription is read with the user's own token, so RLS answers only to the organisation's owners
 * (TRAINMIND_SCORPORO §12.3); then Paddle opens a portal session for its customer and the function returns the
 * address. Variables on Vercel: PADDLE_ENV, PADDLE_API_KEY, VITE_SUPABASE_URL and VITE_SUPABASE_KEY.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { missingVars, paddleApi, paddleEnv } from "../_billing/paddle.js";

type Req = IncomingMessage & { body?: unknown };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(body));
}

async function readJson(req: Req): Promise<Record<string, unknown> | null> {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body))
    return req.body as Record<string, unknown>;
  let text = typeof req.body === "string" ? req.body : Buffer.isBuffer(req.body) ? req.body.toString("utf8") : "";
  if (req.body === undefined || req.body === null) {
    for await (const chunk of req as AsyncIterable<Buffer | string>) {
      text += typeof chunk === "string" ? chunk : chunk.toString("utf8");
      if (text.length > 4096) return null;
    }
  }
  try {
    const v = JSON.parse(text) as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export default async function handler(req: Req, res: ServerResponse) {
  if (req.method !== "POST") return send(res, 405, { error: "method" });
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anon = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_KEY;
  const env = paddleEnv();
  const missing = [
    ...(env ? [] : ["PADDLE_ENV"]),
    ...missingVars(["PADDLE_API_KEY"]),
    ...(url ? [] : ["VITE_SUPABASE_URL"]),
    ...(anon ? [] : ["VITE_SUPABASE_KEY"]),
  ];
  if (missing.length) return send(res, 503, { error: "not_configured", missing });

  const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1];
  if (!token) return send(res, 401, { error: "auth" });
  const body = await readJson(req);
  const orgId = typeof body?.org_id === "string" && UUID.test(body.org_id) ? body.org_id : null;
  if (!orgId) return send(res, 400, { error: "org" });

  // RLS: only the organisation's owners see its subscriptions.
  const q = await fetch(
    `${url}/rest/v1/subscriptions?org_id=eq.${orgId}&customer_id=not.is.null&select=id,customer_id&order=updated_at.desc&limit=1`,
    { headers: { apikey: anon!, authorization: `Bearer ${token}` } },
  );
  if (q.status === 401) return send(res, 401, { error: "auth" });
  if (!q.ok) return send(res, 502, { error: "database" });
  const sub = ((await q.json()) as { id: string; customer_id: string }[])[0];
  if (!sub) return send(res, 404, { error: "no_subscription" });

  const p = await fetch(`${paddleApi(env!)}/customers/${encodeURIComponent(sub.customer_id)}/portal-sessions`, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.PADDLE_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ subscription_ids: [sub.id] }),
  });
  if (!p.ok) return send(res, 502, { error: "paddle", status: p.status });
  const portal = (await p.json()) as { data?: { urls?: { general?: { overview?: string } } } };
  const link = portal.data?.urls?.general?.overview;
  if (!link) return send(res, 502, { error: "paddle" });
  return send(res, 200, { url: link });
}
