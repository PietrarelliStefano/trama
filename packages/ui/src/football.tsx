/**
 * Football pieces: the week's load profile (the suite's signature detail), a board thumbnail drawn by the
 * board engine, shirt numbers, status dots, the steps of a match and a session's minutes as a bar.
 * Data are drawn, not listed (plan 2.0 checklist).
 */
import { stillScene, type BoardDoc } from "@trama/board-core";
import { renderSvg } from "@trama/board-render";
import { Check } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { cx } from "./base";
import { it } from "./it";

export interface ProfileDay {
  /** «MD-2», «Lun»…: the day's name on the thread. */
  label: string;
  planned: number;
  /** null while the day has not been done. */
  real: number | null;
  match?: boolean;
  today?: boolean;
  /** Short date under the label («gio 3»). */
  date?: string;
  /** What the day holds: the session's title, the opponent. */
  name?: string;
  /** Where the day leads (its session, the match): the whole column is the link. */
  href?: string;
  /** Accessible name of the link, when the visible text is not enough. */
  linkLabel?: string;
}

/** A smooth path through the points (Catmull-Rom as cubic Béziers), never under `floor` (a day off stays on it). */
function threadPath(pts: readonly (readonly [number, number])[], floor: number): string {
  if (!pts.length) return "";
  const r = (v: number) => Math.round(v * 100) / 100;
  let d = `M${r(pts[0]![0])} ${r(pts[0]![1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = Math.min(floor, p1[1] + (p2[1] - p0[1]) / 6);
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = Math.min(floor, p2[1] - (p3[1] - p1[1]) / 6);
    d += ` C${r(c1x)} ${r(c1y)} ${r(c2x)} ${r(c2y)} ${r(p2[0])} ${r(p2[1])}`;
  }
  return d;
}

/**
 * The microcycle as one thread (identity 3.0, «il filo», BRAND §13): the days as knots from Monday to Sunday, the
 * load as the height of the thread (planned dashed, done solid), the match as the knot in the match colour, the
 * numbers next to the knot they belong to. Under each knot the day (MD), its date and what it holds; a day with
 * `href` is a link. The drawing stretches to the width; knots and texts are HTML, so they stay readable on a
 * phone. The numbers come from `@trama/method` (`dailyLoads`, `weekMdLabels`). `note`: the week's figures, written
 * beside the drawing (no stat tiles).
 */
export function MicrocycleProfile({
  days,
  height = 96,
  note,
}: {
  days: readonly ProfileDay[];
  height?: number;
  note?: ReactNode;
}) {
  const max = Math.max(1, ...days.map((d) => Math.max(d.planned, d.real ?? 0)));
  const n = Math.max(1, days.length);
  // Vertical position as a share of the plot: 100 = base line, 12 = the highest load (room for its number).
  const yOf = (v: number) => 100 - (v / max) * 88;
  const at = (i: number, v: number) => [((i + 0.5) / n) * 100, yOf(v)] as const;
  const todayIdx = days.findIndex((d) => d.today);
  // Done: the days already lived (before today, and today once its load is in).
  const done = days.flatMap((d, i) =>
    d.real !== null && (todayIdx < 0 || i < todayIdx || d.real > 0) ? [at(i, d.real)] : [],
  );
  return (
    <figure className="tu-profile">
      <div
        className="tu-profile-plot"
        style={{ height }}
        role="img"
        aria-label={`${it.profile}. ${days.map((d) => it.profileDay(d.label, d.planned, d.real)).join("; ")}`}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line className="tu-profile-base" x1={50 / n} x2={100 - 50 / n} y1={100} y2={100} />
          <path
            className="tu-profile-planned"
            d={threadPath(
              days.map((d, i) => at(i, d.planned)),
              100,
            )}
          />
          {done.length > 1 && <path className="tu-profile-real" d={threadPath(done, 100)} />}
        </svg>
        {days.map((d, i) => {
          const value = d.real !== null && (d.real > 0 || d.planned === 0) ? d.real : d.planned;
          const [x, y] = at(i, value);
          const state = d.match ? "is-match" : d.real !== null && d.real > 0 ? "is-done" : d.today ? "is-today" : "";
          return (
            // The figure beside the knot, not inside it: it reads on the page's background, not the knot's.
            <span key={i} className="tu-profile-point" style={{ left: `${x}%`, top: `${y}%` }} aria-hidden="true">
              <span className={cx("tu-profile-knot", state, !value && "is-empty")} />
              {value > 0 && <span className="tu-profile-value">{Math.round(value)}</span>}
            </span>
          );
        })}
      </div>
      <ol className="tu-profile-days" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {days.map((d, i) => {
          const body = (
            <>
              <span className="tu-profile-label">{d.label}</span>
              {d.date && <span className="tu-profile-date">{d.date}</span>}
              {d.name && <span className="tu-profile-name">{d.name}</span>}
            </>
          );
          return (
            <li
              key={i}
              className={cx("tu-profile-day", d.match && "is-match", d.today && "is-today")}
              aria-current={d.today ? "date" : undefined}
            >
              {d.href ? (
                <a className="tu-profile-link" href={d.href} aria-label={d.linkLabel}>
                  {body}
                </a>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ol>
      <figcaption className="tu-profile-legend">
        <span className="tu-key tu-key--real">{it.real}</span>
        <span className="tu-key tu-key--planned">{it.planned}</span>
        {note && <span className="tu-profile-note">{note}</span>}
      </figcaption>
    </figure>
  );
}

/** A board as a small still picture (first frame), drawn by board-render like the editor does. */
export function PitchThumb({ doc, label }: { doc: BoardDoc; label: string }) {
  const svg = useMemo(() => renderSvg(stillScene(doc, 0), { label }), [doc, label]);
  return <span className="tu-pitch" role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: svg }} />;
}

/**
 * The small drawing of an exercise or of one of its steps (SVG markup already drawn), in a row beside its name.
 * With `onOpen` it is a button that opens it full screen; with no drawing it says so in `emptyText`.
 */
export function DrawingThumb({
  svg,
  emptyText,
  openLabel,
  onOpen,
}: {
  svg: string | null;
  emptyText?: string;
  openLabel?: string;
  onOpen?: () => void;
}) {
  if (!svg) return <div className="tu-thumb is-empty">{emptyText}</div>;
  if (onOpen)
    return (
      <button
        type="button"
        className="tu-thumb"
        aria-label={openLabel}
        onClick={onOpen}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    );
  return <div className="tu-thumb" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** Shirt number in Barlow Condensed, with tabular figures; a dash when the player has none. */
export function PlayerNumber({ number }: { number: number | null }) {
  return (
    <span className="tu-shirt" aria-label={number === null ? it.noShirt : it.shirt(number)}>
      {number ?? "–"}
    </span>
  );
}

export type Status = "ok" | "warn" | "out" | "none";

/** The colour says the state (green available, orange limited, red out, grey nothing), the text says it too. */
export function StatusDot({ status, label }: { status: Status; label?: string }) {
  return (
    <span className={cx("tu-status", `tu-status--${status}`)}>
      <span className="tu-dot" aria-hidden="true" />
      {label ?? it.status[status]}
    </span>
  );
}

export interface MatchStep {
  label: string;
  /** A short fact under the label («16 convocati», «2–1»). */
  detail?: string;
  state: "done" | "current" | "todo";
  href?: string;
  /** Without an address the step can still be a button (steps of one page). */
  onSelect?: () => void;
}

/** Convocazione → Distinta → Piano gara → Risultato, at the top of the match. */
export function MatchSteps({ steps }: { steps: readonly MatchStep[] }) {
  return (
    <ol className="tu-steps" aria-label={it.steps}>
      {steps.map((s, i) => {
        const body = (
          <>
            <span className="tu-step-num" aria-hidden="true">
              {s.state === "done" ? <Check className="tu-icon" /> : i + 1}
            </span>
            <span className="tu-step-text">
              <span className="tu-step-label">{s.label}</span>
              <span className="tu-step-detail">{s.detail ?? it.stepState[s.state]}</span>
            </span>
          </>
        );
        return (
          <li
            key={s.label}
            className={cx("tu-step", `is-${s.state}`)}
            aria-current={s.state === "current" ? "step" : undefined}
          >
            {s.href ? (
              <a href={s.href}>{body}</a>
            ) : s.onSelect ? (
              <button type="button" onClick={s.onSelect}>
                {body}
              </button>
            ) : (
              body
            )}
          </li>
        );
      })}
    </ol>
  );
}

export interface DurationSegment {
  label: string;
  minutes: number;
  tone?: "warm" | "main" | "game" | "cool";
}

/** A session's exercises as one bar, each as wide as its minutes. */
export function DurationBar({ segments }: { segments: readonly DurationSegment[] }) {
  const total = segments.reduce((s, x) => s + x.minutes, 0);
  return (
    <div
      className="tu-duration"
      role="img"
      aria-label={`${it.totalMinutes(total)}: ${segments.map((s) => `${s.label} ${it.minutes(s.minutes)}`).join(", ")}`}
    >
      {segments.map((s, i) => (
        <span
          key={i}
          className={cx("tu-duration-seg", `tu-duration-seg--${s.tone ?? "main"}`)}
          style={{ flexGrow: s.minutes }}
          title={`${s.label} · ${it.minutes(s.minutes)}`}
        >
          <span className="tu-duration-text">{it.minutes(s.minutes)}</span>
        </span>
      ))}
    </div>
  );
}

export interface PitchPlayer {
  id: string;
  /** Across the pitch, 0 = left touchline, 1 = right. */
  x: number;
  /** From the own goal line (0) to the opponents' (1). */
  y: number;
  /** In the disc: the shirt number, or an initial. */
  mark: string;
  /** In the pill under the disc. */
  name: string;
  /** Accessible name of the player's button. */
  label: string;
}

/**
 * Our starters on a vertical pitch in metres (68 × 105, own goal at the bottom), as in the match plan's PDF:
 * disc with the number, name in a white pill. A player is a button; the chosen one has the green ring.
 */
export function LineupPitch({
  players,
  selected,
  onSelect,
  label,
}: {
  players: readonly PitchPlayer[];
  selected: string | null;
  onSelect: (id: string) => void;
  label: string;
}) {
  return (
    <svg className="tu-lineup" viewBox="-3 -3 74 111" role="group" aria-label={label}>
      <rect x={-3} y={-3} width={74} height={111} rx={2} className="tu-lineup-grass" />
      {Array.from({ length: 7 }, (_, i) => (
        <rect key={i} x={0} y={i * 15} width={68} height={7.5} className="tu-lineup-stripe" />
      ))}
      <g className="tu-lineup-lines">
        <rect x={0} y={0} width={68} height={105} />
        <line x1={0} y1={52.5} x2={68} y2={52.5} />
        <circle cx={34} cy={52.5} r={9.15} />
        <rect x={13.84} y={0} width={40.32} height={16.5} />
        <rect x={24.84} y={0} width={18.32} height={5.5} />
        <rect x={13.84} y={88.5} width={40.32} height={16.5} />
        <rect x={24.84} y={99.5} width={18.32} height={5.5} />
      </g>
      {players.map((p) => {
        const cx = p.x * 68;
        const cy = 105 - (p.y * 0.94 * 105 + 2);
        const w = Math.max(10, p.name.length * 1.55 + 3);
        const on = selected === p.id;
        return (
          <g
            key={p.id}
            className={on ? "tu-lineup-player is-on" : "tu-lineup-player"}
            role="button"
            tabIndex={0}
            aria-label={p.label}
            aria-pressed={on}
            onClick={() => onSelect(p.id)}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(p.id))}
          >
            <circle cx={cx} cy={cy} r={3.6} className="tu-lineup-disc" />
            <text x={cx} y={cy + 0.1} className="tu-lineup-num">
              {p.mark}
            </text>
            <rect x={cx - w / 2} y={cy + 4.3} width={w} height={3.6} rx={0.9} className="tu-lineup-pill" />
            <text x={cx} y={cy + 6.2} className="tu-lineup-name">
              {p.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/**
 * The match at the top of Squad: «Us at home Them» in big condensed letters, day and time under it, the countdown
 * in the product's colour on the right with an action (close). The bar is cut on the right like the video banners.
 */
export function MatchHero({
  us,
  where,
  them,
  meta,
  countdown,
  action,
}: {
  us: string;
  /** «in casa» / «in trasferta», small between the two names. */
  where: string;
  them: string;
  meta: ReactNode;
  countdown: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="tu-match-hero">
      <div>
        <div className="tu-match-hero-vs">
          {us} <em>{where}</em> {them}
        </div>
        <div className="tu-match-hero-meta">{meta}</div>
      </div>
      <div className="tu-match-hero-count">
        <b>{countdown}</b>
        {action}
      </div>
    </div>
  );
}

/** One slot of `PairBars`: two bars side by side and up to two short lines under them. */
export interface BarPair {
  key: string;
  first: number;
  second: number;
  /** Tooltips of the two bars («Previsto: 420 UA»). */
  firstTitle: string;
  secondTitle: string;
  /** Under the pair: the date, then a figure or the opponent. */
  lines: readonly string[];
  /** The lines to write in the warning colour (monotony over 2). */
  warn?: readonly boolean[];
}

/**
 * Two bars per week or per match: the week's load (planned as the outlined target, done as the solid bar in
 * amber) or what a match showed of a principle (negative clips in red, positive in the selection green). With
 * `slots` the drawing keeps that many places and the pairs fill them from the right (the last weeks).
 */
export function PairBars({
  pairs,
  label,
  tone,
  slots,
  slot = 56,
  height = 110,
  fitWidth,
}: {
  pairs: readonly BarPair[];
  label: string;
  tone: "load" | "clips";
  slots?: number;
  /** Width of one place, in drawing units. */
  slot?: number;
  height?: number;
  /** With few pairs the drawing does not grow to the width of the panel (at most 2.2 times its own size). */
  fitWidth?: boolean;
}) {
  const places = Math.max(slots ?? pairs.length, 1);
  const width = places * slot;
  const max = Math.max(1, ...pairs.flatMap((p) => [p.first, p.second]));
  const pad = (slot - 38) / 2;
  return (
    <svg
      className={cx("tu-pairs", `tu-pairs--${tone}`)}
      viewBox={`0 0 ${width} ${height + 32}`}
      style={fitWidth ? { maxWidth: width * 2.2 } : undefined}
      role="img"
      aria-label={label}
    >
      {pairs.map((p, k) => {
        const x = (places - pairs.length + k) * slot + pad;
        const h1 = (Math.max(0, p.first) / max) * height;
        const h2 = (Math.max(0, p.second) / max) * height;
        return (
          <g key={p.key}>
            <rect className="tu-pairs-first" x={x} y={height - h1} width={18} height={h1} rx={2}>
              <title>{p.firstTitle}</title>
            </rect>
            <rect className="tu-pairs-second" x={x + 20} y={height - h2} width={18} height={h2} rx={2}>
              <title>{p.secondTitle}</title>
            </rect>
            {p.lines.slice(0, 2).map((line, i) => (
              <text
                key={i}
                x={x + 19}
                y={height + 13 + i * 14}
                textAnchor="middle"
                className={cx("tu-pairs-label", p.warn?.[i] && "is-warn")}
              >
                {line}
              </text>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

export interface SeasonStretch {
  key: string;
  name: string;
  /** Where the stretch starts and how long it is, as shares of the season (0–1). */
  start: number;
  length: number;
  /** Tooltip: the name with its dates. */
  title: string;
  /** The stretch that holds today (bold). */
  now?: boolean;
}

/**
 * The season as a line: cycles as stretches between ticks, names under the line, the chosen one drawn thick
 * in the product's colour; today a knot on the line, above the names so it never covers them.
 */
export function SeasonLine({
  stretches,
  selected,
  today,
  onSelect,
}: {
  stretches: readonly SeasonStretch[];
  selected?: string | undefined;
  /** Today as a share of the season, or nothing when today is outside it. */
  today?: number | undefined;
  onSelect: (key: string) => void;
}) {
  return (
    <div className="tu-season" role="list">
      {stretches.map((s) => (
        <button
          key={s.key}
          type="button"
          role="listitem"
          className={cx("tu-season-cycle", s.key === selected && "is-on", s.now && "is-now")}
          style={{ left: `${s.start * 100}%`, width: `${s.length * 100}%` }}
          title={s.title}
          onClick={() => onSelect(s.key)}
        >
          {s.name}
        </button>
      ))}
      {today !== undefined && <i className="tu-season-today" style={{ left: `${today * 100}%` }} />}
    </div>
  );
}

export interface ShareRow {
  key: string;
  label: ReactNode;
  value: number;
  /** What is written at the end of the row («40′»). */
  valueLabel: string;
  /** Drawn in the product's colour (a principle in evidence in the cycle). */
  highlighted?: boolean;
}

/** One bar per row against the largest value: the minutes each principle had in the cycle. */
export function ShareBars({ rows }: { rows: readonly ShareRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="tu-shares">
      {rows.map((r) => (
        <li key={r.key} className={cx(r.highlighted && "is-highlighted")}>
          <span className="tu-shares-label">{r.label}</span>
          <span className="tu-shares-bar">
            <i style={{ width: `${(Math.max(0, r.value) / max) * 100}%` }} />
          </span>
          <span className="tu-shares-value">{r.valueLabel}</span>
        </li>
      ))}
    </ul>
  );
}

/** A row of thin bars, one per week: the load of a player over the season. */
export function SparkBars({
  bars,
  label,
}: {
  bars: readonly { key: string; value: number; title: string }[];
  label: string;
}) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  return (
    <div className="tu-spark" role="img" aria-label={label}>
      {bars.map((b) => (
        <i key={b.key} title={b.title} style={{ height: `${(Math.max(0, b.value) / max) * 100}%` }} />
      ))}
    </div>
  );
}

/** Big figures with a line of text under them, each with the product's mark on the left (a player's season). */
export function Facts({ items }: { items: readonly { key: string; value: ReactNode; label: ReactNode }[] }) {
  return (
    <div className="tu-facts">
      {items.map((f) => (
        <div key={f.key}>
          <b className="tu-facts-value">{f.value}</b>
          <span className="tu-facts-label">{f.label}</span>
        </div>
      ))}
    </div>
  );
}
