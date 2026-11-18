/**
 * Timeline (docs/BOARDMIND_PROGETTAZIONE.md §5.1).
 * Phase 0 occupies only its hold; every phase i > 0 occupies `duration + hold`: first the movement
 * towards the phase, then the pause once reached.
 */
import type { BoardDoc } from "./types";

type Phases = Pick<BoardDoc, "phases">;

/** Seconds of movement of phase `i`: phase 0 has none, whatever its `duration` says. */
export const moveDuration = (doc: Phases, i: number): number => (i === 0 ? 0 : (doc.phases[i]?.duration ?? 0));

/** Total animation length in seconds. */
export function totalDuration(doc: Phases): number {
  let total = 0;
  for (let i = 0; i < doc.phases.length; i++) total += moveDuration(doc, i) + doc.phases[i]!.hold;
  return total;
}

/** Second at which phase `i` starts (its movement begins). */
export function phaseStart(doc: Phases, i: number): number {
  let t = 0;
  for (let k = 0; k < i && k < doc.phases.length; k++) t += moveDuration(doc, k) + doc.phases[k]!.hold;
  return t;
}

export interface TimelinePoint {
  /** `t` clamped to [0, total]. */
  t: number;
  /** Current phase. */
  index: number;
  /** Progress of the movement towards the current phase, 0–1 (1 during the hold). */
  p: number;
  /** Second at which the current phase starts. */
  start: number;
}

/**
 * Where `t` falls. A boundary belongs to the phase that starts there, with `p = 0`, which shows the
 * same positions the previous phase ended with: no jumps, except with `duration = 0` (a hard cut).
 */
export function locate(doc: Phases, t: number): TimelinePoint {
  const total = totalDuration(doc);
  const time = Number.isFinite(t) ? Math.min(Math.max(t, 0), total) : 0;
  let start = 0;
  const last = doc.phases.length - 1;
  for (let i = 0; i <= last; i++) {
    const move = moveDuration(doc, i);
    const end = start + move + doc.phases[i]!.hold;
    if (time < end || i === last) {
      const p = move > 0 ? Math.min(Math.max((time - start) / move, 0), 1) : 1;
      return { t: time, index: i, p, start };
    }
    start = end;
  }
  return { t: time, index: 0, p: 1, start: 0 };
}
