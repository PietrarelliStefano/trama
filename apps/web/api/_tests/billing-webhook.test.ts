/** The webhook of Paddle (docs/PIANO_VENDITA.md V2): configuration, raw body and signature, hand-off to the database. */
import { randomBytes } from "node:crypto";
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signPaddleBody } from "../_billing/paddle.js";

// A secret made up at every run: no key of Paddle in the repo.
const secret = `pdl_ntfset_${randomBytes(16).toString("hex")}`;
const event = {
  event_id: "evt_01",
  event_type: "subscription.activated",
  occurred_at: "2026-12-03T10:00:00.000Z",
  data: { id: "sub_01", status: "active", custom_data: { org_id: "00000000-0000-0000-0000-000000000001" } },
};
// Paddle's text, with its own spacing: the signature is on these bytes.
const body = JSON.stringify(event, null, 2);

function res() {
  const out = { statusCode: 0, body: "", headers: {} as Record<string, string> };
  return Object.assign(out, {
    setHeader: (k: string, v: string) => (out.headers[k] = v),
    end: (b?: string) => (out.body += b ?? ""),
  });
}

function req(text: string, headers: Record<string, string> = {}, method = "POST") {
  return Object.assign(Readable.from([Buffer.from(text)]), { method, headers }) as never;
}

const signed = (text = body) => ({ "paddle-signature": signPaddleBody(text, secret, Math.floor(Date.now() / 1000)) });

describe("billing webhook", () => {
  const env = { ...process.env };
  beforeEach(() => {
    vi.resetModules();
    Object.assign(process.env, {
      PADDLE_ENV: "sandbox",
      PADDLE_WEBHOOK_SECRET: secret,
      SUPABASE_SECRET_KEY: "sb_secret_x",
      VITE_SUPABASE_URL: "https://db.example.test",
    });
  });
  afterEach(() => {
    process.env = { ...env };
    vi.unstubAllGlobals();
  });

  it("is off (503, names only) while selling is not configured", async () => {
    delete process.env.PADDLE_ENV;
    delete process.env.PADDLE_WEBHOOK_SECRET;
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { default: handler } = await import("../billing/webhook");
    const r = res();
    await handler(req(body, signed()), r as never);
    expect(r.statusCode).toBe(503);
    expect(JSON.parse(r.body)).toEqual({ error: "not_configured", missing: ["PADDLE_ENV", "PADDLE_WEBHOOK_SECRET"] });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses other methods", async () => {
    const { default: handler } = await import("../billing/webhook");
    const r = res();
    await handler(req("", {}, "GET"), r as never);
    expect(r.statusCode).toBe(405);
  });

  it("refuses a bad signature without touching the database", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { default: handler } = await import("../billing/webhook");
    const r = res();
    await handler(req(body.replace("sub_01", "sub_02"), signed()), r as never);
    expect(r.statusCode).toBe(401);
    expect(JSON.parse(r.body)).toEqual({ error: "signature", reason: "mismatch" });
    const r2 = res();
    await handler(req(body), r2 as never);
    expect(JSON.parse(r2.body)).toEqual({ error: "signature", reason: "missing" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("checks the raw bytes and hands the event to billing_apply_event with the secret key", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify("applied"), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const { default: handler } = await import("../billing/webhook");
    const r = res();
    await handler(req(body, signed()), r as never);
    expect(r.statusCode).toBe(200);
    expect(JSON.parse(r.body)).toEqual({ outcome: "applied" });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://db.example.test/rest/v1/rpc/billing_apply_event");
    expect((init.headers as Record<string, string>).apikey).toBe("sb_secret_x");
    expect((init.headers as Record<string, string>).authorization).toBeUndefined();
    expect(JSON.parse(init.body as string)).toEqual({ p_event: event });
  });

  it("answers 200 to a duplicate, 500 when the database fails (Paddle retries)", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify("duplicate"), { status: 200 }))
        .mockResolvedValueOnce(new Response("{}", { status: 503 }))
        .mockRejectedValueOnce(new Error("timeout")),
    );
    const { default: handler } = await import("../billing/webhook");
    const r = res();
    await handler(req(body, signed()), r as never);
    expect([r.statusCode, JSON.parse(r.body)]).toEqual([200, { outcome: "duplicate" }]);
    const r2 = res();
    await handler(req(body, signed()), r2 as never);
    expect(r2.statusCode).toBe(500);
    const r3 = res();
    await handler(req(body, signed()), r3 as never);
    expect(r3.statusCode).toBe(500);
  });

  it("refuses a signed body that is not a JSON object", async () => {
    const { default: handler } = await import("../billing/webhook");
    const r = res();
    await handler(req("[1]", signed("[1]")), r as never);
    expect(r.statusCode).toBe(400);
  });
});
