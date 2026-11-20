/**
 * Match-day labels (MD) of the morphocycle and dates (TrainMind classic `core.js`, same results:
 * fixtures/classic-golden.json). Days of the week are 0 = Monday … 6 = Sunday, as in TrainMind;
 * `fromIsoWeekday` converts the core's `teams.match_weekday` (1 = Monday … 7 = Sunday).
 */
import data from "./data/classic.json";

export type MdLabel = "MD+1" | "MD+2" | "MD+3" | "MD-3" | "MD-2" | "MD-1" | "MD";
/** 0 = Monday … 6 = Sunday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface MdInfo {
  /** Kind of session, e.g. «Tensione». */
  type: string;
  /** Short class used for colours: rec, ten, dur, vel, att, match. */
  kind: string;
  /** Planned RPE (CR-10). */
  rpe: number;
  /** Planned minutes. */
  minutes: number;
  /** What the day works on. */
  focus: string;
}

/** Info of each MD day (TrainMind's MD_INFO). */
export const MD_INFO: Record<MdLabel, MdInfo> = Object.fromEntries(
  Object.entries(data.mdInfo).map(([md, i]) => [
    md,
    { type: i.tipo, kind: i.c, rpe: i.rpe, minutes: i.durata, focus: i.focus },
  ]),
) as Record<MdLabel, MdInfo>;

/**
 * Label of `day` against the match day: the three days after the match are MD+1, MD+2, MD+3, then
 * the count goes towards the next one (MD-3, MD-2, MD-1). Null without a match day.
 */
export function mdLabel(day: number, matchDay: number | null | undefined): MdLabel | null {
  if (matchDay === null || matchDay === undefined) return null;
  const a = (((day - matchDay) % 7) + 7) % 7;
  if (a === 0) return "MD";
  return (a <= 3 ? `MD+${a}` : `MD-${7 - a}`) as MdLabel;
}

/** Labels saved with TrainMind's old numbering (MD-6…MD-4 → MD+1…MD+3). */
export function normMd(md: string): string {
  return ({ "MD-6": "MD+1", "MD-5": "MD+2", "MD-4": "MD+3" } as Record<string, string>)[md] ?? md;
}

/** Training days for `n` sessions a week (TrainMind's DEFAULT_SLOTS), sorted. Unknown n → 3. */
export function daysForSlots(n: number, matchDay: number): Weekday[] {
  const slots = (data.defaultSlots as Record<string, string[]>)[String(n)] ?? data.defaultSlots["3"];
  return slots
    .map((md) => {
      const off = md === "MD" ? 0 : Number(md.replace("MD", ""));
      return ((((matchDay + off) % 7) + 7) % 7) as Weekday;
    })
    .sort((a, b) => a - b);
}

/** ISO weekday of the core (1 = Monday … 7 = Sunday) → TrainMind's day (0 = Monday … 6 = Sunday). */
export const fromIsoWeekday = (isoWeekday: number): Weekday => ((isoWeekday - 1 + 7) % 7) as Weekday;

/** ISO week number of a date "YYYY-MM-DD" (TrainMind's weekNo). */
export function isoWeek(date: string): number {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d));
  const dn = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - dn + 3);
  const first = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((t.getTime() - first.getTime()) / 864e5 - 3 + ((first.getUTCDay() + 6) % 7)) / 7);
}

/** Monday "YYYY-MM-DD" of the week of a date "YYYY-MM-DD". */
export function mondayOf(date: string): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d));
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
  return t.toISOString().slice(0, 10);
}

/** Date "YYYY-MM-DD" plus `n` days. */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
