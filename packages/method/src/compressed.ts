/**
 * Weeks with two matches (docs/TRAIN_STAGIONE_E_GIOCATORI.md §2 F10, §5.4). The MD label of a day comes from
 * the previous and the next match: `prev` days after the previous one, `next` days to the next one:
 * MD+prev if prev ≤ 2 and prev ≤ next, otherwise MD−next; the match day is MD. Labels stay within the
 * method's set: a day far from both (prev ≥ 3 and next ≥ 4) is MD+3 if prev = 3, otherwise none.
 * With one match a week this gives the same labels as `mdLabel`. A week is **compressed** when two matches
 * touching it are less than 5 days apart: its sessions follow the compressed model (MD+1 recovery, MD−1
 * activation, no high-load days) and the planned load on MD+1 and MD−1 stays under half of the highest
 * day of a standard week.
 */
import { addDays, MD_INFO, type MdLabel } from "./md";

const dayNumber = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86400000;

/** MD label of `day` from the match dates around it (any order), or null. */
export function mdFromMatches(day: string, matchDates: readonly string[]): MdLabel | null {
  const t = dayNumber(day);
  let prev = Infinity;
  let next = Infinity;
  for (const m of matchDates) {
    const d = t - dayNumber(m);
    if (d === 0) return "MD";
    if (d > 0) prev = Math.min(prev, d);
    else next = Math.min(next, -d);
  }
  if (prev <= 2 && prev <= next) return `MD+${prev}` as MdLabel;
  if (next <= 3) return `MD-${next}` as MdLabel;
  if (prev === 3) return "MD+3";
  return null;
}

/** Labels of the seven days from `monday`, and whether the week is compressed. */
export function calendarWeekMd(
  monday: string,
  matchDates: readonly string[],
): { md: (MdLabel | null)[]; compressed: boolean } {
  const md = [0, 1, 2, 3, 4, 5, 6].map((k) => mdFromMatches(addDays(monday, k), matchDates));
  const sorted = [...new Set(matchDates)].sort();
  const end = addDays(monday, 6);
  let compressed = false;
  for (let i = 1; i < sorted.length; i++) {
    const [a, b] = [sorted[i - 1]!, sorted[i]!];
    // A pair of matches less than 5 days apart, with the gap between them inside this week.
    if (dayNumber(b) - dayNumber(a) < 5 && b > monday && a < end) compressed = true;
  }
  return { md, compressed };
}

/** Session type of a day in a compressed week: no high-load days. */
export function compressedType(md: MdLabel): MdLabel {
  return md === "MD+2" || md === "MD+3" || md === "MD-3" ? "MD-2" : md;
}

/** Highest planned load (UA) on MD+1 and MD−1 of a compressed week: half the heaviest standard day. */
export function compressedLoadCap(): number {
  const days = (Object.entries(MD_INFO) as [MdLabel, (typeof MD_INFO)[MdLabel]][]).filter(([md]) => md !== "MD");
  return Math.max(...days.map(([, i]) => i.rpe * i.minutes)) / 2;
}

/** True when a session's planned load is over the cap on a sensitive day of a compressed week. */
export const overCompressedCap = (md: MdLabel | null, rpe: number | null, minutes: number | null) =>
  (md === "MD+1" || md === "MD-1") && (rpe ?? 0) * (minutes ?? 0) > compressedLoadCap();
