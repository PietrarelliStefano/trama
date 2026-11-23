import { useEffect, useId, useRef, useState } from "react";
import { it } from "../it";

/**
 * Asks for one line of text (a folder's name), in place of `window.prompt`. The text starts from
 * `initial`, selected, so typing replaces it; an empty text cannot be saved.
 */
export function TextDialog({
  open,
  title,
  label,
  initial,
  action = it.ui.save,
  maxLength = 80,
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  label: string;
  initial: string;
  action?: string;
  maxLength?: number;
  onClose: () => void;
  onSubmit: (text: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(initial);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) {
      setText(initial);
      d.showModal();
      // After React has written the initial text into the field.
      requestAnimationFrame(() => input.current?.select());
    }
    if (!open && d.open) d.close();
  }, [open, initial]);

  return (
    <dialog ref={ref} className="confirm" aria-labelledby={titleId} onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) onSubmit(text.trim());
        }}
      >
        <h2 id={titleId}>{title}</h2>
        <label className="field">
          <span>{label}</span>
          <input ref={input} value={text} maxLength={maxLength} required onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="row end">
          <button type="button" onClick={onClose}>
            {it.ui.cancel}
          </button>
          <button type="submit" className="primary" disabled={!text.trim()}>
            {action}
          </button>
        </div>
      </form>
    </dialog>
  );
}
