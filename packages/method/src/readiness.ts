/**
 * Readiness of the day (docs/TRAIN_STAGIONE_E_GIOCATORI.md §5.1–5.2): a traffic light from the Hooper
 * wellness of today against the player's last 28 days, and from the 7-day load against the reference
 * (mean weekly load of days −35…−8). A signal for the coach, never a medical assessment: the text says
 * «da guardare», never «a rischio». The SQL RPC of F3 must give the same results (comparison test).
 */
import { addDays } from "./md";

/** Thresholds, versioned: to be tuned on the first season's data. */
export const READINESS_V1 = {
  version: 1,
  redZ: 1.5,
  yellowZ: 0.75,
  redItem: 6,
  redLoad: 1.5,
  yellowLoad: 1.3,
  minEntries: 7,
  window: 28,
  minRefWeeks: 3,
} as const;

export interface WellnessEntry {
  /** YYYY-MM-DD */
  day: string;
  sleep: number;
  stress: number;
  fatigue: number;
  soreness: number;
}

export type ReadinessColor = "red" | "yellow" | "green" | "grey";

export type ReadinessReason =
  | { kind: "noConsent" }
  | { kind: "noEntry" }
  | { kind: "fewEntries"; count: number }
  | { kind: "hooper"; z: number; hooper: number; mean: number }
  | { kind: "item"; item: "sleep" | "stress" | "fatigue" | "soreness"; value: number }
  | { kind: "load"; ratio: number; load7: number; reference: number };

export interface Readiness {
  color: ReadinessColor;
  reasons: ReadinessReason[];
}

export const hooper = (w: WellnessEntry) => w.sleep + w.stress + w.fatigue + w.soreness;

/** Daily loads of a player: `{ day, load }` (sRPE of sessions and matches); 7-day load and reference. */
export function loadRatio(
  loads: readonly { day: string; load: number }[],
  today: string,
  min = READINESS_V1.minRefWeeks,
): { load7: number; reference: number | null } {
  const from7 = addDays(today, -6);
  let load7 = 0;
  const weeks = [0, 0, 0, 0];
  const weekHasData = [false, false, false, false];
  for (const l of loads) {
    if (l.day >= from7 && l.day <= today) load7 += l.load;
    // Days −35…−8: four weeks, the nearest first.
    for (let w = 0; w < 4; w++) {
      const end = addDays(today, -8 - 7 * w);
      const start = addDays(end, -6);
      if (l.day >= start && l.day <= end) {
        weeks[w]! += l.load;
        if (l.load > 0) weekHasData[w] = true;
      }
    }
  }
  const withData = weekHasData.filter(Boolean).length;
  return { load7, reference: withData >= min ? weeks.reduce((a, b) => a + b, 0) / 4 : null };
}

export function readiness(input: {
  today: string;
  consent: boolean;
  /** Wellness of the player, any order; only the last 28 days (today included) count. */
  wellness: readonly WellnessEntry[];
  load7?: number;
  reference?: number | null;
}): Readiness {
  const t = READINESS_V1;
  if (!input.consent) return { color: "grey", reasons: [{ kind: "noConsent" }] };
  const from = addDays(input.today, -(t.window - 1));
  const recent = input.wellness.filter((w) => w.day >= from && w.day <= input.today);
  const today = recent.find((w) => w.day === input.today);
  if (!today) return { color: "grey", reasons: [{ kind: "noEntry" }] };
  if (recent.length < t.minEntries) return { color: "grey", reasons: [{ kind: "fewEntries", count: recent.length }] };

  const values = recent.map(hooper);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sd = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length);
  const h = hooper(today);
  const z = (h - mean) / Math.max(sd, 1);
  const ratio =
    input.reference && input.reference > 0 && input.load7 !== undefined ? input.load7 / input.reference : null;

  const red: ReadinessReason[] = [];
  const yellow: ReadinessReason[] = [];
  const round = (x: number) => Math.round(x * 100) / 100;
  if (z >= t.redZ) red.push({ kind: "hooper", z: round(z), hooper: h, mean: round(mean) });
  else if (z >= t.yellowZ) yellow.push({ kind: "hooper", z: round(z), hooper: h, mean: round(mean) });
  for (const item of ["sleep", "stress", "fatigue", "soreness"] as const)
    if (today[item] >= t.redItem) red.push({ kind: "item", item, value: today[item] });
  if (ratio !== null) {
    const r = { kind: "load", ratio: round(ratio), load7: input.load7!, reference: round(input.reference!) } as const;
    if (ratio > t.redLoad) red.push(r);
    else if (ratio > t.yellowLoad) yellow.push(r);
  }
  if (red.length) return { color: "red", reasons: [...red, ...yellow] };
  if (yellow.length) return { color: "yellow", reasons: yellow };
  return { color: "green", reasons: [] };
}
