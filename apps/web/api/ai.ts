/**
 * Trama Train AI (Vercel function, `POST /api/ai`): the week proposed by the AI, a session built by the AI,
 * and the assistant's chat. The Anthropic key stays here (ANTHROPIC_API_KEY, Vercel environment variables).
 * Before calling the model: the user must be signed in, have Trama Train active on the team's organisation, the
 * request must hold no player name (the function reads the squad with the user's own token and refuses the request
 * otherwise), the request must stay within the limits of `_ai/limits.ts` (body size, shape of `context`, input tokens
 * counted before any credit is taken), and `ai_begin` must find the credits of the month and, on the free plan, room under the cap in euro
 * (migration 20261125150000_ai_credits). After the answer `ai_end` records the tokens and the real cost; a failed
 * request gives its credits back. Nothing of the prompt or the answer is stored.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import Anthropic from "@anthropic-ai/sdk";
import {
  dataOf,
  findNames,
  lastMessages,
  methodPrompt,
  DRAWING_SCHEMA,
  EXERCISE_SCHEMA,
  readBoardDraft,
  readTodayDraft,
  TODAY_SCHEMA,
  readDrawing,
  BOARD_SCHEMA,
  readExerciseDraft,
  readReviewAnalysis,
  readSessionDraft,
  readWeekDraft,
  REVIEW_SCHEMA,
  SESSION_SCHEMA,
  SYSTEM,
  userPrompt,
  WEEK_SCHEMA,
  type AiContext,
  type AiKind,
} from "./_ai/contract.js";
import { aiContextSchema, MAX_BODY_BYTES, MAX_INPUT_TOKENS } from "./_ai/limits.js";

const MODEL = "claude-opus-5-5";
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_KEY;

type Req = IncomingMessage & { body?: unknown };

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(body));
}

/** The tokens of an answer, as `ai_end` records them (the cost is computed in the database). */
type Usage = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};

/** What `ai_begin` answers: the id of the open request, or why it is refused. */
type Begin =
  | { ok: true; id: string }
  | { ok: false; reason: "needs_ai" | "credits" | "budget"; used?: number; allowance?: number; resets?: string };

