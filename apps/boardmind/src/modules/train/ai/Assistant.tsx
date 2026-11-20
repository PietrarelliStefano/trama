/**
 * The assistant of Trama Train: a chat about the team's week, loads, principles and exercises, with the
 * anonymous picture of the week (never names). Answers are streamed. The conversation lives in the page.
 */
import type { Team } from "@mind/core-data";
import { useEffect, useRef, useState } from "react";
import type { AiContext } from "../../../../api/_ai/contract";
import { it } from "../../../it";
import { askAssistant } from "./aiClient";
import { aiContext } from "./context";

const t = it.modules.train.ai;
type Msg = { role: "user" | "assistant"; content: string };

export function Assistant({ team, monday }: { team: Team; monday: string }) {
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
      await askAssistant(team.id, ctx.current.context, history, (answer) =>
        setMessages([...history, { role: "assistant", content: answer }]),
      );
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
        <button className="ghost" onClick={() => setOpen(false)}>
          {it.modules.train.close}
        </button>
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
