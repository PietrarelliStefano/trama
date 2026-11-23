/**
 * A month as a grid of days, Monday first (plan 2.0, T9: Calendario «Mese»). Each day is a button with
 * its events: short labels on wide screens, coloured dots on a phone, so the month fits in 390 px. The day
 * chosen is pressed; what happens on it (the list of its events) is up to the page.
 */
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cx } from "./base";
import { it } from "./it";

export interface MonthEntry {
  label: string;
  /** Colour of the dot: training (Train), match (Squad), anything else. */
  tone?: "training" | "match" | "other";
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The days shown for a month («2026-11»): whole weeks, Monday to Sunday, as ISO dates. */
export function monthDays(month: string): string[] {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const first = new Date(Date.UTC(y, m - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7; // days of the previous month before the 1st (Monday first)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = Math.ceil((lead + last) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1, 1 - lead + i));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  });
}

/** The month before or after («2026-11», ±1). */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

export function MonthGrid({
  month,
  entries,
  selected,
  today,
  onSelect,
  onMonth,
}: {
  month: string;
  /** Events by ISO day. */
  entries: Readonly<Record<string, readonly MonthEntry[]>>;
  selected?: string | null;
  today?: string;
  onSelect: (day: string) => void;
  onMonth: (month: string) => void;
}) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const title = `${it.months[m - 1]} ${y}`;
  return (
    <div className="tu-month">
      <div className="tu-month-head">
        <button
          type="button"
          className="tu-btn tu-btn--quiet tu-icon-btn"
          aria-label={it.prevMonth}
          onClick={() => onMonth(shiftMonth(month, -1))}
        >
          <ChevronLeft className="tu-icon" aria-hidden="true" />
        </button>
        <h3 className="tu-month-title" aria-live="polite">
          {title}
        </h3>
        <button
          type="button"
          className="tu-btn tu-btn--quiet tu-icon-btn"
          aria-label={it.nextMonth}
          onClick={() => onMonth(shiftMonth(month, 1))}
        >
          <ChevronRight className="tu-icon" aria-hidden="true" />
        </button>
      </div>
      <div className="tu-month-grid" role="group" aria-label={title}>
        {it.weekdaysShort.map((d, i) => (
          <span key={i} className="tu-month-wd" aria-hidden="true">
            {d}
          </span>
        ))}
        {monthDays(month).map((day) => {
          const list = entries[day] ?? [];
          const n = Number(day.slice(8));
          const out = day.slice(0, 7) !== month;
          return (
            <button
              key={day}
              type="button"
              className={cx("tu-month-day", out && "is-out", day === today && "is-today")}
              aria-pressed={day === selected}
              aria-label={it.monthDay(n, it.months[Number(day.slice(5, 7)) - 1]!, list.length)}
              onClick={() => onSelect(day)}
            >
              <span className="tu-month-n">{n}</span>
              {list.length > 0 && (
                <span className="tu-month-items">
                  {list.slice(0, 3).map((e, i) => (
                    <span key={i} className={cx("tu-month-item", `is-${e.tone ?? "other"}`)}>
                      <span className="tu-dot" aria-hidden="true" />
                      <span className="tu-month-label">{e.label}</span>
                    </span>
                  ))}
                  {list.length > 3 && <span className="tu-month-more">+{list.length - 3}</span>}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
