/**
 * Small charts of use (the admin dashboard of the beta, docs/BETA_ADMIN.md §7): a strip of days, the steps
 * reached, bars by day, a horizontal meter and the map of days by week. Everything is drawn with boxes and the
 * suite's tokens; each chart carries its meaning in `label` for those who do not see it.
 */
import type { ReactNode } from "react";
import { cx } from "./base";
import type { Product } from "./structure";

/** One square per day, filled when the day counted (14 days of a tester). */
export function ActivityStrip({ days, label }: { days: readonly boolean[]; label: string }) {
  return (
    <span className="tu-activity" role="img" aria-label={label}>
      {days.map((on, i) => (
        <i key={i} className={on ? "is-on" : undefined} />
      ))}
    </span>
  );
}

export interface TrackStep {
  label: string;
  done: boolean;
  /** The step that matters most (a bigger dot in the brand colour). */
  key?: boolean;
}

/** The steps of a path as dots, reached or not, with «n/total» after them. */
export function StepTrack({ steps, label }: { steps: readonly TrackStep[]; label: string }) {
  const done = steps.filter((s) => s.done).length;
  return (
    <span className="tu-track" role="img" aria-label={label}>
      {steps.map((s) => (
        <i key={s.label} title={s.label} className={cx(s.done && "is-done", s.key && "is-key")} />
      ))}
      <small aria-hidden="true">
        {done}/{steps.length}
      </small>
    </span>
  );
}

export interface Bar {
  key: string;
  value: number;
  /** A bar that stands out (the match day). */
  highlight?: boolean;
}

/** Vertical bars side by side (a value per day), with the ticks of the axis under them. */
export function Bars({
  bars,
  label,
  max,
  ticks,
}: {
  bars: readonly Bar[];
  label: string;
  max?: number;
  ticks?: readonly ReactNode[];
}) {
  const top = Math.max(1, max ?? Math.max(0, ...bars.map((b) => b.value)));
  return (
    <figure className="tu-bars">
      <div className="tu-bars-plot" role="img" aria-label={label}>
        {bars.map((b) => (
          <i
            key={b.key}
            className={b.highlight ? "is-highlight" : undefined}
            style={{ height: `${(Math.max(0, b.value) / top) * 100}%` }}
          />
        ))}
      </div>
      {ticks && (
        <figcaption className="tu-bars-ticks" aria-hidden="true">
          {ticks.map((t, i) => (
            <span key={i}>{t}</span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}

/** A name, a figure and a horizontal bar (how many testers used a product). */
export function Meter({
  label,
  value,
  max,
  display,
  product,
}: {
  label: ReactNode;
  value: number;
  max: number;
  /** What is written on the right (default `value`). */
  display?: ReactNode;
  product?: Product | "slate";
}) {
  const share = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <div className={cx("tu-meter", product && `tu-meter--${product}`)}>
      <span className="tu-meter-label">{label}</span>
      <span className="tu-meter-value">{display ?? value}</span>
      <span className="tu-meter-bar" aria-hidden="true">
        <i style={{ width: `${share * 100}%` }} />
      </span>
    </div>
  );
}

/**
 * Days by week: one column per week, Monday at the top, the colour from 0 (nothing) to 4 (a lot). `levels` starts
 * on a Monday and goes on day by day.
 */
export function HeatGrid({
  levels,
  label,
  weekdays,
}: {
  levels: readonly number[];
  label: string;
  /** Seven short names, Monday first, shown on the left (only some are written). */
  weekdays?: readonly string[];
}) {
  return (
    <div className="tu-heat">
      {weekdays && (
        <span className="tu-heat-days" aria-hidden="true">
          {weekdays.map((d, i) => (
            <span key={i}>{i % 2 === 0 ? d : ""}</span>
          ))}
        </span>
      )}
      <span className="tu-heat-grid" role="img" aria-label={label}>
        {levels.map((l, i) => (
          <i key={i} className={`is-${Math.max(0, Math.min(4, Math.round(l)))}`} />
        ))}
      </span>
    </div>
  );
}
