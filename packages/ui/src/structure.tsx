/** Page structure: header, sections, rows, tables that become lists on a phone, stats and empty states. */
import type { FormHTMLAttributes, ReactNode } from "react";
import { cx } from "./base";

/** Line above (product · context), title, facts under it and the actions of the page on the right. */
export function PageHeader({
  eyebrow,
  title,
  meta,
  actions,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="tu-page-head">
      <div className="tu-page-titles">
        {eyebrow && <div className="tu-eyebrow">{eyebrow}</div>}
        <h1 className="tu-page-title">{title}</h1>
        {meta && <div className="tu-meta">{meta}</div>}
      </div>
      {actions && <div className="tu-page-actions">{actions}</div>}
    </header>
  );
}

/** A block of the page: a rule on top, the title with the product's slanted mark, actions on the right. */
export function Section({
  title,
  intro,
  actions,
  children,
  label,
  className,
}: {
  title?: ReactNode;
  /** One sentence under the title: what the block is for. */
  intro?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  /** Accessible name when there is no visible title. */
  label?: string;
  className?: string;
}) {
  return (
    <section className={cx("tu-section", className)} aria-label={label}>
      {(title || actions) && (
        <div className="tu-section-head">
          {title && <h2 className="tu-section-title">{title}</h2>}
          {actions && <div className="tu-section-actions">{actions}</div>}
        </div>
      )}
      <div className="tu-stack">
        {intro && <p className="tu-section-intro">{intro}</p>}
        {children}
      </div>
    </section>
  );
}

/** The list that holds ListRow: no bullets, no indent. */
export function RowList({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <ul className="tu-rows" aria-label={label}>
      {children}
    </ul>
  );
}

/** One row of a list: something in front (number, dot), title and facts, and what is at the end. */
export function ListRow({
  leading,
  title,
  meta,
  trailing,
  href,
}: {
  leading?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  trailing?: ReactNode;
  href?: string;
}) {
  const body = (
    <>
      {leading && <span className="tu-row-lead">{leading}</span>}
      <span className="tu-row-text">
        <span className="tu-row-title">{title}</span>
        {meta && <span className="tu-row-meta">{meta}</span>}
      </span>
    </>
  );
  return (
    <li className="tu-row">
      {href ? (
        <a className="tu-row-main" href={href}>
          {body}
        </a>
      ) : (
        <span className="tu-row-main">{body}</span>
      )}
      {trailing && <span className="tu-row-trail">{trailing}</span>}
    </li>
  );
}

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  align?: "start" | "end";
  /**
   * The cell that names the row: on a phone it is the title of the block, the others go under it with
   * their header as label.
   */
  primary?: boolean;
  /** Narrow column of numbers or short codes. */
  numeric?: boolean;
  /** Actions: on a phone at the bottom of the block, without label. */
  actions?: boolean;
}

/**
 * A table on wide screens; under 640 px every row becomes a block (title, facts with their label,
 * actions), so no page scrolls sideways (plan 2.0, T1 check).
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  label,
  empty,
  rowTone,
}: {
  columns: readonly Column<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  label: string;
  empty?: ReactNode;
  /**
   * A row that stands out (our team in the table), steps back (a player who is out) or needs attention (a
   * principle to train, a number that does not match).
   */
  rowTone?: (row: T) => "highlight" | "muted" | "warn" | undefined;
}) {
  if (!rows.length && empty) return <>{empty}</>;
  return (
    <table className="tu-table" aria-label={label}>
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c.key} scope="col" className={cx(c.numeric && "is-num", c.align === "end" && "is-end")}>
              {c.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={rowKey(row)} className={rowTone?.(row) ? `is-${rowTone(row)}` : undefined}>
            {columns.map((c) => (
              <td
                key={c.key}
                data-label={c.primary || c.actions ? undefined : c.header}
                className={cx(
                  c.numeric && "is-num",
                  c.align === "end" && "is-end",
                  c.primary && "is-primary",
                  c.actions && "is-actions",
                )}
              >
                {c.cell(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A figure with its label: drawn big, the label in small text under it. */
export function Stat({
  value,
  label,
  unit,
  tone = "neutral",
}: {
  value: ReactNode;
  label: ReactNode;
  unit?: ReactNode;
  tone?: "neutral" | "ok" | "warn" | "out";
}) {
  return (
    <div className={cx("tu-stat", `tu-stat--${tone}`)}>
      <span className="tu-stat-value">
        {value}
        {unit && <small className="tu-stat-unit">{unit}</small>}
      </span>
      <span className="tu-stat-label">{label}</span>
    </div>
  );
}

/** What is missing and the one action that fills it. */
export function EmptyState({ title, text, action }: { title: ReactNode; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="tu-empty">
      <p className="tu-empty-title">{title}</p>
      {text && <p className="tu-empty-text">{text}</p>}
      {action}
    </div>
  );
}

/** Fields of a form side by side, wrapping onto new lines as the width shrinks. */
export function FormGrid({ children, ...rest }: FormHTMLAttributes<HTMLFormElement> & { children: ReactNode }) {
  return (
    <form {...rest} className="tu-form-grid">
      {children}
    </form>
  );
}

/** Fields side by side outside a form (filters, a row of settings). */
export function FieldRow({ children }: { children: ReactNode }) {
  return <div className="tu-field-row">{children}</div>;
}

/** A line of news for the whole block: an error (read aloud at once), a warning or plain information. */
export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "error"; children: ReactNode }) {
  return (
    <p className={cx("tu-notice", `tu-notice--${tone}`)} role={tone === "error" ? "alert" : undefined}>
      {children}
    </p>
  );
}
