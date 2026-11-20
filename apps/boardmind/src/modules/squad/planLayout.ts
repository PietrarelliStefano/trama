/**
 * Where the starters stand on the plan's pitch (vertical, own goal at the bottom): from the system's places
 * (`slotsOf` of `@mind/lineup`, the order of `lineup/1` slots), one row per kind of place. x and y in 0–1,
 * y from the own goal line.
 */
import { slotsOf, type Slot } from "@mind/lineup";

const ROW: Record<Slot, number> = {
  P: 0.06,
  DC: 0.2,
  TER: 0.25,
  QUI: 0.42,
  MED: 0.38,
  MEZ: 0.5,
  EST: 0.56,
  TRQ: 0.67,
  PUN: 0.83,
};

/** x of n players in a row: wide places on the flanks, central ones spread around the middle. */
function across(slot: Slot, n: number): number[] {
  if (slot === "TER" || slot === "QUI" || slot === "EST") {
    const edge = slot === "QUI" ? 0.08 : 0.12;
    return n === 1 ? [edge] : Array.from({ length: n }, (_, i) => edge + ((1 - 2 * edge) * i) / (n - 1));
  }
  const width = { P: 0, DC: 0.44, MED: 0.44, MEZ: 0.5, TRQ: 0.6, PUN: 0.5 }[slot] ?? 0.5;
  if (n === 1) return [0.5];
  return Array.from({ length: n }, (_, i) => 0.5 - width / 2 + (width * i) / (n - 1));
}

export interface Spot {
  playerId: string;
  slot: Slot;
  x: number;
  y: number;
}

export function lineupSpots(system: string, slots: readonly string[]): Spot[] {
  const kinds = slotsOf(system);
  const out: Spot[] = [];
  for (const kind of new Set(kinds)) {
    const idx = kinds.map((k, i) => (k === kind ? i : -1)).filter((i) => i >= 0);
    const xs = across(kind, idx.length);
    // With midfielders in front, the holding ones drop a little.
    const y = kind === "MED" && kinds.includes("MEZ") ? 0.36 : ROW[kind];
    idx.forEach((i, k) => {
      const playerId = slots[i];
      if (playerId) out.push({ playerId, slot: kind, x: xs[k]!, y });
    });
  }
  return out;
}
