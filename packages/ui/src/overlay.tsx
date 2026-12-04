/**
 * Navigation and layers: tabs, the actions menu, modal dialog, side drawer and toasts. Esc closes every
 * layer and the focus goes back where it was (BRAND §11, plan 2.0 checklist).
 */
import { MoreHorizontal, X } from "lucide-react";
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cx } from "./base";
import { it } from "./it";

export interface TabItem<V extends string = string> {
  value: V;
  label: string;
  /** With a link the tab is an anchor (routes stay in the address). */
  href?: string;
}

/** Sections of one page. Arrows move between tabs, as in the WAI pattern. */
export function Tabs<V extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: readonly TabItem<V>[];
  value: V;
  onChange?: (value: V) => void;
  label: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  const move = (e: KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const items = [...(list.current?.querySelectorAll<HTMLElement>("[role=tab]") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = items[(at + (e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length];
    next?.focus();
    e.preventDefault();
  };
  return (
    <div ref={list} className="tu-tabs" role="tablist" aria-label={label} onKeyDown={move}>
      {tabs.map((t) =>
        t.href ? (
          <a
            key={t.value}
            role="tab"
            href={t.href}
            aria-selected={t.value === value}
            className={cx("tu-tab", t.value === value && "is-on")}
          >
            {t.label}
          </a>
        ) : (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={t.value === value}
            tabIndex={t.value === value ? 0 : -1}
            className={cx("tu-tab", t.value === value && "is-on")}
            onClick={() => onChange?.(t.value)}
          >
            {t.label}
          </button>
        ),
      )}
    </div>
  );
}

export interface MenuItem {
  label: string;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
}

/** «…» with the less frequent actions of a row or a page («si sposta, non si toglie»). */
export function Menu({
  items,
  label = it.more,
  size = "md",
}: {
  items: readonly MenuItem[];
  label?: string;
  /** «sm» beside small buttons (the actions of a card). */
  size?: "sm" | "md";
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
    const away = (e: PointerEvent) => {
      if (!list.current?.contains(e.target as Node) && e.target !== button.current) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape") return close();
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = [...(list.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
    e.preventDefault();
  };
  return (
    <span className="tu-menu">
      <button
        ref={button}
        type="button"
        className={cx("tu-btn tu-btn--quiet tu-icon-btn", size === "sm" && "tu-btn--sm")}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <MoreHorizontal className="tu-icon" aria-hidden="true" />
      </button>
      {open && (
        <ul ref={list} id={id} className="tu-menu-list" role="menu" onKeyDown={keys}>
          {items.map((item) => (
            <li key={item.label} role="none">
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                className={cx("tu-menu-item", item.danger && "is-danger")}
                onClick={() => {
                  close();
                  item.onSelect();
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}

/** Modal dialog on the native `<dialog>`: Esc and «Chiudi» close it, the page under it waits. */
export function Dialog({
  open,
  title,
  onClose,
  children,
  actions,
  size = "md",
}: {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Buttons at the bottom right (the main one last). */
  actions?: ReactNode;
  size?: "narrow" | "md" | "wide";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={cx("tu-dialog", size !== "md" && `tu-dialog--${size}`)}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="tu-dialog-head">
        <h2 id={titleId} className="tu-dialog-title">
          {title}
        </h2>
        <button type="button" className="tu-btn tu-btn--quiet tu-icon-btn" aria-label={it.close} onClick={onClose}>
          <X className="tu-icon" aria-hidden="true" />
        </button>
      </div>
      <div className="tu-stack">{children}</div>
      {actions && <div className="tu-actions">{actions}</div>}
    </dialog>
  );
}

/**
 * Side panel on the right, not modal (BRAND §11 «Pannello laterale»): what is beside it stays usable, Esc
 * closes it and the focus goes back to what opened it. Full screen under 900 px.
 */
export function Drawer({
  open,
  title,
  onClose,
  children,
  actions,
}: {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  actions?: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<Element | null>(null);
  const titleId = useId();
  // The latest onClose without restarting the effect (an inline function would move the focus at every render).
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    panel.current?.focus();
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) close.current();
    };
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("keydown", esc);
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [open]);
  if (!open) return null;
  return (
    <aside ref={panel} className="tu-drawer" aria-labelledby={titleId} tabIndex={-1}>
      <div className="tu-drawer-head">
        <h2 id={titleId} className="tu-dialog-title">
          {title}
        </h2>
        <button type="button" className="tu-btn tu-btn--quiet tu-icon-btn" aria-label={it.close} onClick={onClose}>
          <X className="tu-icon" aria-hidden="true" />
        </button>
      </div>
      <div className="tu-drawer-body tu-stack">{children}</div>
      {actions && <div className="tu-actions tu-drawer-foot">{actions}</div>}
    </aside>
  );
}

/**
 * A wide panel on the right for a whole piece of work (the session opened from the week), not modal: the page
 * beside it stays usable. The content brings its own header (`SheetHead`), which stays on top while it scrolls.
 * A ref and extra attributes go to the panel, so the app can animate it. Full screen under 900 px.
 */
export const Sheet = forwardRef<HTMLElement, HTMLAttributes<HTMLElement>>(function Sheet({ className, ...rest }, ref) {
  return <aside ref={ref} {...rest} className={cx("tu-sheet", className)} />;
});

/** The header of a `Sheet`: the title, the ✕ always in its corner (on a phone too), what follows under them. */
export function SheetHead({
  title,
  onClose,
  closeLabel = it.close,
  children,
}: {
  title: ReactNode;
  onClose: () => void;
  /** Tooltip and accessible name of the ✕ (with its shortcut). */
  closeLabel?: string;
  children?: ReactNode;
}) {
  return (
    <div className="tu-sheet-head">
      <div className="tu-sheet-title-row">
        <h2 className="tu-sheet-title">{title}</h2>
        <button
          type="button"
          className="tu-btn tu-btn--secondary tu-icon-btn"
          aria-label={it.close}
          title={closeLabel}
          onClick={onClose}
        >
          <X className="tu-icon" aria-hidden="true" />
        </button>
      </div>
      {children}
    </div>
  );
}

type Tone = "info" | "ok" | "error";
interface ToastItem {
  id: number;
  text: string;
  tone: Tone;
}
const ToastContext = createContext<(text: string, tone?: Tone) => void>(() => undefined);

/** Whether the field being typed in sits in the lower half of the screen, where the toasts normally go. */
function typingLow(): boolean {
  const el = document.activeElement;
  if (
    !(el instanceof HTMLElement) ||
    !el.matches("input:not([type=checkbox], [type=radio], [type=range]), textarea, [contenteditable]")
  )
    return false;
  const r = el.getBoundingClientRect();
  return r.top + r.height / 2 > window.innerHeight / 2;
}

/**
 * One place for «Salvato», «Copiato» and errors that are not tied to a field: read aloud, gone after 4 s. One at
 * a time (a new one takes the place of the one on screen), above the bottom bar, and never over the field being
 * typed in: with a field low on the screen it moves to the top.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [item, setItem] = useState<ToastItem | null>(null);
  const [top, setTop] = useState(false);
  const next = useRef(0);
  const show = useCallback((text: string, tone: Tone = "info") => {
    const id = next.current++;
    setTop(typingLow());
    setItem({ id, text, tone });
    setTimeout(() => setItem((now) => (now?.id === id ? null : now)), 4000);
  }, []);
  useEffect(() => {
    if (!item) return;
    const place = () => setTop(typingLow());
    document.addEventListener("focusin", place);
    document.addEventListener("focusout", place);
    return () => {
      document.removeEventListener("focusin", place);
      document.removeEventListener("focusout", place);
    };
  }, [item]);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        className={cx("tu-toasts", top && "tu-toasts--top")}
        role="status"
        aria-live="polite"
        aria-label={it.notifications}
      >
        {item && (
          <p key={item.id} className={cx("tu-toast", `tu-toast--${item.tone}`)}>
            {item.text}
          </p>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
