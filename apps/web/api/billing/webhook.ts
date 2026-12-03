/**
 * Webhook of Paddle, the Merchant of Record (`POST /api/billing/webhook`, docs/PIANO_VENDITA.md V2,
 * docs/TRAINMIND_SCORPORO.md §12.5). Reads the raw body (the signature is on the exact text), checks
 * `Paddle-Signature` with PADDLE_WEBHOOK_SECRET, then hands the event to `billing_apply_event` with the project's
 * secret key (the only key that function accepts): idempotency, order and the subscription upsert happen there, in
 * one transaction, and the database derives the entitlements. 200 within 5 s; 401 for a bad signature; 500 when the
 * database fails, so Paddle retries. Variables on Vercel: PADDLE_ENV, PADDLE_WEBHOOK_SECRET, SUPABASE_SECRET_KEY,
 * VITE_SUPABASE_URL (or SUPABASE_URL).
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { missingVars, paddleEnv, verifyPaddleSignature } from "../_billing/paddle.js";

type Req = IncomingMessage & { body?: unknown };

/** Bodies of Paddle's events are a few KB: anything larger is not one. */
const MAX_BODY_BYTES = 256 * 1024;
/** Time left to the database, inside the 5 s Paddle waits. */
const DB_TIMEOUT_MS = 4000;

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(body));
}

/** The raw body: from the stream, or as the platform kept it when it is still text. Never a re-serialised JSON. */
async function rawBody(req: Req): Promise<Buffer | null> {
  if (typeof req.body === "string") return Buffer.from(req.body, "utf8");
  if (Buffer.isBuffer(req.body)) return req.body;
  if (req.body !== undefined && req.body !== null) return null;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer | string>) {
    const b = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
    size += b.length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(b);
  }
  return Buffer.concat(chunks);
}

export default async function handler(req: Req, res: ServerResponse) {
  if (req.method !== "POST") return send(res, 405, { error: "method" });
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const missing = [
    ...(paddleEnv() ? [] : ["PADDLE_ENV"]),
    ...missingVars(["PADDLE_WEBHOOK_SECRET", "SUPABASE_SECRET_KEY"]),
    ...(url ? [] : ["VITE_SUPABASE_URL"]),
  ];
  // Selling switched off or not configured: Paddle retries later, nothing is lost.
  if (missing.length) return send(res, 503, { error: "not_configured", missing });

  const body = await rawBody(req);
  if (!body) return send(res, 413, { error: "body" });
  const header = req.headers["paddle-signature"];
  const check = verifyPaddleSignature(
    Array.isArray(header) ? header[0] : header,
    body,
    process.env.PADDLE_WEBHOOK_SECRET!,
  );
  if (!check.ok) return send(res, 401, { error: "signature", reason: check.reason });

  let event: unknown;
  try {
    event = JSON.parse(body.toString("utf8"));
  } catch {
    return send(res, 400, { error: "json" });
  }
  if (!event || typeof event !== "object" || Array.isArray(event)) return send(res, 400, { error: "json" });

  const key = process.env.SUPABASE_SECRET_KEY!;
  let r: Response;
  try {
    r = await fetch(`${url}/rest/v1/rpc/billing_apply_event`, {
      method: "POST",
      headers: {
        apikey: key,
        // The old service_role keys are JWTs and go in Authorization too; the new secret keys only in apikey.
        ...(key.startsWith("eyJ") ? { authorization: `Bearer ${key}` } : {}),
        "content-type": "application/json",
      },
      body: JSON.stringify({ p_event: event }),
      signal: AbortSignal.timeout(DB_TIMEOUT_MS),
    });
  } catch {
    return send(res, 500, { error: "database" });
  }
  if (!r.ok) return send(res, 500, { error: "database", status: r.status });
  const outcome = (await r.json()) as string;
  return send(res, 200, { outcome });
}
