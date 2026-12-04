/**
 * The bar on top of a full-screen tool (the board's editor): back, the title written in place, the state of
 * saving and the actions; menus that open under their summary (Esporta, Condividi, Pubblica: only one open at
 * a time when they share a `name`); the progress of a long job with its «Annulla». And the calendar's list of
 * events: day, time, title and place open the event, the actions stay on the right.
 */
import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cx } from "./base";

export function ToolBar({ children }: { children: ReactNode }) {
  return <header className="tu-toolbar">{children}</header>;
}

/** The title of what is open, written in place in the bar. */
export const ToolBarTitle = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function ToolBarTitle(
  { className, ...rest },
  ref,
) {
  return <input ref={ref} {...rest} className={cx("tu-toolbar-title", className)} />;
});

/** A menu under its summary, as a `<details>`: no script, Esc and a click outside are the browser's. */
export function DropMenu({
  label,
  name,
  className,
  children,
}: {
  label: ReactNode;
  /** Menus with the same name close each other. */
  name?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <details className={cx("tu-dropmenu", className)} name={name}>
      <summary>{label}</summary>
      <div className="tu-dropmenu-panel">{children}</div>
    </details>
  );
}

/** A long job in progress: what it is, how far, and the action to stop it. */
export function ProgressRow({
  label,
  value,
  max = 1,
  action,
}: {
  label: ReactNode;
  value: number;
  max?: number;
  action?: ReactNode;
}) {
  return (
    <div className="tu-progress" role="status">
      <span>{label}</span>
      <progress value={value} max={max} />
      {action}
    </div>
  );
}

export function EventList({ children }: { children: ReactNode }) {
  return <ul className="tu-events">{children}</ul>;
}

/** One event of the calendar, with the colour of its kind on the left (match amber, training green). */
export function EventRow({
  kind,
  current,
  day,
  time,
  title,
  place,
  onOpen,
  actions,
}: {
  kind: string;
  current?: boolean;
  day: ReactNode;
  time: ReactNode;
  title: ReactNode;
  place?: ReactNode;
  onOpen: () => void;
  actions?: ReactNode;
}) {
  return (
    <li className={cx("tu-event", `is-${kind}`, current && "is-current")}>
      <button type="button" className="tu-event-main" onClick={onOpen}>
        <span className="tu-event-day">{day}</span>
        <span className="tu-event-time">{time}</span>
        <span className="tu-event-title">{title}</span>
        {place && <span className="tu-event-place">{place}</span>}
      </button>
      {actions}
    </li>
  );
}
