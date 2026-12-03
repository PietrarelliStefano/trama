/**
 * The assistant of Trama Train: a chat about the team's week, loads, principles and exercises, with the
 * anonymous picture of the week (never names). Answers are streamed. The state lives in `chatStore` (it survives
 * a change of page, 22/11) and every conversation is saved («Storico», TrainMind's `chat`); an answer can become
 * the next week's proposal («Trasforma in settimana»). Mounted once by the suite's shell on every page.
 */
import type { Team } from "@trama/core-data";
import { IconButton } from "@trama/ui";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { it } from "../../../it";
import { core } from "../../../store";
import { readStaffActions, staffText } from "../../../../api/_ai/contract";
import {
  chatTeam,
  deleteChat,
  loadChat,
  markApplied,
  newChat,
  openChat,
  sendChat,
  showHistory,
  useChat,
} from "./chatStore";
import { StaffCard } from "./StaffCard";
import { AI_CREDITS_EVENT, aiCredits, proposeWeek, resetsOn, type AiCredits } from "./aiClient";
import { aiContext, scrubNames } from "./context";
import { startWeekJob } from "./weekJob";

/** Closes the session sheet of the week page when the proposal starts (TrainPage listens). */
const WEEK_DRAFT_EVENT = "trama:week-draft";

const t = it.modules.train.ai;
const when = (iso: string) =>
  new Date(iso).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** The AI credits of the month, read again after every request (AI_CREDITS_EVENT). */
function useAiCredits(orgId: string, open: boolean): AiCredits | null {
  const [credits, setCredits] = useState<AiCredits | null>(null);
  useEffect(() => {
    if (!open) return;
    let live = true;
    const read = () => void aiCredits(orgId).then((c) => live && setCredits(c));
    read();
    window.addEventListener(AI_CREDITS_EVENT, read);
    return () => {
      live = false;
      window.removeEventListener(AI_CREDITS_EVENT, read);
    };
  }, [orgId, open]);
  return credits;
}

function creditsText(c: AiCredits | null): string | null {
  if (!c) return null;
  if (c.admin) return t.credits.admin(c.used);
  if (c.allowance == null || c.allowance === 0) return null;
  if (c.allowance === -1) return t.credits.unlimited;
  return `${t.credits.left(Math.max(0, c.allowance - c.used), c.allowance, resetsOn(c.resets))} ${t.credits.costs}`;
}

export default function Assistant({ team, canPlan = true }: { team: Team; canPlan?: boolean }) {
  const chat = useChat();
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const credits = creditsText(useAiCredits(team.orgId, chat.open));
  useEffect(() => chatTeam(team.id), [team.id]);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [chat.messages, chat.open]);
  if (chat.teamId !== team.id) return null;

  const send = () => {
    const el = input.current;
    if (!el || !el.value.trim() || chat.busy) return;
    const text = el.value;
    el.value = "";
    void sendChat(team, text);
  };

  // Closed, nothing on the page: it opens from the suite's rail (SuiteNav), never from a floating button.
  if (!chat.open) return null;
  return (
    <aside className="assistant panel stack" aria-label={t.assistant}>
      <div className="row between">
        <h2>{t.assistant}</h2>
        <div className="row tight">
          <button className="ghost" onClick={() => void showHistory(!chat.showHistory)}>
            {chat.showHistory ? t.backToChat : t.history}
          </button>
          {chat.messages.length > 0 && !chat.showHistory && (
            <button className="ghost" disabled={chat.busy} onClick={newChat}>
              {t.newChat}
            </button>
          )}
          <IconButton icon={X} variant="secondary" label={it.modules.train.close} onClick={() => openChat(false)} />
        </div>
      </div>
      {chat.showHistory ? (
        <div className="assistant-log stack tight" aria-label={t.savedChats}>
          <h3>{t.savedChats}</h3>
          {!chat.history.length && <p className="muted">{t.noChats}</p>}
          {chat.history.map((c) => (
            <div key={c.id} className={`row between chat-thread${c.id === chat.threadId ? " on" : ""}`}>
              <button className="ghost grow chat-thread-open" onClick={() => void loadChat(c.id)}>
                <span>{c.title || t.untitled}</span>
                <small className="muted">{when(c.updatedAt)}</small>
              </button>
              <button className="ghost" aria-label={t.deleteChat} onClick={() => void deleteChat(c.id)}>
                ✕
              </button>
            </div>
          ))}
        </div>
      ) : (
        <>
          <p className="muted small">{t.assistantNote}</p>
          {credits && <p className="muted small assistant-credits">{credits}</p>}
          <div className="assistant-log stack tight">
            {!chat.messages.length && (
              <div className="stack tight">
                {t.suggestions.map((s) => (
                  <button key={s} className="ghost suggestion" onClick={() => void sendChat(team, s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
            {chat.messages.map((m, k) => {
              const streaming = chat.busy && k === chat.messages.length - 1;
              return (
                <div key={k} className={`bubble from-${m.role}`}>
                  {(m.role === "assistant" ? staffText(m.content) : m.content) || (streaming ? t.thinking : "")}
                  {m.role === "assistant" &&
                    !streaming &&
                    (() => {
                      const actions = readStaffActions(m.content);
                      return actions.length ? (
                        <StaffCard
                          team={team}
                          monday={m.week ?? chat.monday}
                          actions={actions}
                          applied={m.applied}
                          canApply={canPlan}
                          onApplied={(n) => void markApplied(team, k, n)}
                        />
                      ) : null;
                    })()}
                  {m.role === "assistant" &&
                    m.content &&
                    !streaming &&
                    canPlan &&
                    !readStaffActions(m.content).length && (
                      <div className="row end">
                        <button
                          className="ghost small"
                          onClick={async () => {
                            // What was agreed goes to the week's proposal, without the squad's names. The proposal
                            // runs as a job of the app (weekJob) and waits in Train › Settimana.
                            const players = await core.listPlayers(team.id).catch(() => []);
                            const request = scrubNames(m.content, players);
                            const monday = chat.monday;
                            startWeekJob(team.id, monday, async () =>
                              proposeWeek(team.id, await aiContext(team, monday, { next: true }), staffText(request)),
                            );
                            dispatchEvent(new CustomEvent(WEEK_DRAFT_EVENT));
                            location.hash = "#/settimana";
                            openChat(false);
                          }}
                        >
                          {t.toWeek}
                        </button>
                      </div>
                    )}
                </div>
              );
            })}
            <div ref={end} />
          </div>
          {chat.error && (
            <p className="error" role="alert">
              {chat.error}
            </p>
          )}
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <textarea
              ref={input}
              className="grow"
              rows={2}
              aria-label={t.ask}
              placeholder={t.askPlaceholder}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <button type="submit" className="primary" disabled={chat.busy}>
              {t.send}
            </button>
          </form>
        </>
      )}
    </aside>
  );
}
