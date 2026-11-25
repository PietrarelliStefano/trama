/**
 * Calls the AI function (`/api/ai`) with the user's access token; errors come back as Italian messages.
 * The answer of the assistant is streamed: `onText` gets the text as it arrives.
 */
import type { BoardDraft } from "@trama/board-core";
import type {
  AiContext,
  AiDraftExercise,
  AiDrawing,
  AiKind,
  ReviewAnalysis,
  SessionDraft,
  TodayDraft,
  WeekDraft,
} from "../../../../api/_ai/contract";
import { it } from "../../../it";
import { supabase } from "../../../store";
import { track } from "../../../telemetry/telemetry";

const t = it.modules.train.ai;

async function headers(): Promise<Record<string, string>> {
  const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : undefined;
  return { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) };
}

const endpoint = () => new URL("api/ai", `${location.origin}${location.pathname}`).toString();

function errorOf(code: string | undefined, status: number, missing?: string[]): Error {
  if (code === "not_configured" && missing?.length) return new Error(t.errors.missing(missing.join(", ")));
  const known =
    code && code !== "generic" && code !== "missing" && code in t.errors
      ? t.errors[code as keyof typeof t.errors]
      : null;
  return new Error(typeof known === "string" ? known : t.errors.generic(status));
}

async function call(kind: AiKind, teamId: string, context: AiContext | undefined, extra: Record<string, unknown>) {
  let res: Response;
  try {
    res = await fetch(endpoint(), {
      method: "POST",
      headers: await headers(),
      body: JSON.stringify({ kind, teamId, context, ...extra }),
    });
  } catch {
    throw new Error(t.errors.offline);
  }
  track("ai.used", { kind, ok: res.ok });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string; missing?: string[] };
    throw errorOf(body.error, res.status, body.missing);
  }
  return res;
}

/** «Lavagna da testo» (Trama Board): the coach's description → the AI's draft of the board (the app makes it). */
export async function boardFromText(teamId: string, request: string): Promise<BoardDraft> {
  return (await (await call("board", teamId, undefined, { request })).json()) as BoardDraft;
}

/** «OGGI LA SQUADRA» per phase from the match reviews (TrainMind's «Compila "oggi" dalle analisi»). */
export async function todayFromReviews(teamId: string, context: AiContext, reviews: string): Promise<TodayDraft> {
  return (await (await call("today", teamId, context, { request: reviews })).json()) as TodayDraft;
}

export async function proposeWeek(teamId: string, context: AiContext, request = ""): Promise<WeekDraft> {
  return (await (await call("week", teamId, context, request ? { request } : {})).json()) as WeekDraft;
}

export async function proposeSession(teamId: string, context: AiContext, request: string): Promise<SessionDraft> {
  return (await (await call("session", teamId, context, { request })).json()) as SessionDraft;
}

/** One exercise, new or in place of another (the request says which and what to change). */
export async function proposeExercise(teamId: string, context: AiContext, request: string): Promise<AiDraftExercise> {
  return ((await (await call("exercise", teamId, context, { request })).json()) as { exercise: AiDraftExercise })
    .exercise;
}

/** The drawing of an exercise that has none (or a new one). */
export async function drawExercise(teamId: string, context: AiContext, request: string): Promise<AiDrawing> {
  return ((await (await call("drawing", teamId, context, { request })).json()) as { drawing: AiDrawing }).drawing;
}

/** The session's exercises adapted to the players present (numbers, teams, spaces). */
export async function adaptSession(teamId: string, context: AiContext, request: string): Promise<SessionDraft> {
  return (await (await call("adapt", teamId, context, { request })).json()) as SessionDraft;
}

/** What to train next week, from the coach's post-match review (TrainMind's «Com'è andata?»). */
export async function analyzeReview(teamId: string, context: AiContext): Promise<ReviewAnalysis> {
  return (await (await call("review", teamId, context, {})).json()) as ReviewAnalysis;
}

export async function askAssistant(
  teamId: string,
  context: AiContext,
  messages: { role: "user" | "assistant"; content: string }[],
  onText: (text: string) => void,
): Promise<string> {
  const res = await call("chat", teamId, context, { messages });
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    const err = /\n\[\[TRAMA_ERROR:(\w+)\]\]$/.exec(text);
    onText(err ? text.slice(0, err.index) : text);
    if (err) throw errorOf(err[1], 200);
  }
  return text;
}
