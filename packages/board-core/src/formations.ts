/**
 * Starting formations (docs/BOARDMIND_PROGETTAZIONE.md §7.3): placed in metres for team A on a
 * 105×68 pitch, attacking +x and staying in its own half; team B is the same shape turned by
 * 180° (x → w − x, y → h − y), so the two teams face each other. Other pitch sizes scale.
 * Facing +x, a player's right is +y (y grows downwards): right-backs have a large y.
 */
import { createBoard } from "./create";
import { nextId, positionAt } from "./ops";
import { discRadius } from "./size";
import type { Vec } from "./geometry";
import type { BoardDoc, Entity, TeamId } from "./types";

/** [shirt number, x, y] on the reference 105×68 pitch. */
type Slot = readonly [label: string, x: number, y: number];

const GK: Slot = ["1", 4, 34];
const BACK4: Slot[] = [
  ["2", 16, 58],
  ["5", 14, 42],
  ["6", 14, 26],
  ["3", 16, 10],
];
const BACK3: Slot[] = [
  ["5", 15, 48],
  ["4", 14, 34],
  ["6", 15, 20],
];
const BACK5: Slot[] = [
  ["2", 20, 62],
  ["5", 15, 46],
  ["4", 14, 34],
  ["6", 15, 22],
  ["3", 20, 6],
];

export const FORMATIONS = {
  "4-4-2": [GK, ...BACK4, ["7", 30, 60], ["4", 28, 41], ["8", 28, 27], ["11", 30, 8], ["9", 44, 40], ["10", 44, 28]],
  "4-3-3": [GK, ...BACK4, ["4", 26, 34], ["8", 32, 22], ["10", 32, 46], ["7", 44, 59], ["9", 47, 34], ["11", 44, 9]],
  "4-2-3-1": [GK, ...BACK4, ["4", 25, 41], ["8", 25, 27], ["7", 38, 58], ["10", 37, 34], ["11", 38, 10], ["9", 47, 34]],
  "3-5-2": [
    GK,
    ...BACK3,
    ["2", 31, 62],
    ["8", 27, 44],
    ["10", 30, 34],
    ["7", 27, 24],
    ["3", 31, 6],
    ["9", 45, 40],
    ["11", 45, 28],
  ],
  "3-4-3": [
    GK,
    ...BACK3,
    ["2", 30, 61],
    ["8", 28, 41],
    ["10", 28, 27],
    ["3", 30, 7],
    ["7", 43, 57],
    ["9", 47, 34],
    ["11", 43, 11],
  ],
  "4-3-1-2": [GK, ...BACK4, ["4", 25, 34], ["8", 29, 47], ["7", 29, 21], ["10", 37, 34], ["9", 46, 40], ["11", 46, 28]],
  "5-3-2": [GK, ...BACK5, ["8", 29, 46], ["10", 27, 34], ["7", 29, 22], ["9", 44, 40], ["11", 44, 28]],
  "4-1-4-1": [GK, ...BACK4, ["4", 23, 34], ["7", 34, 59], ["8", 33, 42], ["10", 33, 26], ["11", 34, 9], ["9", 47, 34]],
  "3-4-2-1": [
    GK,
    ...BACK3,
    ["2", 30, 61],
    ["8", 27, 41],
    ["7", 27, 27],
    ["3", 30, 7],
    ["10", 38, 44],
    ["11", 38, 24],
    ["9", 47, 34],
  ],
  "4-4-1-1": [GK, ...BACK4, ["7", 30, 60], ["4", 27, 41], ["8", 27, 27], ["11", 30, 8], ["10", 38, 34], ["9", 46, 34]],
} as const satisfies Record<string, readonly Slot[]>;

export type FormationKey = keyof typeof FORMATIONS;
export const FORMATION_KEYS = Object.keys(FORMATIONS) as FormationKey[];

