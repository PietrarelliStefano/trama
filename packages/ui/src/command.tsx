/**
 * ⌘K (Ctrl+K on Windows and Linux): one field that reaches every page and the frequent actions, grouped,
 * filtered while typing (accents and case ignored), arrows to move, Enter to open, Esc to close.
 * Same idea as Trama Match's CommandPalette (decision of 23/11: separate components, one specification).
 * Also the save indicator, the same everywhere a page saves by itself.
 */
import { Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { cx } from "./base";
import { it } from "./it";

export interface Command {
  id: string;
  label: string;
  /** Heading the command is listed under («Pagine», «Squadra»…). */
  group: string;
  /** Other words that find it (e.g. «convocazione» for «Partite»). */
  keywords?: string;
  /** Short text on the right (the product, a shortcut). */
  hint?: string;
  onSelect: () => void;
}

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Commands whose label or keywords contain every typed word, labels starting with the text first. */
export function filterCommands(commands: readonly Command[], query: string): Command[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [...commands];
  const found = commands.filter((c) => {
    const text = fold(`${c.label} ${c.keywords ?? ""} ${c.group}`);
    return words.every((w) => text.includes(w));
  });
  const first = words[0]!;
  return [...found].sort((a, b) => Number(!fold(a.label).startsWith(first)) - Number(!fold(b.label).startsWith(first)));
}

export function CommandPalette({
  open,
  onClose,
  commands,
  placeholder = it.commandPlaceholder,
}: {
  open: boolean;
  onClose: () => void;
  commands: readonly Command[];
  placeholder?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const listId = useId();
  const shown = useMemo(() => filterCommands(commands, query), [commands, query]);

  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) {
      setQuery("");
      setAt(0);
      d.showModal();
      input.current?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => setAt(0), [query]);

  const run = (c: Command | undefined) => {
    if (!c) return;
    onClose();
    c.onSelect();
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setAt((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % Math.max(1, shown.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(shown[at]);
    }
  };
  useEffect(() => {
    ref.current?.querySelector(`[data-index="${at}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [at]);

  let group = "";
  return (
    <dialog
      ref={ref}
      className="tu-dialog tu-command"
      aria-label={it.commandTitle}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="tu-command-field">
        <Search className="tu-icon" aria-hidden="true" />
        <input
          ref={input}
          className="tu-command-input"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={shown[at] ? `${listId}-${at}` : undefined}
          aria-label={it.commandTitle}
          placeholder={placeholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={keys}
        />
        <kbd className="tu-kbd">Esc</kbd>
      </div>
      <ul id={listId} className="tu-command-list" role="listbox" aria-label={it.commandTitle}>
        {shown.map((c, i) => {
          const head = c.group !== group ? c.group : null;
          group = c.group;
          return (
            <li key={c.id} role="none">
              {head && (
                <div className="tu-command-group" role="presentation">
                  {head}
                </div>
              )}
              <div
                id={`${listId}-${i}`}
                data-index={i}
                role="option"
                aria-selected={i === at}
                className={cx("tu-command-item", i === at && "is-on")}
                onMouseMove={() => setAt(i)}
                onClick={() => run(c)}
              >
                <span>{c.label}</span>
                {c.hint && <span className="tu-command-hint">{c.hint}</span>}
              </div>
            </li>
          );
        })}
        {!shown.length && <li className="tu-command-empty">{it.commandEmpty(query)}</li>}
      </ul>
    </dialog>
  );
}

export type SaveState =
  | { kind: "idle" }
  | { kind: "pending" }
  | { kind: "saving" }
  | { kind: "saved"; at?: Date }
  | { kind: "error"; message?: string }
  /** No network: changes waiting to be sent. */
  | { kind: "offline"; waiting: number }
  /** Another device saved in between: the «Ricarica / Tieni la mia» dialog is open. */
  | { kind: "conflict" };

/** The one way a page tells that it saves by itself: a dot and a few words, read aloud when it changes. */
export function SaveIndicator({ state, readOnly }: { state: SaveState; readOnly?: boolean }) {
  const text = readOnly
    ? it.saveState.readOnly
    : state.kind === "saved"
      ? state.at
        ? it.saveState.savedAt(state.at.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }))
        : it.saveState.saved
      : state.kind === "saving"
        ? it.saveState.saving
        : state.kind === "pending"
          ? it.saveState.pending
          : state.kind === "error"
            ? it.saveState.error(state.message)
            : state.kind === "offline"
              ? it.saveState.offline(state.waiting)
              : state.kind === "conflict"
                ? it.saveState.conflict
                : "";
  if (!text) return null;
  return (
    <span className={cx("tu-save", `is-${readOnly ? "readonly" : state.kind}`)} role="status">
      <span className="tu-dot" aria-hidden="true" />
      {text}
    </span>
  );
}
