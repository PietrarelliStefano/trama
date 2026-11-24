/**
 * The week (Trama Train) and the strip of the coming days (Oggi): MD chip, RPE meter, the week switch, the board
 * of seven days with its cards, and the strip. No animation here: the app wraps the pieces that move with
 * `motion` (they forward their ref), so this package stays without it.
 */
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  forwardRef,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { cx } from "./base";

/** The kind of a training day (from its MD label) or the match: it sets the colour of the edge and meters. */
export type DayKind = "dur" | "ten" | "rec" | "vel" | "att" | "match";

const kindClass = (kind: DayKind | null | undefined) => (kind ? `tu-kind--${kind}` : undefined);

/** A short label with the day's colour on the left edge: «MD-2», a system «1-4-3-3». */
export function Chip({ kind, children }: { kind?: DayKind | null; children: ReactNode }) {
  return <span className={cx("tu-chip", kindClass(kind))}>{children}</span>;
}

/** The planned effort as a short bar (1–10) and the number. */
export function RpeMeter({ value, kind }: { value: number; kind?: DayKind | null }) {
  return (
    <span className={cx("tu-rpe", kindClass(kind))}>
      <span className="tu-rpe-meter" aria-hidden="true">
        <i style={{ width: `${Math.max(0, Math.min(10, value)) * 10}%` }} />
      </span>
      RPE {value}
    </span>
  );
}

/** ‹ Settimana 47 · 16 nov – 22 nov ›: the label in the middle is the app's (it slides with the week). */
export function WeekSwitch({
  label,
  prevLabel,
  nextLabel,
  onPrev,
  onNext,
  children,
}: {
  label: string;
  prevLabel: string;
  nextLabel: string;
  onPrev: () => void;
  onNext: () => void;
  children: ReactNode;
}) {
  return (
    <div className="tu-week-switch" role="group" aria-label={label}>
      <button type="button" aria-label={prevLabel} onClick={onPrev}>
        <ChevronLeft className="tu-icon" aria-hidden="true" />
      </button>
      {children}
      <button type="button" aria-label={nextLabel} onClick={onNext}>
        <ChevronRight className="tu-icon" aria-hidden="true" />
      </button>
    </div>
  );
}

/** The label of the week switch: the week's number in big letters, the dates beside it. */
export const WeekSwitchLabel = forwardRef<
  HTMLSpanElement,
  HTMLAttributes<HTMLSpanElement> & { week: ReactNode; range: ReactNode }
>(function WeekSwitchLabel({ week, range, className, ...rest }, ref) {
  return (
    <span ref={ref} {...rest} className={cx("tu-week-switch-label", className)}>
      <b>{week}</b>
      <span>{range}</span>
    </span>
  );
});

/** The frame the week slides in (the old week leaves on one side, the new one comes from the other). */
export function WeekStage({ children }: { children: ReactNode }) {
  return <div className="tu-week-stage">{children}</div>;
}

/** Seven equal columns divided by hairlines, like a wall planner; one under the other under 900 px. */
export const WeekGrid = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function WeekGrid(
  { className, ...rest },
  ref,
) {
  return <div ref={ref} {...rest} className={cx("tu-week", className)} />;
});

/** One day of the week: day, number, «Oggi», the MD chip, then its cards. */
export function WeekDay({
  weekday,
  day,
  todayLabel,
  chip,
  today,
  matchday,
  dropping,
  children,
  className,
  ...rest
}: HTMLAttributes<HTMLDivElement> & {
  weekday: string;
  day: number;
  todayLabel?: string;
  chip?: ReactNode;
  today?: boolean;
  matchday?: boolean;
  dropping?: boolean;
}) {
  return (
    <div
      aria-current={today ? "date" : undefined}
      {...rest}
      className={cx(
        "tu-week-day",
        today && "is-today",
        matchday && "is-matchday",
        dropping && "tu-drop-target",
        className,
      )}
    >
      <div className="tu-week-day-head">
        <span className="tu-week-day-wd">{weekday}</span>
        <span className="tu-week-day-num">{day}</span>
        {today && todayLabel && <span className="tu-week-day-today">{todayLabel}</span>}
        {chip}
      </div>
      {children}
    </div>
  );
}

/** A session on its day: the MD colour as the left edge; it opens the session. */
export const DayCard = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { kind?: DayKind | null; open?: boolean }
>(function DayCard({ kind, open, className, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      {...rest}
      className={cx("tu-day-card", kindClass(kind), open && "is-open", className)}
    />
  );
});

/** The match on its day (not a button: it opens nothing here). */
export function DayMatch({ children }: { children: ReactNode }) {
  return <div className={cx("tu-day-card", "tu-kind--match")}>{children}</div>;
}

/** Small facts on a card (time, minutes, who was there). */
export function DayCardMeta({ children }: { children: ReactNode }) {
  return <span className="tu-day-card-meta">{children}</span>;
}

/** The frame around the open card (the app moves it from card to card). */
export const DayCardMark = forwardRef<HTMLSpanElement, HTMLAttributes<HTMLSpanElement>>(function DayCardMark(
  { className, ...rest },
  ref,
) {
  return <span ref={ref} aria-hidden="true" {...rest} className={cx("tu-day-card-mark", className)} />;
});

/** «+ Aggiungi seduta» on a free day: faint until the day is hovered (always visible on a phone). */
export function DayAdd(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} className={cx("tu-day-add", props.className)} />;
}

/** The coming days at a glance (Oggi): each day a link; scrolls sideways under 900 px. */
export function DayStrip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav className="tu-strip" aria-label={label}>
      {children}
    </nav>
  );
}

/** One day of the strip: day and MD chip, the number, then what the day is (`StripWhat`). */
export const StripDay = forwardRef<
  HTMLAnchorElement,
  AnchorHTMLAttributes<HTMLAnchorElement> & {
    weekday: string;
    day: number;
    chip?: ReactNode;
    today?: boolean;
    past?: boolean;
    match?: boolean;
  }
>(function StripDay({ weekday, day, chip, today, past, match, children, className, ...rest }, ref) {
  return (
    <a
      ref={ref}
      aria-current={today ? "date" : undefined}
      {...rest}
      className={cx("tu-strip-day", today && "is-today", past && "is-past", match && "is-match", className)}
    >
      <span className="tu-strip-head">
        <span className="tu-week-day-wd">{weekday}</span>
        {chip}
      </span>
      <span className="tu-week-day-num">{day}</span>
      {children}
    </a>
  );
});

/** What a day of the strip is: the session (with the MD colour) or the match, or rest. */
export function StripWhat({
  kind,
  rest,
  title,
  meta,
}: {
  kind?: DayKind | null;
  rest?: boolean;
  title?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <span className={cx("tu-strip-what", kindClass(kind), rest && "is-rest")}>
      {title && <b>{title}</b>}
      {meta && <small>{meta}</small>}
    </span>
  );
}
