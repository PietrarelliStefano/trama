/** Paddle's customer portal (docs/PIANO_VENDITA.md V3): only for an owner with a subscription. */
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ORG = "00000000-0000-0000-0000-000000000001";

function res() {
  const out = { statusCode: 0, body: "", headers: {} as Record<string, string> };
  return Object.assign(out, {
    setHeader: (k: string, v: string) => (out.headers[k] = v),
    end: (b?: string) => (out.body += b ?? ""),
  });
}

const req = (body: unknown, auth = "Bearer user-token") =>
  Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {
    method: "POST",
    headers: auth ? { authorization: auth } : {},
  }) as never;

describe("customer portal", () => {
  const env = { ...process.env };
  beforeEach(() => {
    vi.resetModules();
    Object.assign(process.env, {
      PADDLE_ENV: "sandbox",
      PADDLE_API_KEY: "pdl_test_key",
      VITE_SUPABASE_URL: "https://db.example.test",
      VITE_SUPABASE_KEY: "sb_publishable_x",
    });
  });
  afterEach(() => {
    process.env = { ...env };
    vi.unstubAllGlobals();
  });

  it("is off without its variables", async () => {
    delete process.env.PADDLE_API_KEY;
    const { default: handler } = await import("../billing/portal");
    const r = res();
    await handler(req({ org_id: ORG }), r as never);
    expect([r.statusCode, JSON.parse(r.body)]).toEqual([503, { error: "not_configured", missing: ["PADDLE_API_KEY"] }]);
  });

  it("wants a signed-in user and an organisation", async () => {
    const { default: handler } = await import("../billing/portal");
    const r = res();
    await handler(req({ org_id: ORG }, ""), r as never);
    expect(r.statusCode).toBe(401);
    const r2 = res();
    await handler(req({ org_id: "x" }), r2 as never);
    expect(r2.statusCode).toBe(400);
  });

  it("answers 404 when RLS shows no subscription (not an owner, or nothing bought)", async () => {
    const fetch = vi.fn(async () => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const { default: handler } = await import("../billing/portal");
    const r = res();
    await handler(req({ org_id: ORG }), r as never);
    expect(r.statusCode).toBe(404);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer user-token");
  });

  it("opens a portal session on the sandbox for the subscription's customer", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: "sub_01", customer_id: "ctm_01" }])))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ data: { urls: { general: { overview: "https://customer-portal.paddle.com/x" } } } }),
        ),
      );
    vi.stubGlobal("fetch", fetch);
    const { default: handler } = await import("../billing/portal");
    const r = res();
    await handler(req({ org_id: ORG }), r as never);
    expect([r.statusCode, JSON.parse(r.body)]).toEqual([200, { url: "https://customer-portal.paddle.com/x" }]);
    const [url, init] = fetch.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe("https://sandbox-api.paddle.com/customers/ctm_01/portal-sessions");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer pdl_test_key");
    expect(JSON.parse(init.body as string)).toEqual({ subscription_ids: ["sub_01"] });
  });
});
