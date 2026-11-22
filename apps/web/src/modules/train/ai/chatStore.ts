/**
 * The assistant's conversation as state of the app, not of a page (22/11: «se cambio pagina la perde»): an answer
 * keeps arriving while the coach moves around, the panel stays open, and every conversation is saved in the
 * account (`train_chat_threads`, TrainMind's «Storico»). Tiny on purpose: the suite's shell reads it.
 */
import type { ChatMessage, ChatThreadSummary, Team } from "@trama/core-data";
import { mondayOf } from "@trama/method";
import { useSyncExternalStore } from "react";
import { core } from "../../../store";
import { today } from "../../../team/dates";
import { askAssistant } from "./aiClient";
import { aiContext } from "./context";

export interface ChatState {
  teamId: string | null;
  open: boolean;
  /** The conversation on screen; null until its first answer is saved. */
  threadId: string | null;
  messages: ChatMessage[];
  busy: boolean;
  error: string;
  /** The list of saved conversations is on screen instead of the conversation. */
  showHistory: boolean;
  history: ChatThreadSummary[];
  /** The week the questions are about (the one open in Train › Settimana, otherwise this one). */
  monday: string;
}

const LAST = "trama.ai.chat";
const thisMonday = () => mondayOf(today());
const fresh = (teamId: string | null, monday = thisMonday()): ChatState => ({
  teamId,
  open: false,
  threadId: null,
  messages: [],
  busy: false,
  error: "",
  showHistory: false,
  history: [],
  monday,
});

let state: ChatState = fresh(null);
const listeners = new Set<() => void>();
function set(patch: Partial<ChatState>): void {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

function remember(teamId: string, threadId: string | null): void {
  try {
    if (threadId) localStorage.setItem(`${LAST}.${teamId}`, threadId);
    else localStorage.removeItem(`${LAST}.${teamId}`);
  } catch {
    // Private windows: the last conversation is found in the history.
  }
}
function lastThread(teamId: string): string | null {
  try {
    return localStorage.getItem(`${LAST}.${teamId}`);
  } catch {
    return null;
  }
}

/** Points the assistant at a team; on a change of team the last conversation of that team comes back. */
export function chatTeam(teamId: string | null): void {
  if (teamId === state.teamId) return;
  set(fresh(teamId, state.monday));
  if (!teamId) return;
  const id = lastThread(teamId);
  if (id)
    void core.getChatThread(id).then(
      (c) => state.teamId === teamId && !state.messages.length && c && set({ threadId: c.id, messages: c.messages }),
      () => undefined,
    );
}

export function setChatWeek(monday: string): void {
  if (monday !== state.monday) set({ monday });
}

export function openChat(open: boolean): void {
  set({ open });
}

export function newChat(): void {
  if (state.busy) return;
  if (state.teamId) remember(state.teamId, null);
  set({ threadId: null, messages: [], error: "", showHistory: false });
}

export async function showHistory(show: boolean): Promise<void> {
  set({ showHistory: show });
  if (show && state.teamId) {
    const teamId = state.teamId;
    const history = await core.listChatThreads(teamId).catch(() => []);
    if (state.teamId === teamId) set({ history });
  }
}

export async function loadChat(id: string): Promise<void> {
  if (state.busy) return;
  const c = await core.getChatThread(id).catch(() => null);
  if (!c || !state.teamId) return;
  remember(state.teamId, c.id);
  set({ threadId: c.id, messages: c.messages, showHistory: false, error: "" });
}

export async function deleteChat(id: string): Promise<void> {
  await core.deleteChatThread(id).catch(() => undefined);
  if (state.threadId === id) newChat();
  set({ history: state.history.filter((c) => c.id !== id) });
}

/** Sends a question; the answer streams into the state, then the conversation is saved. */
export async function sendChat(team: Team, text: string): Promise<void> {
  const q = text.trim();
  if (!q || state.busy) return;
  const history: ChatMessage[] = [...state.messages, { role: "user", content: q }];
  const week = state.monday;
  set({ messages: [...history, { role: "assistant", content: "", week }], busy: true, error: "", showHistory: false });
  const still = () => state.teamId === team.id;
  try {
    const context = await aiContext(team, week, { next: true });
    let last = "";
    const asked = history.slice(-30).map(({ role, content }) => ({ role, content }));
    await askAssistant(team.id, context, asked, (answer) => {
      last = answer;
      if (still()) set({ messages: [...history, { role: "assistant", content: answer, week }] });
    });
    const done: ChatMessage[] = [...history, { role: "assistant", content: last, week }];
    const saved = await core.saveChatThread(team.id, done, state.threadId ?? undefined).catch(() => null);
    if (still()) {
      if (saved) remember(team.id, saved.id);
      set({ threadId: saved?.id ?? state.threadId, messages: done, busy: false });
    }
  } catch (e) {
    if (still()) set({ messages: history, busy: false, error: (e as Error).message });
  }
}

/** Event the week page listens to: the assistant changed its sessions. */
export const WEEK_CHANGED_EVENT = "trama:week-changed";

/** Marks the changes of answer `index` as applied (the card then says so) and saves the conversation. */
export async function markApplied(team: Team, index: number, applied: number): Promise<void> {
  const messages = state.messages.map((m, k) => (k === index ? { ...m, applied } : m));
  set({ messages });
  dispatchEvent(new CustomEvent(WEEK_CHANGED_EVENT));
  if (state.threadId) await core.saveChatThread(team.id, messages, state.threadId).catch(() => undefined);
}

export function useChat(): ChatState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
