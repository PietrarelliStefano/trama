/** Purge of the session clips: configuration, secret, list → files → rows. */
import { afterEach, describe, expect, it, vi } from "vitest";
import handler, { purge } from "../clips-purge";

function res() {
  const out = { statusCode: 0, body: "", headers: {} as Record<string, string> };
  return Object.assign(out, {
    setHeader: (k: string, v: string) => (out.headers[k] = v),
    end: (b?: string) => (out.body += b ?? ""),
  });
}
const req = (auth?: string) => ({ method: "GET", headers: auth ? { authorization: auth } : {} }) as never;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

afterEach(() => vi.unstubAllEnvs());

describe("cancellazione dei video scaduti", () => {
  it("senza variabili risponde 503 con i soli nomi; senza segreto 401", async () => {
    vi.stubEnv("CRON_SECRET", "");
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    const r = res();
    await handler(req(), r as never);
    expect(r.statusCode).toBe(503);
    expect(JSON.parse(r.body).missing).toContain("CRON_SECRET");
    vi.stubEnv("CRON_SECRET", "s3");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_x");
    vi.stubEnv("VITE_SUPABASE_URL", "https://db.test");
    const r2 = res();
    await handler(req("Bearer altro"), r2 as never);
    expect(r2.statusCode).toBe(401);
  });

  it("elenca, cancella i file e poi conferma le righe", async () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_x");
    const calls: [string, string, unknown][] = [];
    const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
      calls.push([url, init.method!, JSON.parse(init.body as string)]);
      return url.endsWith("clips_expired") ? json(["o/e/1.mp4", "o/e/2.mp4"]) : json({});
    });
    expect(await purge("https://db.test", fetchFn as never)).toEqual({ removed: 2 });
    expect(calls.map((c) => c[0])).toEqual([
      "https://db.test/rest/v1/rpc/clips_expired",
      "https://db.test/storage/v1/object/session-clips",
      "https://db.test/rest/v1/rpc/clips_purged",
    ]);
    expect(calls[1]![2]).toEqual({ prefixes: ["o/e/1.mp4", "o/e/2.mp4"] });
    expect(calls[2]![2]).toEqual({ p_paths: ["o/e/1.mp4", "o/e/2.mp4"] });
  });

  it("se lo Storage fallisce le righe restano (si riprova il giorno dopo)", async () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_x");
    const fetchFn = vi.fn(async (url: string) => (url.endsWith("clips_expired") ? json(["o/e/1.mp4"]) : json({}, 500)));
    await expect(purge("https://db.test", fetchFn as never)).rejects.toThrow("storage 500");
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("niente da cancellare: nessuna chiamata allo Storage", async () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_x");
    const fetchFn = vi.fn(async () => json([]));
    expect(await purge("https://db.test", fetchFn as never)).toEqual({ removed: 0 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
