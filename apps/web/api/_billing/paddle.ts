/**
 * Paddle, the Merchant of Record (docs/PIANO_VENDITA.md V1): which environment the server talks to and the check of
 * the signature of its webhooks. Keys only from Vercel's environment variables (PADDLE_ENV, PADDLE_API_KEY,
 * PADDLE_WEBHOOK_SECRET), never in the repo. Pure apart from `process.env`, no dependency: imported by the functions
 * with the `.js` extension (STATO.md, errors not to repeat).
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export type PaddleEnv = "sandbox" | "production";

/** The environment from PADDLE_ENV; null = selling switched off. */
export function paddleEnv(env: NodeJS.ProcessEnv = process.env): PaddleEnv | null {
  const v = env.PADDLE_ENV;
  return v === "sandbox" || v === "production" ? v : null;
}

/** Base address of Paddle's API for an environment. */
export function paddleApi(env: PaddleEnv): string {
  return env === "sandbox" ? "https://sandbox-api.paddle.com" : "https://api.paddle.com";
}

/** Names (never values) of the variables a function needs and does not find. */
export function missingVars(names: readonly string[], env: NodeJS.ProcessEnv = process.env): string[] {
  return names.filter((n) => !env[n]);
}

/** How old a signed webhook may be: older ones are refused as replays. */
export const MAX_SIGNATURE_AGE_S = 5 * 60;

export type SignatureCheck = { ok: true } | { ok: false; reason: "missing" | "malformed" | "expired" | "mismatch" };

/**
 * Checks `Paddle-Signature: ts=<unix seconds>;h1=<hex HMAC-SHA256 of "ts:body">` against the webhook secret. The body
 * must be the raw text Paddle sent (a re-serialised JSON does not match). Several h1 are accepted: Paddle sends one
 * per active secret while a secret is being rotated.
 */
export function verifyPaddleSignature(
  header: string | undefined | null,
  rawBody: string | Buffer,
  secret: string,
  nowS: number = Math.floor(Date.now() / 1000),
): SignatureCheck {
  if (!header) return { ok: false, reason: "missing" };
  let ts = "";
  const h1: string[] = [];
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k === "ts") ts = v;
    else if (k === "h1") h1.push(v);
  }
  if (!/^\d+$/.test(ts) || !h1.length) return { ok: false, reason: "malformed" };
  if (Math.abs(nowS - Number(ts)) > MAX_SIGNATURE_AGE_S) return { ok: false, reason: "expired" };
  const body = typeof rawBody === "string" ? Buffer.from(rawBody, "utf8") : rawBody;
  const expected = createHmac("sha256", secret)
    .update(Buffer.concat([Buffer.from(`${ts}:`, "utf8"), body]))
    .digest();
  for (const sig of h1) {
    if (!/^[0-9a-f]{64}$/i.test(sig)) continue;
    if (timingSafeEqual(expected, Buffer.from(sig, "hex"))) return { ok: true };
  }
  return { ok: false, reason: "mismatch" };
}

/** Signs a body as Paddle does: for tests and for replaying an event by hand. */
export function signPaddleBody(rawBody: string, secret: string, ts: number): string {
  const h1 = createHmac("sha256", secret).update(`${ts}:${rawBody}`).digest("hex");
  return `ts=${ts};h1=${h1}`;
}
