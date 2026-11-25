/**
 * The AI function refuses before calling the model (no configuration, no sign-in, names in the request, credits or cap
 * of the month) and records the tokens of every answer it gets.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.fn();
vi.mock("@anthropic-ai/sdk", () => {
  class Anthropic {
    beta = { messages: { stream: create } };
    static APIError = class extends Error {};
    static RateLimitError = class extends Error {};
    static AuthenticationError = class extends Error {};
    static APIUserAbortError = class extends Error {};
  }
  return { default: Anthropic };
});

const TEAM = "00000000-0000-4000-8000-000000000001";
const context = { team: {}, week: { events: [] }, library: [] };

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

async function call(body: unknown, auth = "Bearer t") {
  const { default: handler } = await import("./ai");
  const r = res();
  await handler({ method: "POST", headers: { authorization: auth }, body } as never, r as never);
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null };
}

describe("AI function", () => {
  beforeEach(() => {
    vi.resetModules();
    create.mockReset();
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
    const { default: handler } = await import("./ai");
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
});
