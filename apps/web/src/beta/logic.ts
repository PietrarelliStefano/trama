/**
 * What the dashboard works out from the database's numbers (docs/BETA_ADMIN.md §6): the state of a tester, the
 * list «Da guardare», the visits of the timeline. Pure functions, tested.
 */
import { STEP_KEYS, type StepKey, type Steps, type TesterRow, type TimelineEvent } from "./types";

export type TesterState = "new" | "active" | "declining" | "stopped" | "left" | "paused";

const DAY = 86_400_000;

/** Whole days between two moments (0 = the same 24 hours). */
export const daysBetween = (from: string, now: Date): number =>
  Math.max(0, Math.floor((now.getTime() - new Date(from).getTime()) / DAY));

/**
 * New: entered less than 7 days ago. Active: at least 3 active days in 14. Stopped: no use for 10 days or more (or
 * never). Declining: the rest. Paused and left as the admin set them.
 */
export function testerState(
  t: Pick<TesterRow, "status" | "joinedAt" | "lastSeen" | "activeDays">,
  now: Date,
): TesterState {
  if (t.status === "left") return "left";
  if (t.status === "paused") return "paused";
  if (daysBetween(t.joinedAt, now) < 7) return "new";
  if (t.activeDays >= 3) return "active";
  if (!t.lastSeen || daysBetween(t.lastSeen, now) >= 10) return "stopped";
  return "declining";
}

export const stepsDone = (steps: Steps): number => STEP_KEYS.filter((k) => steps[k] !== null).length;

/** The first step not reached yet (where the tester stopped), or null when all are. */
export const nextStep = (steps: Steps): StepKey | null => STEP_KEYS.find((k) => steps[k] === null) ?? null;

export const activated = (steps: Steps): boolean => steps.weekPlanned !== null;

export interface WatchItem {
  kind: "stopped" | "declining" | "errors";
  userId?: string;
  name?: string;
  days?: number | null;
  next?: StepKey | null;
  errors?: number;
}

/** Stopped testers first (longest silence first), then declining ones, then the errors of the day. */
export function watchList(testers: readonly TesterRow[], errors24: number, now: Date): WatchItem[] {
  const out: WatchItem[] = [];
  const withState = testers.map((t) => ({ t, s: testerState(t, now) }));
  const stopped = withState
    .filter((x) => x.s === "stopped")
    .map((x) => ({ x, d: x.t.lastSeen ? daysBetween(x.t.lastSeen, now) : null }))
    .sort((a, b) => (b.d ?? Infinity) - (a.d ?? Infinity));
  for (const { x, d } of stopped)
    out.push({ kind: "stopped", userId: x.t.userId, name: x.t.name, days: d, next: nextStep(x.t.steps) });
  for (const x of withState.filter((x) => x.s === "declining"))
    out.push({ kind: "declining", userId: x.t.userId, name: x.t.name, next: nextStep(x.t.steps) });
  if (errors24 > 0) out.push({ kind: "errors", errors: errors24 });
  return out;
}

export interface Visit {
  session: string;
  from: string;
  to: string;
  minutes: number;
  device: TimelineEvent["device"];
  events: TimelineEvent[];
}

/** The timeline (newest first) grouped by visit; inside a visit the events in the order they happened. */
export function visits(timeline: readonly TimelineEvent[]): Visit[] {
  const map = new Map<string, TimelineEvent[]>();
  for (const e of timeline) {
    const list = map.get(e.session);
    if (list) list.push(e);
    else map.set(e.session, [e]);
  }
  return [...map.entries()]
    .map(([session, list]) => {
      const events = [...list].sort((a, b) => a.at.localeCompare(b.at));
      const from = events[0]!.at;
      const to = events[events.length - 1]!.at;
      return {
        session,
        from,
        to,
        minutes: Math.max(1, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000)),
        device: events.find((e) => e.device)?.device ?? null,
        events,
      };
    })
    .sort((a, b) => b.from.localeCompare(a.from));
}

/** Product of an event, for the small label in the timeline. */
export function productOf(name: string): "train" | "board" | "squad" | "ai" | "other" {
  if (
    /^(session|week|weekmodel|drill|season|principle|rating|evaluation|fieldmode|attendance|availability)\./.test(name)
  )
    return "train";
  if (name.startsWith("board.")) return "board";
  if (/^(callup|lineup|result|matchplan)\./.test(name)) return "squad";
  if (name.startsWith("ai.")) return "ai";
  return "other";
}

/** 0–4 for the heat map: 0 nothing, then by thirds of the busiest day. */
export function heatLevels(counts: readonly number[]): number[] {
  const max = Math.max(0, ...counts);
  if (!max) return counts.map(() => 0);
  return counts.map((n) => (n <= 0 ? 0 : Math.min(4, 1 + Math.floor((n / max) * 3))));
}

/** The heat map starts on a Monday: drop the days before the first Monday of the series. */
export function fromMonday<T extends { day: string }>(days: readonly T[]): T[] {
  const i = days.findIndex((d) => new Date(`${d.day}T12:00:00`).getDay() === 1);
  return i < 0 ? [...days] : days.slice(i);
}

export interface FunnelStep {
  key: StepKey;
  /** Testers who reached the step. */
  reached: number;
  /** Median days from the step before, among those who reached both (null for the first). */
  medianDays: number | null;
}

const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** The funnel of the first round (§6), from the dates of the steps; `habitual` is not a step in time, so it has no delay. */
export function funnel(testers: readonly Pick<TesterRow, "steps">[]): FunnelStep[] {
  return STEP_KEYS.map((key, i) => {
    const prev = i > 0 ? STEP_KEYS[i - 1]! : null;
    const reached = testers.filter((t) => t.steps[key] !== null);
    const delays =
      prev && key !== "habitual"
        ? reached
            .filter((t) => t.steps[prev] !== null)
            .map((t) => Math.max(0, (new Date(t.steps[key]!).getTime() - new Date(t.steps[prev]!).getTime()) / DAY))
        : [];
    const m = median(delays);
    return { key, reached: reached.length, medianDays: m === null ? null : Math.round(m * 10) / 10 };
  });
}
