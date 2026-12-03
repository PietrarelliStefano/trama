/** Paddle's configuration and the signature of its webhooks (docs/PIANO_VENDITA.md V1). */
import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  MAX_SIGNATURE_AGE_S,
  missingVars,
  paddleApi,
  paddleEnv,
  signPaddleBody,
  verifyPaddleSignature,
} from "../_billing/paddle.js";

// A secret made up at every run: no key of Paddle in the repo.
const secret = `pdl_ntfset_${randomBytes(16).toString("hex")}`;
const body = '{"event_id":"evt_01","event_type":"subscription.activated","data":{"id":"sub_01"}}';
const now = 1_800_000_000;

describe("Paddle environment", () => {
  it("is off without PADDLE_ENV or with an unknown value", () => {
    expect(paddleEnv({})).toBeNull();
    expect(paddleEnv({ PADDLE_ENV: "live" })).toBeNull();
    expect(paddleEnv({ PADDLE_ENV: "sandbox" })).toBe("sandbox");
    expect(paddleEnv({ PADDLE_ENV: "production" })).toBe("production");
  });

  it("talks to the sandbox API only in sandbox", () => {
    expect(paddleApi("sandbox")).toBe("https://sandbox-api.paddle.com");
    expect(paddleApi("production")).toBe("https://api.paddle.com");
  });

  it("names the missing variables, never their values", () => {
    expect(missingVars(["PADDLE_WEBHOOK_SECRET", "PADDLE_ENV"], { PADDLE_ENV: "sandbox" })).toEqual([
      "PADDLE_WEBHOOK_SECRET",
    ]);
  });
});

describe("webhook signature", () => {
  it("accepts the body Paddle signed", () => {
    expect(verifyPaddleSignature(signPaddleBody(body, secret, now), body, secret, now)).toEqual({ ok: true });
    expect(verifyPaddleSignature(signPaddleBody(body, secret, now), Buffer.from(body), secret, now + 10)).toEqual({
      ok: true,
    });
  });

  it("refuses a body changed by one byte, or re-serialised", () => {
    const header = signPaddleBody(body, secret, now);
    expect(verifyPaddleSignature(header, body.replace("sub_01", "sub_02"), secret, now)).toEqual({
      ok: false,
      reason: "mismatch",
    });
    expect(verifyPaddleSignature(header, JSON.stringify(JSON.parse(body), null, 1), secret, now).ok).toBe(false);
  });

  it("refuses another secret, a missing or malformed header", () => {
    const header = signPaddleBody(body, secret, now);
    expect(verifyPaddleSignature(header, body, `${secret}x`, now)).toEqual({ ok: false, reason: "mismatch" });
    expect(verifyPaddleSignature(undefined, body, secret, now)).toEqual({ ok: false, reason: "missing" });
    expect(verifyPaddleSignature("h1=abc", body, secret, now)).toEqual({ ok: false, reason: "malformed" });
    expect(verifyPaddleSignature(`ts=${now};h1=zz`, body, secret, now)).toEqual({ ok: false, reason: "mismatch" });
  });

  it("refuses an old signature (replay)", () => {
    const header = signPaddleBody(body, secret, now - MAX_SIGNATURE_AGE_S - 1);
    expect(verifyPaddleSignature(header, body, secret, now)).toEqual({ ok: false, reason: "expired" });
  });

  it("accepts any of the signatures while a secret is rotated", () => {
    const old = signPaddleBody(body, "old-secret", now).split(";h1=")[1];
    const header = `ts=${now};h1=${old};${signPaddleBody(body, secret, now).split(";")[1]}`;
    expect(verifyPaddleSignature(header, body, secret, now)).toEqual({ ok: true });
  });
});
