import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { it } from "./it";

export type ConfirmOptions = {
  /** Label of the confirming button: say what happens («Elimina», «Togli»), not «OK». */
  action?: string;
  /** Deletions and other losses: the confirming button in the danger colour. */
  danger?: boolean;
};

/**
 * A question with two answers, in place of `window.confirm` (unstyled, blocks the page, and inside
 * the iOS app it can be switched off). Esc and «Annulla» answer no; the focus starts on «Annulla»
 * so Enter never deletes by mistake, and goes back where it was on closing.
 */
export function ConfirmDialog({
  open,
  message,
  action = it.confirm,
  danger = false,
  onAnswer,
}: {
  open: boolean;
  message: ReactNode;
  onAnswer: (yes: boolean) => void;
} & ConfirmOptions) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const messageId = useId();
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) {
      d.showModal();
      cancel.current?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="tu-dialog tu-dialog--narrow"
      role="alertdialog"
      aria-labelledby={messageId}
      onCancel={(e) => {
        e.preventDefault();
        onAnswer(false);
      }}
    >
      <div className="tu-stack">
        <p id={messageId} className="tu-confirm-text">
          {message}
        </p>
        <div className="tu-actions">
          <button ref={cancel} type="button" className="tu-btn tu-btn--secondary" onClick={() => onAnswer(false)}>
            {it.cancel}
          </button>
          <button
            type="button"
            className={`tu-btn ${danger ? "tu-btn--danger" : "tu-btn--primary"}`}
            onClick={() => onAnswer(true)}
          >
            {action}
          </button>
        </div>
      </div>
    </dialog>
  );
}

type Pending = { message: ReactNode; options: ConfirmOptions; resolve: (yes: boolean) => void };

/**
 * `const [ask, confirmDialog] = useConfirm();` then `if (!(await ask(t.confirmDelete, { danger: true }))) return;`
 * and `{confirmDialog}` anywhere in the component's output.
 */
export function useConfirm(): [(message: ReactNode, options?: ConfirmOptions) => Promise<boolean>, ReactNode] {
  const [pending, setPending] = useState<Pending | null>(null);
  const ask = useCallback(
    (message: ReactNode, options: ConfirmOptions = {}) =>
      new Promise<boolean>((resolve) => setPending({ message, options, resolve })),
    [],
  );
  const element = (
    <ConfirmDialog
      open={!!pending}
      message={pending?.message ?? ""}
      {...(pending?.options ?? {})}
      onAnswer={(yes) => {
        pending?.resolve(yes);
        setPending(null);
      }}
    />
  );
  return [ask, element];
}
