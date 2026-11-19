/** Sizes in metres shared by the scene and board-render. */
import type { BoardDoc } from "./types";

/**
 * Radius of a player's disc in metres, as board-render draws it (\`metrics\`): it grows with the
 * pitch (TrainMind's \`pr\`) and with \`playerSize\`; an entity's own \`size\` multiplies it.
 */
export function discRadius(doc: Pick<BoardDoc, "pitch" | "settings">): number {
  const base = Math.min(1.8, Math.max(0.6, Math.max(doc.pitch.w, doc.pitch.h) / 55));
  return base * { s: 0.8, m: 1, l: 1.2 }[doc.settings.playerSize];
}

/**
 * Distance of the ball from its carrier's centre, in disc radii (19/11/2026, replaces the 0.6 m of
 * §5.3): the ball leans on the disc's edge and never covers the shirt number, on any pitch.
 */
export const BALL_OFFSET_RADII = 1.25;
