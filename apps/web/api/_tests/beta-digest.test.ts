/** The Monday email of the beta: configuration, the cron's secret, what the email says and to whom. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { digestEmail, type Digest } from "../_beta/digest";

const digest: Digest = {
  to: ["admin@example.test"],
  testers: 10,
  active: 6,
  activePrev: 4,
  newTesters: ["Tommaso V."],
  activated: ["Giulia F."],
  stopped: [
    { name: "Nicola T.", days: null },
    { name: "Paolo <G.>", days: 12 },
  ],
  feedbackNew: 3,
  feedbackWeek: { problem: 2, idea: 1 },
  errorsWeek: 7,
  errorKindsNew: 1,
  answersWeek: 2,
  average: 4.5,
  newByOrigin: { sito: 1, "ig-bio": 3, passaparola: 1, tiktok: 0 },
};

function res() {
  const out = { statusCode: 0, body: "", headers: {} as Record<string, string> };
  return Object.assign(out, {
    setHeader: (k: string, v: string) => (out.headers[k] = v),
    end: (b?: string) => (out.body += b ?? ""),
  });
}

const req = (auth?: string) => ({ method: "GET", headers: auth ? { authorization: auth } : {} }) as never;

describe("digest email", () => {
  it("says the week in Italian, with who stopped, and escapes names", () => {
    const e = digestEmail(digest, "https://tramafootball.app/#/admin");
    expect(e.subject).toBe("Trama, la beta questa settimana: 6 attivi su 10, 2 fermi");
    expect(e.text).toContain("Tester attivi: 6 su 10 (+2 sulla settimana prima)");
    expect(e.text).toContain("Fermi, da sentire: Nicola T. (mai usata), Paolo <G.> (da 12 giorni)");
    expect(e.text).toContain("Segnalazioni: 3 da leggere · questa settimana 2 problemi, 1 idee");
    expect(e.text).toContain("media 4,5 su 5");
    expect(e.html).toContain("Paolo &lt;G.&gt;");
    expect(e.html).not.toContain("<G.>");
  });

  it("counts the new testers by origin, biggest first (public beta, block 3)", () => {
    expect(digestEmail(digest, "x").text).toContain("Da dove sono arrivati: ig-bio 3, sito 1, passaparola 1");
    const { newByOrigin: _, ...older } = digest;
    expect(digestEmail(older, "x").text).toContain("Da dove sono arrivati: nessuno");
  });

  it("says nobody when a list is empty", () => {
    const e = digestEmail({ ...digest, newTesters: [], stopped: [], average: null }, "x");
    expect(e.subject).toBe("Trama, la beta questa settimana: 6 attivi su 10");
    expect(e.text).toContain("Entrati: nessuno");
    expect(e.text).not.toContain("media");
  });
});

describe("cron function", () => {
  const env = { ...process.env };
  beforeEach(() => {
    vi.resetModules();
    Object.assign(process.env, {
      CRON_SECRET: "s3cret",
      VITE_SUPABASE_URL: "https://db.example.test",
      SUPABASE_SECRET_KEY: "sb_secret_x",
      RESEND_API_KEY: "re_x",
      BETA_DIGEST_FROM: "Trama <beta@example.test>",
    });
    delete process.env.BETA_DIGEST_TO;
  });
  afterEach(() => {
    process.env = { ...env };
    vi.unstubAllGlobals();
  });

  it("lists the missing variables by name", async () => {
    delete process.env.RESEND_API_KEY;
    const { default: handler } = await import("../beta-digest");
    const r = res();
    await handler(req("Bearer s3cret"), r as never);
    expect(r.statusCode).toBe(503);
    expect(JSON.parse(r.body)).toEqual({ error: "not_configured", missing: ["RESEND_API_KEY"] });
  });

  it("refuses calls without the cron's secret", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { default: handler } = await import("../beta-digest");
    const r = res();
    await handler(req("Bearer wrong"), r as never);
    expect(r.statusCode).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reads the summary with the secret key and sends it to the admins", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(digest), { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const { default: handler } = await import("../beta-digest");
    const r = res();
    await handler(req("Bearer s3cret"), r as never);
    expect(r.statusCode).toBe(200);
    const [dbUrl, dbInit] = fetch.mock.calls[0]!;
    expect(dbUrl).toBe("https://db.example.test/rest/v1/rpc/beta_digest");
    expect(dbInit.headers).toMatchObject({ apikey: "sb_secret_x" });
    expect(dbInit.headers.authorization).toBeUndefined();
    const [mailUrl, mailInit] = fetch.mock.calls[1]!;
    expect(mailUrl).toBe("https://api.resend.com/emails");
    expect(JSON.parse(mailInit.body)).toMatchObject({ to: ["admin@example.test"], from: "Trama <beta@example.test>" });
  });
});