function supa(path: string, token: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}${path}`, {
    ...init,
    headers: { apikey: SUPABASE_KEY!, authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
  });
}

/** A body over `MAX_BODY_BYTES`: refused with 413 before it is parsed or checked any further. */
class TooLarge extends Error {}

async function readBody(req: Req): Promise<Record<string, unknown>> {
  // Already parsed by the platform: its size is measured again, the declared length can be missing.
  if (req.body && typeof req.body === "object") {
    if (Buffer.byteLength(JSON.stringify(req.body)) > MAX_BODY_BYTES) throw new TooLarge();
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === "string") {
    if (Buffer.byteLength(req.body) > MAX_BODY_BYTES) throw new TooLarge();
    return JSON.parse(req.body || "{}");
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new TooLarge();
    chunks.push(c as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

function cleanMessages(list: unknown): Anthropic.Beta.BetaMessageParam[] | null {
  if (!Array.isArray(list)) return null;
  const kept = list
    .filter(
      (m): m is { role: "user" | "assistant"; content: string } =>
        !!m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim() !== "",
    )
    .map((m) => ({ role: m.role, content: m.content }));
  const out = lastMessages(kept);
  return out.length && out[0]!.role === "user" && out.at(-1)!.role === "user" ? out : null;
}

/** The status and the code the app shows for an error of the AI service (or of reading its answer). */
function failure(error: unknown): [number, string] {
  if (error instanceof Anthropic.RateLimitError) return [429, "rate_limited"];
  if (error instanceof Anthropic.AuthenticationError) return [500, "server_key"];
  if (error instanceof Anthropic.APIUserAbortError) return [499, "aborted"];
  if (error instanceof Anthropic.APIError) return [502, `api_${error.status}`];
  if (error instanceof SyntaxError) return [502, "bad_answer"];
  return [502, "error"];
}

export default async function handler(req: Req, res: ServerResponse) {
  if (req.method !== "POST") return send(res, 405, { error: "method" });
  // Which variables are missing (names only, never values), to fix them on Vercel.
  const missing = [
    ...(process.env.ANTHROPIC_API_KEY ? [] : ["ANTHROPIC_API_KEY"]),
    ...(SUPABASE_URL ? [] : ["VITE_SUPABASE_URL"]),
    ...(SUPABASE_KEY ? [] : ["VITE_SUPABASE_KEY"]),
  ];
  if (missing.length) return send(res, 503, { error: "not_configured", missing });
  // A body declared too large is refused before anything else (the bytes read are counted again below).
  if (Number(req.headers["content-length"] ?? 0) > MAX_BODY_BYTES) return send(res, 413, { error: "too_large" });

  // 1. Who is asking.
  const token = String(req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return send(res, 401, { error: "sign_in" });
  const who = await supa("/auth/v1/user", token);
  if (!who.ok) return send(res, 401, { error: "sign_in" });

  let body: Record<string, unknown>;
  try {
    body = await readBody(req);
  } catch (error) {
    return send(res, error instanceof TooLarge ? 413 : 400, {
      error: error instanceof TooLarge ? "too_large" : "bad_request",
    });
  }
  const kind = body.kind as AiKind;
  if (!["week", "session", "chat", "review", "exercise", "drawing", "adapt", "board", "today"].includes(kind))
    return send(res, 400, { error: "bad_request" });
  const teamId = String(body.teamId ?? "");
  // Only the fields of AiContext, within their caps: unknown fields are dropped, an oversized one refuses the request.
  let context: AiContext | undefined;
  if (body.context !== undefined && body.context !== null) {
    const parsed = aiContextSchema.safeParse(body.context);
    if (!parsed.success) return send(res, 400, { error: "bad_request" });
    context = parsed.data;
  }
  const request = typeof body.request === "string" ? body.request.slice(0, 8000) : "";
  const messages = kind === "chat" ? cleanMessages(body.messages) : null;
  // The board from text needs no picture of the team: only the coach's description.
  if (!/^[0-9a-f-]{36}$/.test(teamId) || (!context && kind !== "board") || (kind === "chat" && !messages))
    return send(res, 400, { error: "bad_request" });

  // 2. The team, with the user's rights, and Trama Train active on its organisation.
  const teams = (await (await supa(`/rest/v1/teams?id=eq.${teamId}&select=org_id`, token)).json()) as {
    org_id: string;
  }[];
  const orgId = teams[0]?.org_id;
  if (!orgId) return send(res, 403, { error: "forbidden" });
  const rights = (await (
    await supa("/rest/v1/rpc/my_entitlements", token, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ p_org: orgId }),
    })
  ).json()) as { module: string; active: boolean }[];
  const active = (m: string) => Array.isArray(rights) && rights.some((r) => r.module === m && r.active);
  // Paid tier of a module (pro or club).
  const paid = (m: string) =>
    Array.isArray(rights) && rights.some((r) => r.module === m && r.active && (r as { tier?: string }).tier !== "free");
  // The board from text: Trama Board Pro or Train; everything else: Train, free plan included (since 25/11 with few
  // credits a month and a cap on what the free plan spends: ai_begin below).
  if (kind === "board" ? !paid("board") && !active("train") : !active("train"))
    return send(res, 403, { error: kind === "board" ? "needs_board_pro" : "needs_train" });

  // 3. Never names towards the AI: the squad, read with the user's token, must not appear in the request.
  const players = (await (
    await supa(`/rest/v1/players?team_id=eq.${teamId}&select=first_name,last_name`, token)
  ).json()) as { first_name: string | null; last_name: string }[];
  const names = players.flatMap((p) => [
    p.last_name,
    p.first_name ?? "",
    `${p.first_name ?? ""} ${p.last_name}`.trim(),
  ]);
  const text = JSON.stringify(context) + request + JSON.stringify(messages ?? []);
  if (findNames(text, names).length) return send(res, 422, { error: "names" });

  // 4. The prompt, and its input tokens counted before any credit is taken: a request too long is refused here.
  const answers = {
    week: [WEEK_SCHEMA, readWeekDraft],
    session: [SESSION_SCHEMA, readSessionDraft],
    adapt: [SESSION_SCHEMA, readSessionDraft],
    review: [REVIEW_SCHEMA, readReviewAnalysis],
    exercise: [EXERCISE_SCHEMA, readExerciseDraft],
    drawing: [DRAWING_SCHEMA, readDrawing],
    board: [BOARD_SCHEMA, readBoardDraft],
    today: [TODAY_SCHEMA, readTodayDraft],
  } as const;
  const answer = kind === "chat" ? null : answers[kind];
  const prompt: Pick<Anthropic.Beta.MessageCountTokensParams, "system" | "messages" | "output_config"> =
    kind === "chat"
      ? {
          // 5a. The assistant: the answer is streamed as text.
          output_config: { effort: "medium" },
          system: [
            { type: "text", text: SYSTEM.chat, cache_control: { type: "ephemeral" } },
            { type: "text", text: methodPrompt(context!, "chat") },
            { type: "text", text: `Dati della squadra (anonimi):\n${JSON.stringify(dataOf(context!))}` },
          ],
          messages: messages!,
        }
      : {
          // 5b. Week, session or post-match analysis: JSON with the schema of the answer.
          output_config: { effort: "medium", format: { type: "json_schema", schema: answer![0] } },
          system: [
            { type: "text", text: SYSTEM[kind], cache_control: { type: "ephemeral" } },
            ...(context ? [{ type: "text" as const, text: methodPrompt(context, kind) }] : []),
          ],
          messages: [
            {
              role: "user",
              content: kind === "board" ? `Situazione da disegnare: ${request}` : userPrompt(kind, context!, request),
            },
          ],
        };
  const client = new Anthropic(); // ANTHROPIC_API_KEY
  try {
    const counted = await client.beta.messages.countTokens({ model: MODEL, ...prompt });
    if (counted.input_tokens > MAX_INPUT_TOKENS[kind]) return send(res, 413, { error: "too_long" });
  } catch (error) {
    // Nothing is open yet: no credit to give back.
    const [status, code] = failure(error);
    return send(res, status, { error: code });
  }

  // 5. Credits of the month and, on the free plan, the cap in euro: the database decides and opens the request.
  const opened = await supa("/rest/v1/rpc/ai_begin", token, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_org: orgId, p_kind: kind }),
  });
  if (!opened.ok) return send(res, 403, { error: "forbidden" });
  const begin = (await opened.json()) as Begin;
  if (!begin.ok) {
    if (begin.reason === "needs_ai") return send(res, 403, { error: "needs_ai" });
    if (begin.reason === "budget") return send(res, 429, { error: "ai_budget", resets: begin.resets });
    return send(res, 429, { error: "credits", used: begin.used, allowance: begin.allowance, resets: begin.resets });
  }
  // Closes the request: the tokens of the answer, and whether it went well (a failed one gives its credits back).
  // Never blocks the answer: a missed record only leaves the estimate counted.
  const settle = async (ok: boolean, usage?: Usage) => {
    try {
      await supa("/rest/v1/rpc/ai_end", token, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          p_id: begin.id,
          p_ok: ok,
          p_input: usage?.input_tokens ?? 0,
          p_output: usage?.output_tokens ?? 0,
          p_cache_read: usage?.cache_read_input_tokens ?? 0,
          p_cache_write: usage?.cache_creation_input_tokens ?? 0,
        }),
      });
    } catch {
      // the estimate stays counted
    }
  };

  // Text already sent to the coach: an answer cut short (closed page, error) still counts as used.
  let wrote = false;
  try {
    if (!answer) {
      const stream = client.beta.messages.stream({
        model: MODEL,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        ...prompt,
      });
      res.on("close", () => {
        if (!res.writableEnded) stream.abort();
      });
      res.statusCode = 200;
      res.setHeader("content-type", "text/plain; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          res.write(event.delta.text);
          wrote = true;
        }
      }
      const final = await stream.finalMessage();
      await settle(final.stop_reason !== "refusal" && wrote, final.usage);
      if (final.stop_reason === "refusal") res.write("\n[[TRAMA_ERROR:refusal]]");
      else if (final.stop_reason === "max_tokens") res.write("\n[[TRAMA_ERROR:max_tokens]]");
      res.end();
      return;
    }

    const read = answer[1];
    const final = await client.beta.messages
      .stream({
        model: MODEL,
        max_tokens: 32000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        ...prompt,
      })
      .finalMessage();
    if (final.stop_reason === "refusal" || final.stop_reason === "max_tokens") {
      await settle(false, final.usage);
      return send(res, final.stop_reason === "refusal" ? 422 : 502, { error: final.stop_reason });
    }
    const json = final.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    let draft: ReturnType<typeof read> = null;
    try {
      draft = read(JSON.parse(json) as unknown);
    } catch {
      draft = null;
    }
    await settle(!!draft, final.usage);
    if (!draft) return send(res, 502, { error: "bad_answer" });
    return send(res, 200, draft);
  } catch (error) {
    await settle(wrote);
    const [status, code] = failure(error);
    if (!res.headersSent) return send(res, status, { error: code });
    res.write(`\n[[TRAMA_ERROR:${code}]]`);
    res.end();
  }
}
