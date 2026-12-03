/**
 * The AI function refuses before calling the model (no configuration, no sign-in, names in the request, credits or cap
 * of the month) and records the tokens of every answer it gets.
 */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import type { AiContext, AiKind } from "../_ai/contract";
import { aiContextSchema, MAX_BODY_BYTES, MAX_INPUT_TOKENS } from "../_ai/limits";

const create = vi.fn();
const count = vi.fn();
vi.mock("@anthropic-ai/sdk", () => {
  class Anthropic {
    beta = { messages: { stream: create, countTokens: count } };
    static APIError = class extends Error {};
    static RateLimitError = class extends Error {};
    static AuthenticationError = class extends Error {};
    static APIUserAbortError = class extends Error {};
  }
  return { default: Anthropic };
});

const TEAM = "00000000-0000-4000-8000-000000000001";
/** A complete anonymous context, as the app sends it (`aiContext` in modules/train/ai/context.ts). */
const context = {
  team: { category: "Juniores", season: "2026/27", squadSize: 22, available: 20, unavailable: { injured: 2 } },
  week: {
    monday: "2026-11-23",
    compressed: false,
    md: ["MD+1", null, "MD-4", "MD-3", "MD-2", "MD-1", "MD"],
    events: [
      {
        day: 2,
        kind: "training",
        md: "MD-4",
        title: "Allenamento",
        minutes: 90,
        plannedRpe: 6,
        focus: "Uscita dal basso",
        present: 18,
        meanRpe: null,
        exercises: [{ name: "Rondo 4c2", phase: "attivazione", minutes: 12 }],
      },
      {
        day: 6,
        kind: "match",
        md: "MD",
        title: "Partita",
        minutes: 90,
        plannedRpe: null,
        focus: null,
        present: 0,
        meanRpe: null,
        exercises: [],
        opponent: "Squadra Esempio",
      },
    ],
  },
  loads: { plannedWeek: 1800, realWeek: 900, previousRealWeek: null, monotony: null },
  readiness: { red: 0, yellow: 2, green: 16, grey: 4 },
  cycle: null,
  model: [{ phase: "possession", name: "Uscita dal basso" }],
  coverage: [],
  library: [{ id: "base:rondo", name: "Rondo 4c2", phase: "attivazione", minutes: 12, principles: [], md: [] }],
};

function res() {
  const out = {
    statusCode: 0,
    body: "",
    headers: {} as Record<string, string>,
    headersSent: false,
    writableEnded: false,
  };
  return Object.assign(out, {
    setHeader: (k: string, v: string) => (out.headers[k] = v),
    end: (b?: string) => {
      out.body += b ?? "";
      out.writableEnded = true;
    },
    write: (b: string) => (out.body += b),
    on: () => undefined,
  });
}

/** What ai_end received, in the order of the calls. */
let settled: Record<string, unknown>[] = [];

function supabase(
  players: { first_name: string | null; last_name: string }[],
  begin: unknown = { ok: true, id: "r1", used: 1, allowance: 20 },
  rights: unknown[] = [{ module: "train", tier: "club", active: true }],
) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    const json = (v: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(v), { headers });
    if (u.endsWith("/auth/v1/user")) return json({ id: "u" });
    if (u.includes("/rest/v1/teams")) return json([{ org_id: "o" }]);
    if (u.includes("/rpc/my_entitlements")) return json(rights);
    if (u.includes("/rest/v1/players")) return json(players);
    if (u.includes("/rpc/ai_begin")) return json(begin);
    if (u.includes("/rpc/ai_end")) {
      settled.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return json(null);
    }
    return json({});
  });
}

async function call(body: unknown, auth = "Bearer t", headers: Record<string, string> = {}) {
  const { default: handler } = await import("../ai");
  const r = res();
  await handler({ method: "POST", headers: { authorization: auth, ...headers }, body } as never, r as never);
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null };
}

