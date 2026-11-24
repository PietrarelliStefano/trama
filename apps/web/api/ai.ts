/**
 * Trama Train AI (Vercel function, `POST /api/ai`): the week proposed by the AI, a session built by the AI,
 * and the assistant's chat. The Anthropic key stays here (ANTHROPIC_API_KEY, Vercel environment variables).
 * Before calling the model: the user must be signed in, have Trama Train active on the team's organisation,
 * be under the daily limit (AI_DAILY_LIMIT, 80 by default), and the request must hold no player name (the
 * function reads the squad with the user's own token and refuses the request otherwise). Nothing of the
 * prompt or the answer is stored: only one `ai_usage` row per request.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import Anthropic from "@anthropic-ai/sdk";
import {
  dataOf,
  findNames,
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

const MODEL = "claude-opus-5-5";
const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 80);
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_KEY;

type Req = IncomingMessage & { body?: unknown };

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(body));
}

function supa(path: string, token: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}${path}`, {
    ...init,
    headers: { apikey: SUPABASE_KEY!, authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
  });
}

async function readBody(req: Req): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === "object") return req.body as Record<string, unknown>;
  if (typeof req.body === "string") return JSON.parse(req.body || "{}");
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

function cleanMessages(list: unknown): Anthropic.Beta.BetaMessageParam[] | null {
  if (!Array.isArray(list)) return null;
  const out = list
    .filter(
      (m): m is { role: "user" | "assistant"; content: string } =>
        !!m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim() !== "",
    )
    .slice(-30)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 8000) }));
  return out.length && out[0]!.role === "user" && out.at(-1)!.role === "user" ? out : null;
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

  // 1. Who is asking.
  const token = String(req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return send(res, 401, { error: "sign_in" });
  const who = await supa("/auth/v1/user", token);
  if (!who.ok) return send(res, 401, { error: "sign_in" });

  let body: Record<string, unknown>;
  try {
    body = await readBody(req);
  } catch {
    return send(res, 400, { error: "bad_request" });
  }
  const kind = body.kind as AiKind;
  if (!["week", "session", "chat", "review", "exercise", "drawing", "adapt", "board", "today"].includes(kind))
    return send(res, 400, { error: "bad_request" });
  const teamId = String(body.teamId ?? "");
  const context = body.context as AiContext | undefined;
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
  // Paid tier of a module (pro or club): the free tiers never spend the AI key.
  const paid = (m: string) =>
    Array.isArray(rights) && rights.some((r) => r.module === m && r.active && (r as { tier?: string }).tier !== "free");
  // The board from text: Trama Board Pro or Train with AI; everything else: Train pro or club. Train free (what every
  // new account has since 24/11) has no AI: it is given by hand, so strangers never spend Stefano's key.
  if (kind === "board" ? !paid("board") && !paid("train") : !paid("train"))
    return send(res, 403, {
      error: kind === "board" ? "needs_board_pro" : active("train") ? "needs_ai" : "needs_train",
    });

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

  // 4. Daily limit per user.
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const count = await supa(`/rest/v1/ai_usage?select=id&created_at=gte.${encodeURIComponent(since)}`, token, {
    headers: { Prefer: "count=exact", Range: "0-0" },
  });
  const used = Number((count.headers.get("content-range") ?? "*/0").split("/")[1]) || 0;
  if (used >= DAILY_LIMIT) return send(res, 429, { error: "daily_limit", limit: DAILY_LIMIT });
  await supa("/rest/v1/ai_usage", token, {
    method: "POST",
    headers: { "content-type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ org_id: orgId, kind }),
  });

  const client = new Anthropic(); // ANTHROPIC_API_KEY
  try {
    if (kind === "chat") {
      // 5a. The assistant: the answer is streamed as text.
      const stream = client.beta.messages.stream({
        model: MODEL,
        max_tokens: 16000,
        output_config: { effort: "medium" },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: [
          { type: "text", text: SYSTEM.chat, cache_control: { type: "ephemeral" } },
          { type: "text", text: methodPrompt(context!, "chat") },
          { type: "text", text: `Dati della squadra (anonimi):\n${JSON.stringify(dataOf(context!))}` },
        ],
        messages: messages!,
      });
      res.on("close", () => {
        if (!res.writableEnded) stream.abort();
      });
      res.statusCode = 200;
      res.setHeader("content-type", "text/plain; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") res.write(event.delta.text);
      }
      const final = await stream.finalMessage();
      if (final.stop_reason === "refusal") res.write("\n[[TRAMA_ERROR:refusal]]");
      else if (final.stop_reason === "max_tokens") res.write("\n[[TRAMA_ERROR:max_tokens]]");
      res.end();
      return;
    }

    // 5b. Week, session or post-match analysis: JSON with the schema of the answer.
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
    const [schema, read] = answers[kind];
    const final = await client.beta.messages
      .stream({
        model: MODEL,
        max_tokens: 32000,
        output_config: {
          effort: "medium",
          format: { type: "json_schema", schema },
        },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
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
      })
      .finalMessage();
    if (final.stop_reason === "refusal") return send(res, 422, { error: "refusal" });
    if (final.stop_reason === "max_tokens") return send(res, 502, { error: "max_tokens" });
    const json = final.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    const parsed: unknown = JSON.parse(json);
    const draft = read(parsed);
    if (!draft) return send(res, 502, { error: "bad_answer" });
    return send(res, 200, draft);
  } catch (error) {
    let code = "error";
    let status = 502;
    if (error instanceof Anthropic.RateLimitError) {
      code = "rate_limited";
      status = 429;
    } else if (error instanceof Anthropic.AuthenticationError) {
      code = "server_key";
      status = 500;
    } else if (error instanceof Anthropic.APIUserAbortError) {
      code = "aborted";
      status = 499;
    } else if (error instanceof Anthropic.APIError) {
      code = `api_${error.status}`;
    } else if (error instanceof SyntaxError) {
      code = "bad_answer";
    }
    if (!res.headersSent) return send(res, status, { error: code });
    res.write(`\n[[TRAMA_ERROR:${code}]]`);
    res.end();
  }
}
