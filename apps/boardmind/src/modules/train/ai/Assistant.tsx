/**
 * The assistant of Trama Train: a chat about the team's week, loads, principles and exercises, with the
 * anonymous picture of the week (never names). Answers are streamed. The conversation is kept per user and
 * team (TrainMind's `chat`); an answer can become the next week's proposal («Trasforma in settimana»).
 */
import type { Team } from "@trama/core-data";
import { useEffect, useRef, useState } from "react";
import type { AiContext } from "../../../../api/_ai/contract";
import { it } from "../../../it";
import { core } from "../../../store";
import { askAssistant } from "./aiClient";
import { aiContext, scrubNames } from "./context";
import { WEEK_DRAFT_EVENT } from "./WeekDraftPanel";

const t = it.modules.train.ai;
type Msg = { role: "user" | "assistant"; content: string };

export function Assistant({ team, monday, canPlan = true }: { team: Team; monday: string; canPlan?: boolean }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ctx = useRef<{ monday: string; context: AiContext } | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [messages]);
  // The conversation kept in the account, read when the assistant opens.
  useEffect(() => {
    if (!open) return;
    let live = true;
    core.getChat(team.id).then(
      (m) => live && setMessages((now) => (now.length ? now : m)),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [open, team.id]);
  const keep = (list: Msg[]) => void core.saveChat(team.id, list).catch(() => undefined);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    setError("");
    setInput("");
    const history: Msg[] = [...messages, { role: "user", content: q }];
    setMessages([...history, { role: "assistant", content: "" }]);
    setBusy(true);
    try {
      if (ctx.current?.monday !== monday) ctx.current = { monday, context: await aiContext(team, monday) };
      let last = "";
      await askAssistant(team.id, ctx.current.context, history.slice(-30), (answer) => {
        last = answer;
        setMessages([...history, { role: "assistant", content: answer }]);
      });
      keep([...history, { role: "assistant", content: last }]);
    } catch (e) {
      setError((e as Error).message);
      setMessages(history);
    } finally {
      setBusy(false);
    }
  };

  if (!open)
    return (
      <button className="assistant-open ai-button" onClick={() => setOpen(true)}>
        {t.assistant}
      </button>
    );
  return (
    <aside className="assistant panel stack" aria-label={t.assistant}>
      <div className="row between">
        <h2>{t.assistant}</h2>
        <div className="row tight">
          {messages.length > 0 && (
            <button
              className="ghost"
              disabled={busy}
              onClick={() => {
                setMessages([]);
                keep([]);
              }}
            >
              {t.newChat}
            </button>
          )}
          <button className="ghost" onClick={() => setOpen(false)}>
            {it.modules.train.close}
          </button>
        </div>
      </div>
      <p className="muted small">{t.assistantNote}</p>
      <div className="assistant-log stack tight">
        {!messages.length && (
          <div className="stack tight">
            {t.suggestions.map((s) => (
              <button key={s} className="ghost suggestion" onClick={() => void send(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {messages.map((m, k) => (
          <div key={k} className={`bubble from-${m.role}`}>
            {m.content || (busy && k === messages.length - 1 ? t.thinking : "")}
            {m.role === "assistant" && m.content && !(busy && k === messages.length - 1) && canPlan && (
              <div className="row end">
                <button
                  className="ghost small"
                  onClick={async () => {
                    // What was agreed goes to the week's proposal, without the squad's names.
                    const players = await core.listPlayers(team.id).catch(() => []);
                    dispatchEvent(new CustomEvent(WEEK_DRAFT_EVENT, { detail: scrubNames(m.content, players) }));
                    setOpen(false);
                  }}
                >
                  {t.toWeek}
                </button>
              </div>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <textarea
          className="grow"
          rows={2}
          aria-label={t.ask}
          placeholder={t.askPlaceholder}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
        />
        <button type="submit" className="primary" disabled={busy || !input.trim()}>
          {t.send}
        </button>
      </form>
    </aside>
  );
}
