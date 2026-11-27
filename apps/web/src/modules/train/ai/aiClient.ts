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
import { lastMessages } from "../../../../api/_ai/contract";
import { it } from "../../../it";
import { supabase } from "../../../store";
import { track } from "../../../telemetry/telemetry";

const t = it.modules.train.ai;

async function headers(): Promise<Record<string, string>> {
  const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : undefined;
  return { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) };
}

const endpoint = () => new URL("api/ai", `${location.origin}${location.pathname}`).toString();

/** The day the credits come back («1 dicembre»), from the ISO date the server sends. */
export function resetsOn(iso: string | undefined): string {
  const d = iso ? new Date(`${iso}T12:00:00`) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString("it-IT", { day: "numeric", month: "long" }) : "";
}

/** What the server says when it refuses: the code, and for credits and cap the numbers of the month. */
interface ErrorBody {
  error?: string;
  missing?: string[];
  used?: number;
  allowance?: number;
  resets?: string;
}

function errorOf(body: ErrorBody, status: number): Error {
  // The platform refuses an oversized body before the function, without a JSON body.
  const code = body.error ?? (status === 413 ? "too_large" : undefined);
  if (code === "not_configured" && body.missing?.length) return new Error(t.errors.missing(body.missing.join(", ")));
  if (code === "credits")
    return new Error(t.errors.credits(body.used ?? 0, body.allowance ?? 0, resetsOn(body.resets)));
  if (code === "ai_budget") return new Error(t.errors.ai_budget(resetsOn(body.resets)));
  const known = code && code in t.errors ? t.errors[code as keyof typeof t.errors] : null;
  return new Error(typeof known === "string" ? known : t.errors.generic(status));
}

/** The AI credits of the month for the coach (the assistant shows them); null without accounts. */
export interface AiCredits {
  admin: boolean;
  plan?: string | null;
  /** -1 = unlimited. */
  allowance?: number | null;
  used: number;
  resets: string;
}

export async function aiCredits(orgId: string): Promise<AiCredits | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("my_ai_credits", { p_org: orgId });
  return error ? null : (data as AiCredits);
}

/** Fired after every request to the AI, so whoever shows the credits reads them again. */
export const AI_CREDITS_EVENT = "trama:ai-credits";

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
  window.dispatchEvent(new Event(AI_CREDITS_EVENT));
  if (!res.ok) throw errorOf((await res.json().catch(() => ({}))) as ErrorBody, res.status);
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
  // Only what the function reads (the last messages, each cut): a long conversation does not grow the request.
  const res = await call("chat", teamId, context, { messages: lastMessages(messages) });
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    const err = /\n\[\[TRAMA_ERROR:(\w+)\]\]$/.exec(text);
    onText(err ? text.slice(0, err.index) : text);
    if (err) throw errorOf({ error: err[1] ?? "" }, 200);
  }
  // The request is closed now (tokens recorded): the credits shown can be read again.
  window.dispatchEvent(new Event(AI_CREDITS_EVENT));
  return text;
}
