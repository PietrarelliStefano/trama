/** Reminders of the players' app: configuration, secret, fixed texts without values, devices gone. */
import { afterEach, describe, expect, it, vi } from "vitest";
import handler, { deliver, type Due } from "../push";
import { MESSAGES, payloadOf } from "../_push/messages";

function res() {
  const out = { statusCode: 0, body: "", headers: {} as Record<string, string> };
  return Object.assign(out, {
    setHeader: (k: string, v: string) => (out.headers[k] = v),
    end: (b?: string) => (out.body += b ?? ""),
  });
}
const req = (auth?: string) => ({ method: "POST", headers: auth ? { authorization: auth } : {} }) as never;
const row = (endpoint: string, kind = "rpe"): Due => ({ kind, ref: null, endpoint, p256dh: "k", auth: "a" });

afterEach(() => vi.unstubAllEnvs());

describe("testi dei promemoria", () => {
  it("sono fissi, senza nomi né valori, e aprono l'app del giocatore", () => {
    const p = JSON.parse(payloadOf("wellness", "https://tramafootball.app/")!) as Record<string, string>;
    expect(p.body).toBe(MESSAGES.wellness.body);
    expect(p.url).toBe("https://tramafootball.app/#/io");
    expect(payloadOf("altro", "https://x.test")).toBeNull();
    for (const m of Object.values(MESSAGES)) expect(m.body).not.toMatch(/\d/);
  });
});

describe("invio", () => {
  it("separa i dispositivi raggiunti da quelli spariti; gli altri errori si contano", async () => {
    const send = vi.fn(async (sub: { endpoint: string }) => {
      if (sub.endpoint.endsWith("gone")) throw Object.assign(new Error("gone"), { statusCode: 410 });
      if (sub.endpoint.endsWith("busy")) throw Object.assign(new Error("busy"), { statusCode: 503 });
    });
    const out = await deliver(
      [row("https://p.test/ok"), row("https://p.test/gone"), row("https://p.test/busy"), row("https://p.test/x", "?")],
      "https://tramafootball.app",
      send,
    );
    expect(out).toEqual({ ok: ["https://p.test/ok"], gone: ["https://p.test/gone"], failed: 1 });
    expect(send).toHaveBeenCalledTimes(3);
  });
});

describe("funzione", () => {
  it("senza variabili risponde 503 con i nomi mancanti, mai i valori", async () => {
    const r = res();
    await handler(req("Bearer x"), r as never);
    expect(r.statusCode).toBe(503);
    expect(JSON.parse(r.body).missing).toContain("VAPID_PRIVATE_KEY");
  });
  it("senza il segreto giusto risponde 401", async () => {
    for (const k of ["CRON_SECRET", "SUPABASE_SECRET_KEY", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"])
      vi.stubEnv(k, "valore");
    vi.stubEnv("VITE_SUPABASE_URL", "https://db.test");
    const r = res();
    await handler(req("Bearer sbagliato"), r as never);
    expect(r.statusCode).toBe(401);
  });
});
