/** Page structure: header, sections, rows, tables that become lists on a phone, stats and empty states. */
import { ChevronDown } from "lucide-react";
import type {
  ButtonHTMLAttributes,
  FormHTMLAttributes,
  InputHTMLAttributes,
  LiHTMLAttributes,
  MouseEvent,
  ReactNode,
} from "react";
import { useState } from "react";
import { cx } from "./base";
import { it } from "./it";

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
  /**
   * In a table with `details`, stays on the closed row of a phone (beside the name), without label: the state or
   * the one control the coach touches every day.
   */
  summary?: boolean;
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
  details,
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
  /**
   * On a phone each row is one compact line (number, name, the `summary` columns) that opens on a tap for the
   * rest; the name of the row for the button that opens it («Dettagli: …»). Wide screens show every column.
   */
  details?: (row: T) => string;
}) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  if (!rows.length && empty) return <>{empty}</>;
  const toggle = (key: string) =>
    setOpen((now) => {
      const next = new Set(now);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  // A tap on the row itself opens it too, unless it lands on a control of its own (link, field, button).
  const onRow = (key: string) => (e: MouseEvent<HTMLTableRowElement>) => {
    if (!(e.target as Element).closest("a, button, input, select, textarea, label")) toggle(key);
  };
  return (
    <table className={cx("tu-table", details && "tu-table--details")} aria-label={label}>
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c.key} scope="col" className={cx(c.numeric && "is-num", c.align === "end" && "is-end")}>
              {c.header}
            </th>
          ))}
          {details && <td className="is-toggle" />}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const key = rowKey(row);
          const isOpen = open.has(key);
          return (
            <tr
              key={key}
              className={cx(rowTone?.(row) && `is-${rowTone(row)}`, details && isOpen && "is-open") || undefined}
              onClick={details ? onRow(key) : undefined}
            >
              {columns.map((c) => (
                <td
                  key={c.key}
                  data-label={c.primary || c.actions ? undefined : c.header}
                  className={cx(
                    c.numeric && "is-num",
                    c.align === "end" && "is-end",
                    c.primary && "is-primary",
                    c.actions && "is-actions",
                    c.summary && "is-summary",
                  )}
                >
                  {c.cell(row)}
                </td>
              ))}
              {details && (
                <td className="is-toggle">
                  <button
                    type="button"
                    className="tu-btn tu-btn--quiet tu-icon-btn"
                    aria-expanded={isOpen}
                    aria-label={it.rowDetails(details(row))}
                    onClick={() => toggle(key)}
                  >
                    <ChevronDown className="tu-icon" aria-hidden="true" />
                  </button>
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** A figure with its label beside it, in a line of figures (no tile with a big number: anti-template, I7). */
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

/**
 * A one-line form: the first control takes the room left, the others (a date, the button) keep their size; the
 * line wraps only when the first one would get narrower than 12 rem. Fields go without visible label (aria-label).
 */
export function InlineForm({ children, ...rest }: FormHTMLAttributes<HTMLFormElement> & { children: ReactNode }) {
  return (
    <form {...rest} className="tu-inline-form">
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

/** Blocks one under the other with the suite's spacing (a page without sections of its own). */
export function Stack({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("tu-stack", "tu-stack--loose", className)}>{children}</div>;
}

/**
 * Main content and a narrower column beside it; one under the other under 760 px. `wide`: the main content
 * takes about two thirds (Oggi), one under the other under 900 px.
 */
export function Split({ children, aside, wide }: { children: ReactNode; aside: ReactNode; wide?: boolean }) {
  return (
    <div className={cx("tu-split", wide && "tu-split--wide")}>
      <div className="tu-split-main">{children}</div>
      <aside className="tu-split-aside">{aside}</aside>
    </div>
  );
}

/** Cards side by side, as many as fit with at least `min` pixels each. */
export function CardGrid({ min = 260, children }: { min?: number; children: ReactNode }) {
  return (
    <div
      className="tu-card-grid"
      style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(${min}px, 100%), 1fr))` }}
    >
      {children}
    </div>
  );
}

/**
 * A framed block: the bench, a key concept, a board with its note. `accent` has the product's bar on the left,
 * `selected` the chalk border of what is being edited, `add` the dashed frame of «+ add one».
 */
export function Card({
  title,
  label,
  tone,
  corner,
  children,
  className,
}: {
  title?: ReactNode;
  /** Accessible name (the card becomes a named region). */
  label?: string;
  tone?: "accent" | "selected" | "add";
  /** A small control in the top right corner (remove). */
  corner?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cx("tu-card", tone && `tu-card--${tone}`, corner ? "is-cornered" : undefined, className)}
      aria-label={label}
    >
      {title && <h3 className="tu-card-title">{title}</h3>}
      {children}
      {corner && <span className="tu-card-corner">{corner}</span>}
    </section>
  );
}

/** The title of a card written in place: drawn as a title, a field only on hover and focus. */
export function TitleInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cx("tu-title-input", className)} />;
}

/** The dashed card at the end of a grid: a button itself, or a frame holding the ways to add one. */
export function AddCard({ onClick, children }: { onClick?: () => void; children: ReactNode }) {
  return onClick ? (
    <button type="button" className="tu-card tu-card--add" onClick={onClick}>
      {children}
    </button>
  ) : (
    <div className="tu-card tu-card--add">{children}</div>
  );
}

/** A drawing that fills the card and opens it (a board of Trama Board, given as SVG markup). */
export function CardMedia({ svg, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { svg: string }) {
  return <button type="button" {...rest} className="tu-card-media" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** A line in bold and the facts under it (today's session: title, then time · minutes · MD · RPE). */
export function Summary({ title, meta }: { title: ReactNode; meta?: ReactNode }) {
  return (
    <p className="tu-summary">
      <b className="tu-summary-title">{title}</b>
      {meta && <span>{meta}</span>}
    </p>
  );
}

/** A line of figures, wrapping as the width shrinks. */
export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="tu-stat-grid">{children}</div>;
}

export type Product = "train" | "squad" | "board";

/** The product's colour as a dot in front of a row (what is open in Oggi, and in which product). */
export function ProductDot({ product }: { product: Product }) {
  return <i className={cx("tu-product-dot", `tu-product-dot--${product}`)} aria-hidden="true" />;
}

/** A board's preview with its title under it, as a link to open it. */
export function MediaLink({ href, svg, title }: { href: string; svg: string; title: ReactNode }) {
  return (
    <a className="tu-media-link" href={href}>
      <span className="tu-media-link-art" dangerouslySetInnerHTML={{ __html: svg }} />
      <b>{title}</b>
    </a>
  );
}

/** A column of navigation beside the content (the folders of Board); above it as a scrolling row under 720 px. */
export function SideLayout({ side, children }: { side: ReactNode; children: ReactNode }) {
  return (
    <div className="tu-side-layout">
      {side}
      <div className="tu-side-layout-main">{children}</div>
    </div>
  );
}

/** The list of places in the side column: buttons one under the other, the chosen one marked. */
export function NavList({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav className="tu-nav-list" aria-label={label}>
      {children}
    </nav>
  );
}

/**
 * One place of the list. `active`: the one shown (product's bar on the left); `dropping`: something is being
 * dragged over it and would land here.
 */
export function NavItem({
  active,
  dropping,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean; dropping?: boolean }) {
  return (
    <button
      type="button"
      aria-current={active ? "true" : undefined}
      {...rest}
      className={cx("tu-nav-item", active && "is-on", dropping && "is-drop", className)}
    />
  );
}

/** Under the list: what applies to the place chosen (rename, present the collection…). */
export function NavFooter({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="tu-nav-foot" role={label ? "group" : undefined} aria-label={label}>
      {children}
    </div>
  );
}

/** Cards with a picture on top (boards), as many per row as fit. */
export function MediaGrid({ children }: { children: ReactNode }) {
  return <ul className="tu-media-grid">{children}</ul>;
}

/**
 * A board in the gallery: the picture opens it, title and facts under it, the actions at the bottom. Extra
 * attributes go to the list item (drag and drop).
 */
export function MediaCard({
  svg,
  openLabel,
  onOpen,
  title,
  meta,
  actions,
  className,
  ...rest
}: LiHTMLAttributes<HTMLLIElement> & {
  svg: string;
  openLabel: string;
  onOpen: () => void;
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <li {...rest} className={cx("tu-media-card", className)}>
      <button type="button" className="tu-media-card-art" aria-label={openLabel} onClick={onOpen}>
        <span dangerouslySetInnerHTML={{ __html: svg }} />
      </button>
      <div className="tu-media-card-body">
        <h2 className="tu-media-card-title">{title}</h2>
        {meta && <p className="tu-media-card-meta">{meta}</p>}
        {actions && <div className="tu-media-card-actions">{actions}</div>}
      </div>
    </li>
  );
}
