/**
 * The suite's rail (plan 2.0, T4; Identità d1) as building blocks: a thin column of icons and names on the left on a
 * computer (icon in the app's colour, the open item marked by a rule in its colour), the bar at the bottom on a phone (≤ 900 px, icon and
 * name, no boxes), with the strip at the top of the page for the sections and the tools. The app
 * decides what goes in (products, team, sections, labels); these pieces only draw it. Colour per product
 * from the tokens (docs/BRAND.md §1).
 */
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { Select } from "./Select";

/** Whose colour an item takes: a product, the team (chalk) or the assistant. */
export type RailColor = "today" | "train" | "squad" | "board" | "team" | "assistant";

export interface RailPage {
  id: string;
  label: string;
  href: string;
}

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

/** The column itself; `product` is the open one and colours the marks of its sections. */
export function Rail({ label, product, children }: { label: string; product: string; children: ReactNode }) {
  return (
    <nav className="tu-rail" data-product={product} aria-label={label}>
      {children}
    </nav>
  );
}

/** The suite's mark at the top (hidden on a phone). `svg` is the mark's markup. */
export function RailMark({ href, label, svg }: { href: string; label: string; svg: string }) {
  return (
    <a className="tu-rail-mark" href={href} aria-label={label}>
      <span className="tu-rail-mark-icon" dangerouslySetInnerHTML={{ __html: svg }} />
      <span>{label}</span>
    </a>
  );
}

/** An item with what belongs to it (its sections). `team`: on a phone its item goes last in the bar. */
export function RailGroup({ children, label, team }: { children: ReactNode; label?: string; team?: boolean }) {
  return (
    <div className={cx("tu-rail-group", team && "tu-rail-team")} role={label ? "group" : undefined} aria-label={label}>
      {children}
    </div>
  );
}

type ItemProps = {
  color: RailColor;
  active?: boolean;
  /** Shown only in the phone's bar: the column on a computer is text. */
  icon?: ReactNode;
  title: ReactNode;
  hint?: ReactNode;
  /** The hint says that something is under way (the AI preparing the week). */
  busy?: boolean;
  /** The team's item: last in the phone's bar. */
  team?: boolean;
};

/** A product (a link) or the assistant (a button that opens and closes it). */
export function RailItem(props: ItemProps & ({ href: string } | { onClick: () => void; expanded: boolean })) {
  const { color, active, icon, title, hint, busy, team } = props;
  const className = cx(
    "tu-rail-item",
    team && "tu-rail-item--team",
    "onClick" in props && "tu-rail-item--button",
    active && "is-active",
  );
  const body = (
    <>
      {icon && <span className="tu-rail-icon">{icon}</span>}
      <span className="tu-rail-text">
        <b>{title}</b>
        <small className={busy ? "is-busy" : undefined}>{hint}</small>
      </span>
    </>
  );
  if ("onClick" in props)
    return (
      <button
        type="button"
        className={className}
        data-color={color}
        aria-expanded={props.expanded}
        onClick={props.onClick}
      >
        {body}
      </button>
    );
  return (
    <a href={props.href} className={className} data-color={color} aria-current={active ? "page" : undefined}>
      {body}
    </a>
  );
}

/** The sections of the open item, under it (hidden on a phone: they go in the strip). */
export function RailTabs({
  pages,
  activeId,
  label,
}: {
  pages: readonly RailPage[];
  activeId?: string | undefined;
  label: string;
}) {
  return (
    <div className="tu-rail-tabs" role="tablist" aria-label={label}>
      {pages.map((p) => (
        <a
          key={p.id}
          role="tab"
          href={p.href}
          aria-selected={activeId === p.id}
          className={activeId === p.id ? "is-active" : undefined}
        >
          {p.label}
        </a>
      ))}
    </div>
  );
}

/** A quiet tool at the rail's foot or under the team (search, theme, sign-out); hidden on a phone. */
export function RailTool({
  icon,
  children,
  onClick,
  pressed,
  shortcut,
}: {
  icon: ReactNode;
  children: ReactNode;
  onClick: () => void;
  pressed?: boolean;
  shortcut?: string;
}) {
  return (
    <button type="button" className="tu-rail-tool" aria-pressed={pressed} onClick={onClick}>
      {icon}
      {shortcut ? <span>{children}</span> : children}
      {shortcut && <kbd>{shortcut}</kbd>}
    </button>
  );
}

/** Pushes what follows to the foot of the column. */
export function RailSpacer() {
  return <span className="tu-rail-spacer" />;
}

/** Choice of the active team, under its name (hidden on a phone). */
export function RailSwitch({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <Select className="tu-rail-switch" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}

/**
 * Phone only: the sections of what is open (a copy of the rail's tabs, so hidden from screen readers) and the
 * tools, at the top of the page.
 */
export function PhoneStrip({
  pages,
  activeId,
  children,
}: {
  pages: readonly RailPage[];
  activeId?: string | undefined;
  children: ReactNode;
}) {
  const tabs = useRef<HTMLDivElement>(null);
  // Which edges hide more tabs: they fade there, so a cut word always says «there is more».
  const [more, setMore] = useState("");
  useEffect(() => {
    const el = tabs.current;
    if (!el) return;
    const measure = () => {
      const start = el.scrollLeft > 1;
      const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setMore([start && "start", end && "end"].filter(Boolean).join(" "));
    };
    measure();
    el.querySelector(".is-active")?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    el.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      el.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [pages, activeId]);
  return (
    <div className="tu-strip">
      {pages.length > 1 && (
        <div ref={tabs} className="tu-strip-tabs" data-more={more || undefined} aria-hidden="true">
          {pages.map((p) => (
            <a key={p.id} href={p.href} tabIndex={-1} className={activeId === p.id ? "is-active" : undefined}>
              {p.label}
            </a>
          ))}
        </div>
      )}
      <span className="tu-strip-tools">{children}</span>
    </div>
  );
}
