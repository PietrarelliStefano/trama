/**
 * The assistant: a column docked on the right (a sheet over the page on a phone and a narrow tablet), with the
 * saved conversations, the messages and the questions to start from. The page makes room for the column;
 * the drawers and the session sheet open on its left.
 */
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { cx } from "./base";

export function AssistantDock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <aside className="tu-assistant" aria-label={label}>
      {children}
    </aside>
  );
}

/** The scrolling part: messages or saved conversations. */
export const ChatLog = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function ChatLog(
  { className, ...rest },
  ref,
) {
  return <div ref={ref} {...rest} className={cx("tu-chat-log", className)} />;
});

/** One message: the coach's on the right on a raised ground, the assistant's framed. */
export function ChatBubble({ from, children }: { from: "user" | "assistant"; children: ReactNode }) {
  return <div className={cx("tu-bubble", from === "user" ? "is-user" : "is-assistant")}>{children}</div>;
}

/** A question to start from, as a quiet button with the text aligned left. */
export function ChatSuggestion({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className="tu-chat-suggestion" onClick={onClick}>
      {children}
    </button>
  );
}

/** A saved conversation: title and date open it; the actions (delete) on the right. */
export function ChatThread({
  title,
  meta,
  current,
  onOpen,
  actions,
}: {
  title: ReactNode;
  meta: ReactNode;
  current?: boolean;
  onOpen: () => void;
  actions?: ReactNode;
}) {
  return (
    <div className={cx("tu-chat-thread", current && "is-current")}>
      <button type="button" className="tu-chat-thread-open" onClick={onOpen}>
        <span className="tu-chat-thread-title">{title}</span>
        <small className="tu-chat-thread-meta">{meta}</small>
      </button>
      {actions}
    </div>
  );
}
