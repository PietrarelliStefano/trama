/** The AI function refuses before calling the model: no configuration, no sign-in, names in the request, limit reached. */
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

function supabase(
  players: { first_name: string | null; last_name: string }[],
  used = 0,
  rights: unknown[] = [{ module: "train", tier: "club", active: true }],
) {
  return vi.fn(async (url: string) => {
    const u = String(url);
    const json = (v: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(v), { headers });
    if (u.endsWith("/auth/v1/user")) return json({ id: "u" });
    if (u.includes("/rest/v1/teams")) return json([{ org_id: "o" }]);
    if (u.includes("/rpc/my_entitlements")) return json(rights);
    if (u.includes("/rest/v1/players")) return json(players);
    if (u.includes("/rest/v1/ai_usage?")) return json([], { "content-range": `0-0/${used}` });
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

  it("stops at the daily limit", async () => {
    vi.stubGlobal("fetch", supabase([], 80));
    const r = await call({ kind: "week", teamId: TEAM, context });
    expect(r.status).toBe(429);
    expect(create).not.toHaveBeenCalled();
  });

  it("asks the model for the week with the JSON schema and returns the draft", async () => {
    vi.stubGlobal("fetch", supabase([{ first_name: null, last_name: "Cognomeuno" }]));
    const draft = { observations: ["ok"], principles: [], goal: "Uscita dal basso", days: [] };
    create.mockReturnValue({
      finalMessage: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(draft) }] }),
    });
    const r = await call({ kind: "week", teamId: TEAM, context });
    expect(r).toEqual({ status: 200, body: draft });
    const params = create.mock.calls[0]![0];
    expect(params.model).toBe("claude-opus-5-5");
    expect(params.output_config.format.type).toBe("json_schema");
    expect(JSON.stringify(params.messages)).not.toContain("Cognomeuno");
  });

  it("Train free (every new account) has no AI: it says so without calling the model", async () => {
    vi.stubGlobal("fetch", supabase([], 0, [{ module: "train", tier: "free", active: true }]));
    expect(await call({ kind: "week", teamId: TEAM, context: {} })).toEqual({
      status: 403,
      body: { error: "needs_ai" },
    });
  });

  it("draws a board from text without the team's picture, for Board Pro or Train only", async () => {
    const draft = { title: "Uscita", pitch: "half", entities: [{ id: "a1" }], phases: [{ positions: [] }] };
    create.mockReturnValue({
      finalMessage: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(draft) }] }),
    });
    vi.stubGlobal("fetch", supabase([], 0, [{ module: "board", tier: "free", active: true }]));
    expect((await call({ kind: "board", teamId: TEAM, request: "uscita a 3" })).body).toEqual({
      error: "needs_board_pro",
    });
    vi.stubGlobal("fetch", supabase([], 0, [{ module: "board", tier: "pro", active: true }]));
    const r = await call({ kind: "board", teamId: TEAM, request: "uscita a 3" });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ title: "Uscita", pitch: "half" });
    const params = create.mock.calls.at(-1)![0];
    expect(params.output_config.format.schema.required).toContain("phases");
    expect(JSON.stringify(params.messages)).toContain("uscita a 3");
  });
});
