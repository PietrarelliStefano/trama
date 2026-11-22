/**
 * Where the starters stand on the plan's pitch (vertical, own goal at the bottom): from the system's places
 * (`slotsOf` of `@trama/lineup`, the order of `lineup/1` slots), one row per kind of place. x and y in 0–1,
 * y from the own goal line.
 */
import { applyFormation, type BoardDoc, type Entity } from "@trama/board-core";
import { slotsOf, type Slot } from "@trama/lineup";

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

/** Starters as the board needs them: who, which place, shirt number and short name. */
export interface BoardStarter {
  playerId: string;
  number: string;
  name: string;
}

/** Where our players start a set piece in the attacking half (52.5 × 68 m, goal on the right): around the box. */
const SET_PIECE_A: readonly [number, number][] = [
  [44, 26],
  [44, 42],
  [41, 30],
  [41, 38],
  [46, 34],
  [38, 22],
  [38, 46],
  [34, 34],
  [28, 20],
  [28, 48],
];
/** Their players defending it: goalkeeper on the line, zone and markers inside the box. */
const SET_PIECE_B: readonly [number, number][] = [
  [51.5, 34],
  [49.5, 30],
  [49.5, 38],
  [47.5, 26],
  [47.5, 42],
  [46, 34],
  [43, 28],
  [43, 40],
  [40, 34],
  [36, 30],
  [36, 38],
];

/**
 * A board of the match plan with our starters (docs/SQUAD_BASE.md §4): their shirt numbers and short names, never the
 * generic numbers of a formation. «Fasi di gioco»: full pitch, our line-up from the distinta in our half, the opponent
 * in a 4-4-2. «Palle inattive»: the attacking half, our ten outfield players around the box, eleven defending it.
 */
export function planBoard(options: {
  base: BoardDoc;
  system: string;
  slots: readonly string[];
  starters: ReadonlyMap<string, BoardStarter>;
  section: "play" | "setPieces";
}): BoardDoc {
  const { base, starters } = options;
  const spots = lineupSpots(options.system, options.slots);
  const label = (id: string) => {
    const s = starters.get(id);
    return { label: s?.number ?? "", ...(s?.name ? { labelBottom: s.name } : {}) };
  };
  if (options.section === "play") {
    const entities: Entity[] = [];
    const positions: Record<string, { x: number; y: number }> = {};
    spots.forEach((s, i) => {
      const id = `a${i + 1}`;
      entities.push({ id, kind: s.slot === "P" ? "goalkeeper" : "player", team: "A", ...label(s.playerId) });
      // The plan's pitch is vertical with our goal at the bottom; the board attacks to the right.
      positions[id] = { x: Math.round(s.y * 55 * 10) / 10, y: Math.round(s.x * 68 * 10) / 10 };
    });
    const withUs: BoardDoc = {
      ...base,
      entities,
      phases: base.phases.map((p, i) => (i === 0 ? { ...p, positions } : p)),
    };
    return applyFormation(withUs, "B", "4-4-2");
  }
  const pitch = { ...base.pitch, kind: "half" as const, w: 52.5, h: 68 };
  const outfield = spots.filter((s) => s.slot !== "P").sort((a, b) => b.y - a.y);
  const entities: Entity[] = [];
  const positions: Record<string, { x: number; y: number }> = {};
  outfield.slice(0, SET_PIECE_A.length).forEach((s, i) => {
    const id = `a${i + 1}`;
    entities.push({ id, kind: "player", team: "A", ...label(s.playerId) });
    positions[id] = { x: SET_PIECE_A[i]![0], y: SET_PIECE_A[i]![1] };
  });
  SET_PIECE_B.forEach(([x, y], i) => {
    const id = `b${i + 1}`;
    entities.push({ id, kind: i === 0 ? "goalkeeper" : "player", team: "B", label: String(i + 1) });
    positions[id] = { x, y };
  });
  return { ...base, pitch, entities, phases: base.phases.map((p, i) => (i === 0 ? { ...p, positions } : p)) };
}
