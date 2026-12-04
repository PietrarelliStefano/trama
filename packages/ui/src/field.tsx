/**
 * Field mode: the session on a phone or an iPad on the pitch. Targets of 56 px at least, a sticky head with
 * the state of the queue, attendance as tiles (one tap moves present → late → absent), the clock of the
 * exercise and the RPE as a row of ten buttons.
 */
import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./base";

export function FieldLayout({ children }: { children: ReactNode }) {
  return <div className="tu-onfield">{children}</div>;
}

/** Back, title and the queue's state; stays at the top while the page scrolls. */
export function FieldHead({ children }: { children: ReactNode }) {
  return <header className="tu-onfield-head">{children}</header>;
}

/** Everything sent (selection green) or actions still waiting on the device (warning). */
export function SyncState({ waiting, children }: { waiting: boolean; children: ReactNode }) {
  return (
    <span className={cx("tu-sync", waiting ? "is-waiting" : "is-ok")} role="status">
      {children}
    </span>
  );
}

export function PresenceGrid({ children }: { children: ReactNode }) {
  return <div className="tu-presence-grid">{children}</div>;
}

export type PresenceStatus = "present" | "late" | "absent" | "none";

/** One player: shirt number, name and attendance; under the tile what depends on it (the group). */
export function PresenceTile({
  number,
  name,
  status,
  statusLabel,
  label,
  onClick,
  children,
}: {
  number: ReactNode;
  name: ReactNode;
  status: PresenceStatus;
  statusLabel: ReactNode;
  /** The whole tile read aloud («Giocatore Tre: presente»). */
  label: string;
  onClick: () => void;
  children?: ReactNode;
}) {
  return (
    <div className={cx("tu-presence", `is-${status}`)}>
      <button type="button" className="tu-presence-main" aria-label={label} onClick={onClick}>
        <span className="tu-presence-num">{number}</span>
        <span className="tu-presence-name">{name}</span>
        <span className="tu-presence-status">{statusLabel}</span>
      </button>
      {children}
    </div>
  );
}

/** An exercise on the pitch: framed, with larger text. */
export function FieldCard({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <article {...rest} className={cx("tu-onfield-card", className)} />;
}

/** The exercise's clock in big figures. */
export function FieldClock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="tu-onfield-clock" aria-label={label}>
      {children}
    </span>
  );
}

/** RPE from 1 to 10: ten buttons in a row (two rows of five on the phone), the chosen one in amber. */
export function RpeScale({
  value,
  label,
  onChange,
}: {
  value: number | null | undefined;
  label: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="tu-rpe-scale" role="group" aria-label={label}>
      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
          {v}
        </button>
      ))}
    </div>
  );
}