/** Positions of a formation for one team on the given pitch, in metres. */
export function formationPositions(
  key: FormationKey,
  team: Exclude<TeamId, "N">,
  pitch: { w: number; h: number },
): Array<{ label: string; goalkeeper: boolean; x: number; y: number }> {
  const sx = pitch.w / 105;
  const sy = pitch.h / 68;
  return FORMATIONS[key].map(([label, x, y], i) => {
    const ax = x * sx;
    const ay = y * sy;
    return {
      label,
      goalkeeper: i === 0,
      x: team === "A" ? ax : pitch.w - ax,
      y: team === "A" ? ay : pitch.h - ay,
    };
  });
}

/**
 * Places a formation in phase `phaseIndex`. Players of that team with the same shirt number are
 * moved (their identity, and so the animation, is kept); missing ones are created.
 */
export function applyFormation(doc: BoardDoc, team: Exclude<TeamId, "N">, key: FormationKey, phaseIndex = 0): BoardDoc {
  const slots = formationPositions(key, team, doc.pitch);
  const entities: Entity[] = [...doc.entities];
  const positions = { ...doc.phases[phaseIndex]!.positions };
  let draft: BoardDoc = { ...doc, entities };
  // Players of the other teams already on the pitch in that phase: the new formation keeps clear.
  const others = doc.entities
    .filter((x) => (x.kind === "player" || x.kind === "goalkeeper") && x.team !== team)
    .map((x) => positionAt(doc, x.id, phaseIndex))
    .filter((p): p is NonNullable<typeof p> => p !== undefined);
  const minDist = discRadius(doc) * CLEARANCE;
  for (const slot of slots) {
    const kind = slot.goalkeeper ? "goalkeeper" : "player";
    let e = entities.find(
      (x) => x.team === team && x.label === slot.label && (x.kind === "player" || x.kind === "goalkeeper"),
    );
    if (!e) {
      const preferred = `${team.toLowerCase()}${slot.label}`;
      const id = draft.entities.some((x) => x.id === preferred) ? nextId(draft, team.toLowerCase()) : preferred;
      e = { id, kind, team, label: slot.label };
      entities.push(e);
      draft = { ...draft, entities };
    }
    const at = keepClear({ x: slot.x, y: slot.y }, others, minDist, doc.pitch, team);
    positions[e.id] = { x: Math.round(at.x * 10) / 10, y: Math.round(at.y * 10) / 10 };
  }
  const phases = doc.phases.map((ph, i) => (i === phaseIndex ? { ...ph, positions } : ph));
  return { ...draft, entities, phases };
}

export { discRadius };

/** Minimum distance between the centres of two opposing players, in disc radii (19/11/2026). */
export const CLEARANCE = 2.5;

/** Moves `p` away from the players in `others` that are closer than `min`, staying on the pitch. */
function keepClear(p: Vec, others: readonly Vec[], min: number, pitch: { w: number; h: number }, team: "A" | "B"): Vec {
  let at = { ...p };
  for (let pass = 0; pass < 12; pass++) {
    let moved = false;
    for (const o of others) {
      const dx = at.x - o.x;
      const dy = at.y - o.y;
      const d = Math.hypot(dx, dy);
      if (d >= min - 1e-9) continue;
      // Straight away from the opponent; exactly on top of each other: sideways.
      const ux = d > 1e-6 ? dx / d : 0;
      const uy = d > 1e-6 ? dy / d : team === "A" ? -1 : 1;
      at = { x: at.x + ux * (min - d + 0.05), y: at.y + uy * (min - d + 0.05) };
      at = { x: Math.min(pitch.w, Math.max(0, at.x)), y: Math.min(pitch.h, Math.max(0, at.y)) };
      moved = true;
    }
    if (!moved) break;
  }
  return at;
}

/** Criterion 1 of §13 in one call: a full-pitch board with two formations facing each other. */
export function boardWithFormations(
  a: FormationKey,
  b: FormationKey,
  options: Parameters<typeof createBoard>[0] = {},
): BoardDoc {
  return applyFormation(applyFormation(createBoard(options), "A", a), "B", b);
}