describe("AI function", () => {
  beforeEach(() => {
    vi.resetModules();
    create.mockReset();
    count.mockReset();
    count.mockResolvedValue({ input_tokens: 4000, context_management: null });
    settled = [];
    process.env.ANTHROPIC_API_KEY = "test";
    process.env.SUPABASE_URL = "https://db.example.test";
    process.env.SUPABASE_ANON_KEY = "anon";
  });
  afterEach(() => vi.unstubAllGlobals());

  it("says when it is not configured", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    expect((await call({ kind: "week", teamId: TEAM, context })).body).toEqual({
      error: "not_configured",
      missing: ["ANTHROPIC_API_KEY"],
    });
  });

  it("refuses a request with a player's name, without calling the model", async () => {
    vi.stubGlobal("fetch", supabase([{ first_name: "Nomeprova", last_name: "Cognomeuno" }]));
    const r = await call({
      kind: "chat",
      teamId: TEAM,
      context,
      messages: [{ role: "user", content: "Come sta Cognomeuno?" }],
    });
    expect(r).toEqual({ status: 422, body: { error: "names" } });
    expect(create).not.toHaveBeenCalled();
  });

  it("stops when the credits of the month are used, and says when they come back", async () => {
    vi.stubGlobal(
      "fetch",
      supabase([], { ok: false, reason: "credits", used: 19, allowance: 20, resets: "2026-12-01" }),
    );
    const r = await call({ kind: "week", teamId: TEAM, context });
    expect(r).toEqual({ status: 429, body: { error: "credits", used: 19, allowance: 20, resets: "2026-12-01" } });
    expect(create).not.toHaveBeenCalled();
  });

  it("stops when the free plan reached its cap for the month", async () => {
    vi.stubGlobal("fetch", supabase([], { ok: false, reason: "budget", resets: "2026-12-01" }));
    const r = await call({ kind: "chat", teamId: TEAM, context, messages: [{ role: "user", content: "Carichi?" }] });
    expect(r).toEqual({ status: 429, body: { error: "ai_budget", resets: "2026-12-01" } });
    expect(create).not.toHaveBeenCalled();
  });

  it("asks the model for the week with the JSON schema and returns the draft", async () => {
    vi.stubGlobal("fetch", supabase([{ first_name: null, last_name: "Cognomeuno" }]));
    const draft = { observations: ["ok"], principles: [], goal: "Uscita dal basso", days: [] };
    create.mockReturnValue({
      finalMessage: async () => ({
        stop_reason: "end_turn",
        content: [{ type: "text", text: JSON.stringify(draft) }],
        usage: {
          input_tokens: 9000,
          output_tokens: 7000,
          cache_read_input_tokens: 3000,
          cache_creation_input_tokens: 0,
        },
      }),
    });
    const r = await call({ kind: "week", teamId: TEAM, context });
    expect(r).toEqual({ status: 200, body: draft });
    const params = create.mock.calls[0]![0];
    expect(params.model).toBe("claude-opus-5-5");
    expect(params.output_config.format.type).toBe("json_schema");
    expect(JSON.stringify(params.messages)).not.toContain("Cognomeuno");
    expect(settled).toEqual([
      { p_id: "r1", p_ok: true, p_input: 9000, p_output: 7000, p_cache_read: 3000, p_cache_write: 0 },
    ]);
  });

  it("the assistant streams the answer and records its tokens", async () => {
    vi.stubGlobal("fetch", supabase([]));
    create.mockReturnValue({
      async *[Symbol.asyncIterator]() {
        yield { type: "content_block_delta", delta: { type: "text_delta", text: "Carico " } };
        yield { type: "content_block_delta", delta: { type: "text_delta", text: "in linea." } };
      },
      finalMessage: async () => ({ stop_reason: "end_turn", usage: { input_tokens: 5000, output_tokens: 300 } }),
      abort: () => undefined,
    });
    const { default: handler } = await import("../ai");
    const r = res();
    await handler(
      {
        method: "POST",
        headers: { authorization: "Bearer t" },
        body: { kind: "chat", teamId: TEAM, context, messages: [{ role: "user", content: "Carichi?" }] },
      } as never,
      r as never,
    );
    expect(r.body).toBe("Carico in linea.");
    expect(settled).toMatchObject([{ p_ok: true, p_input: 5000, p_output: 300 }]);
  });

  it("an answer that cannot be read gives the credits back", async () => {
    vi.stubGlobal("fetch", supabase([]));
    create.mockReturnValue({
      finalMessage: async () => ({
        stop_reason: "end_turn",
        content: [{ type: "text", text: "non è JSON" }],
        usage: { input_tokens: 100, output_tokens: 50 },
      }),
    });
    expect(await call({ kind: "week", teamId: TEAM, context })).toEqual({ status: 502, body: { error: "bad_answer" } });
    expect(settled).toMatchObject([{ p_id: "r1", p_ok: false, p_input: 100, p_output: 50 }]);
  });

  it("Train free (every new account) uses the AI with the credits of its plan", async () => {
    vi.stubGlobal("fetch", supabase([], undefined, [{ module: "train", tier: "free", active: true }]));
    create.mockReturnValue({
      finalMessage: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: "{}" }] }),
    });
    await call({ kind: "week", teamId: TEAM, context });
    expect(create).toHaveBeenCalled();
  });

  it("without a plan that grants credits the database says no, and the model is not called", async () => {
    vi.stubGlobal("fetch", supabase([], { ok: false, reason: "needs_ai" }));
    expect(await call({ kind: "week", teamId: TEAM, context })).toEqual({ status: 403, body: { error: "needs_ai" } });
    expect(create).not.toHaveBeenCalled();
  });

  it("draws a board from text without the team's picture, for Board Pro or Train only", async () => {
    const draft = { title: "Uscita", pitch: "half", entities: [{ id: "a1" }], phases: [{ positions: [] }] };
    create.mockReturnValue({
      finalMessage: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(draft) }] }),
    });
    vi.stubGlobal("fetch", supabase([], undefined, [{ module: "board", tier: "free", active: true }]));
    expect((await call({ kind: "board", teamId: TEAM, request: "uscita a 3" })).body).toEqual({
      error: "needs_board_pro",
    });
    vi.stubGlobal("fetch", supabase([], undefined, [{ module: "board", tier: "pro", active: true }]));
    const r = await call({ kind: "board", teamId: TEAM, request: "uscita a 3" });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ title: "Uscita", pitch: "half" });
    const params = create.mock.calls.at(-1)![0];
    expect(params.output_config.format.schema.required).toContain("phases");
    expect(JSON.stringify(params.messages)).toContain("uscita a 3");
  });

  // C1 (docs/PIANO_CRITICITA.md): limits checked before the model and before any credit is taken.
  describe("limits", () => {
    /** Whether ai_begin was called (a credit taken). */
    const begun = (f: ReturnType<typeof supabase>) => f.mock.calls.some(([u]) => String(u).includes("/rpc/ai_begin"));

    it("refuses a body declared over 200 KB before reading it, and one larger than declared", async () => {
      const f = supabase([]);
      vi.stubGlobal("fetch", f);
      const declared = await call({ kind: "week", teamId: TEAM, context }, "Bearer t", {
        "content-length": String(MAX_BODY_BYTES + 1),
      });
      expect(declared).toEqual({ status: 413, body: { error: "too_large" } });
      expect(f).not.toHaveBeenCalled();
      const big = await call({ kind: "week", teamId: TEAM, context, request: "x".repeat(MAX_BODY_BYTES) });
      expect(big).toEqual({ status: 413, body: { error: "too_large" } });
      expect(begun(f)).toBe(false);
      expect(count).not.toHaveBeenCalled();
      expect(create).not.toHaveBeenCalled();
    });

    it("counts the bytes read from the stream too", async () => {
      vi.stubGlobal("fetch", supabase([]));
      const { default: handler } = await import("../ai");
      const r = res();
      const chunk = Buffer.alloc(64 * 1024, 32);
      const req = Object.assign(
        (async function* () {
          for (let i = 0; i < 4; i++) yield chunk;
        })(),
        { method: "POST", headers: { authorization: "Bearer t" } },
      );
      await handler(req as never, r as never);
      expect(r.statusCode).toBe(413);
      expect(JSON.parse(r.body)).toEqual({ error: "too_large" });
    });

    it("drops the fields AiContext does not have: they never reach the model", async () => {
      vi.stubGlobal("fetch", supabase([]));
      create.mockReturnValue({
        finalMessage: async () => ({
          stop_reason: "end_turn",
          content: [{ type: "text", text: JSON.stringify({ observations: [], principles: [], days: [] }) }],
        }),
      });
      const inflated = {
        ...context,
        extra: "campo-sconosciuto-esterno",
        team: { ...context.team, note: "campo-sconosciuto-squadra" },
        library: [{ ...context.library[0], blob: "campo-sconosciuto-libreria" }],
      };
      expect((await call({ kind: "week", teamId: TEAM, context: inflated })).status).toBe(200);
      const sent = JSON.stringify(create.mock.calls[0]![0]) + JSON.stringify(count.mock.calls[0]![0]);
      expect(sent).not.toContain("campo-sconosciuto");
      expect(sent).toContain("Rondo 4c2");
    });

    it("refuses a context out of shape or over its caps, without taking credits", async () => {
      const f = supabase([]);
      vi.stubGlobal("fetch", f);
      const long = { ...context, cycle: { name: "x".repeat(301), goals: null, principles: [] } };
      expect(await call({ kind: "week", teamId: TEAM, context: long })).toEqual({
        status: 400,
        body: { error: "bad_request" },
      });
      const many = { ...context, library: Array.from({ length: 201 }, () => context.library[0]) };
      expect((await call({ kind: "week", teamId: TEAM, context: many })).status).toBe(400);
      const wrong = { ...context, loads: { ...context.loads, realWeek: "molto" } };
      expect((await call({ kind: "week", teamId: TEAM, context: wrong })).status).toBe(400);
      expect(begun(f)).toBe(false);
      expect(create).not.toHaveBeenCalled();
    });

    it("refuses a prompt over the kind's input tokens with too_long: no credit taken, no model", async () => {
      const f = supabase([]);
      vi.stubGlobal("fetch", f);
      count.mockResolvedValue({ input_tokens: MAX_INPUT_TOKENS.week + 1, context_management: null });
      expect(await call({ kind: "week", teamId: TEAM, context })).toEqual({
        status: 413,
        body: { error: "too_long" },
      });
      expect(count.mock.calls[0]![0].model).toBe("claude-opus-5-5");
      expect(count.mock.calls[0]![0].output_config.format.type).toBe("json_schema");
      expect(begun(f)).toBe(false);
      expect(settled).toEqual([]);
      expect(create).not.toHaveBeenCalled();
    });

    it("counts the whole conversation of the assistant: 30 long messages are summed, not only the last", async () => {
      const f = supabase([]);
      vi.stubGlobal("fetch", f);
      count.mockResolvedValue({ input_tokens: MAX_INPUT_TOKENS.chat + 1, context_management: null });
      // 30 × 6,000 characters stay under 200 KB; the count sees all of them.
      const messages = Array.from({ length: 30 }, (_, i) => ({
        role: i % 2 && i < 29 ? "assistant" : "user",
        content: `${i} ${"a".repeat(5998)}`,
      }));
      expect(await call({ kind: "chat", teamId: TEAM, context, messages })).toEqual({
        status: 413,
        body: { error: "too_long" },
      });
      const counted = count.mock.calls[0]![0];
      expect(counted.messages).toHaveLength(30);
      expect(JSON.stringify(counted.system)).toContain("Rondo 4c2");
      expect(begun(f)).toBe(false);
      expect(create).not.toHaveBeenCalled();
    });

    it("30 messages of 8,000 characters (cut already) are over 200 KB together: refused, no credit taken", async () => {
      const f = supabase([]);
      vi.stubGlobal("fetch", f);
      const messages = Array.from({ length: 30 }, (_, i) => ({
        role: i % 2 && i < 29 ? "assistant" : "user",
        content: "b".repeat(8000),
      }));
      expect(await call({ kind: "chat", teamId: TEAM, context, messages })).toEqual({
        status: 413,
        body: { error: "too_large" },
      });
      expect(begun(f)).toBe(false);
    });

    it("the board from text needs no context and is counted like the others", async () => {
      vi.stubGlobal("fetch", supabase([], undefined, [{ module: "board", tier: "pro", active: true }]));
      create.mockReturnValue({
        finalMessage: async () => ({
          stop_reason: "end_turn",
          content: [
            {
              type: "text",
              text: JSON.stringify({ title: "U", pitch: "half", entities: [{ id: "a" }], phases: [{ positions: [] }] }),
            },
          ],
        }),
      });
      expect((await call({ kind: "board", teamId: TEAM, request: "pressing alto" })).status).toBe(200);
      expect(count).toHaveBeenCalledTimes(1);
      expect(count.mock.calls[0]![0].system).toHaveLength(1);
      count.mockResolvedValue({ input_tokens: MAX_INPUT_TOKENS.board + 1, context_management: null });
      expect((await call({ kind: "board", teamId: TEAM, request: "pressing alto" })).body).toEqual({
        error: "too_long",
      });
    });

    it("a failed count opens nothing and takes no credit", async () => {
      const f = supabase([]);
      vi.stubGlobal("fetch", f);
      const { default: Anthropic } = await import("@anthropic-ai/sdk");
      const RateLimit = Anthropic.RateLimitError as unknown as new (message: string) => Error;
      count.mockRejectedValue(new RateLimit("busy"));
      expect(await call({ kind: "week", teamId: TEAM, context })).toEqual({
        status: 429,
        body: { error: "rate_limited" },
      });
      expect(begun(f)).toBe(false);
      expect(settled).toEqual([]);
    });

    it("the schema of context and AiContext stay the same type (checked by typecheck, both ways)", () => {
      // What the schema lets through is an AiContext, and every AiContext of the app passes the schema's types.
      const out = (x: z.output<typeof aiContextSchema>): AiContext => x;
      const into = (x: AiContext): z.input<typeof aiContextSchema> => x;
      expect(into(out(aiContextSchema.parse(context)))).toEqual(context);
    });

    it("the token limits never cost more than 8 times the kind's estimate (the cap of ai_end)", () => {
      // Prices and credits as the database has them (migration 20261125150000_ai_credits.sql).
      const sql = readFileSync(
        new URL("../../../../supabase/migrations/20261125150000_ai_credits.sql", import.meta.url),
        "utf8",
      );
      const setting = (name: string) =>
        Number(new RegExp(`${name}\\s+numeric\\([^)]*\\) not null default ([0-9.]+)`).exec(sql)![1]);
      const eurPerToken = (setting("usd_per_mtok_input") * setting("eur_per_usd")) / 1_000_000;
      const creditEur = setting("credit_eur");
      const kinds = Object.keys(MAX_INPUT_TOKENS) as AiKind[];
      expect(kinds.sort()).toEqual([
        "adapt",
        "board",
        "chat",
        "drawing",
        "exercise",
        "review",
        "session",
        "today",
        "week",
      ]);
      for (const kind of kinds) {
        const credits = Number(new RegExp(`when '${kind}' then (\\d+)`).exec(sql)![1]);
        expect(credits, kind).toBeGreaterThan(0);
        expect(MAX_INPUT_TOKENS[kind] * eurPerToken, kind).toBeLessThanOrEqual(8 * credits * creditEur);
      }
    });
  });
});
