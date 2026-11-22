/**
 * Logic of the sign-in Faro (docs/BRAND.md §11), pure: the plan's arrows, the player nearest to the
 * light and his open passing lanes. Coordinates in metres, like the board.
 */
import type { BoardDoc } from "@trama/board-core";

export interface Pt {
  x: number;
  y: number;
}

export interface PlanArrow {
  kind: "pass" | "run";
  points: Pt[];
}

/**
 * The idea of the board: who runs where and where the ball goes, from the starting positions of
 * `loginAction`. Revealed by the light, one arrow at a time.
 */
export const PLAN: PlanArrow[] = [
  {
    kind: "run",
    points: [
      { x: 17, y: 24 },
      { x: 14, y: 16 },
    ],
  },
  {
    kind: "pass",
    points: [
      { x: 6, y: 33 },
      { x: 13.5, y: 17.5 },
    ],
  },
  {
    kind: "run",
    points: [
      { x: 30, y: 34 },
      { x: 28, y: 26 },
    ],
  },
  {
    kind: "pass",
    points: [
      { x: 15.5, y: 17 },
      { x: 26.5, y: 25.5 },
    ],
  },
  {
    kind: "pass",
    points: [
      { x: 29.5, y: 25 },
      { x: 50, y: 12 },
      { x: 70.5, y: 8.5 },
    ],
  },
  {
    kind: "run",
    points: [
      { x: 58, y: 9 },
      { x: 72, y: 8 },
      { x: 85, y: 11.5 },
    ],
  },
  {
    kind: "run",
    points: [
      { x: 70, y: 34 },
      { x: 86, y: 30 },
      { x: 95, y: 35.5 },
    ],
  },
  {
    kind: "pass",
    points: [
      { x: 86.5, y: 13 },
      { x: 94.5, y: 34.5 },
    ],
  },
];

/** Total length of a polyline, in metres. */
export const lengthOf = (pts: readonly Pt[]) =>
  pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - pts[i]!.x, p.y - pts[i]!.y), 0);

/** Distance from a point to the segment a–b. */
export function toSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Distance from a point to a polyline. */
export const toPolyline = (p: Pt, pts: readonly Pt[]) =>
  Math.min(...pts.slice(1).map((b, i) => toSegment(p, pts[i]!, b)));

export interface Placed extends Pt {
  id: string;
  team: string;
}

/** Players of the first phase (where everyone stands at the start). */
export function placedPlayers(doc: BoardDoc): Placed[] {
  const pos = doc.phases[0]!.positions;
  return doc.entities.flatMap((e) =>
    (e.kind === "player" || e.kind === "goalkeeper") && e.team && pos[e.id]
      ? [{ id: e.id, team: e.team, x: pos[e.id]!.x, y: pos[e.id]!.y }]
      : [],
  );
}

/** The player of `team` nearest to `p`, if within `reach` metres. */
export function nearest(players: readonly Placed[], p: Pt, team: string, reach: number): Placed | null {
  let best: Placed | null = null;
  let d = reach;
  for (const q of players) {
    if (q.team !== team) continue;
    const dq = Math.hypot(q.x - p.x, q.y - p.y);
    if (dq < d) {
      d = dq;
      best = q;
    }
  }
  return best;
}

/**
 * Open passing lanes of `from`: teammates within `range` metres with no opponent closer than
 * `clearance` metres to the line of the pass. Nearest first, at most `max`.
 */
export function passingLanes(
  players: readonly Placed[],
  from: Placed,
  { range = 32, clearance = 2.5, max = 4 } = {},
): Placed[] {
  const rivals = players.filter((q) => q.team !== from.team);
  return players
    .filter((q) => q.team === from.team && q.id !== from.id)
    .map((q) => ({ q, d: Math.hypot(q.x - from.x, q.y - from.y) }))
    .filter(({ q, d }) => d <= range && rivals.every((r) => toSegment(r, from, q) >= clearance))
    .sort((a, b) => a.d - b.d)
    .slice(0, max)
    .map(({ q }) => q);
}
