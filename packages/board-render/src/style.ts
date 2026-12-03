/**
 * Look of the board. Colours and proportions follow TrainMind's `svgBoard`
 * (app/src/board.js), so converted exercises look the same (criterion 7 of §13).
 * They move to the shared `tokens` package when it exists.
 */
import type { BoardSettings, Pitch } from "@trama/board-core";
import { field, font, pitchObjects } from "@trama/tokens";

/** Numbers and labels on the pitch: Barlow Condensed (BRAND §4), condensed so numbers fit the discs. */
export const FONT_FAMILY = font.display;

/**
 * `checker`: the grass mown in both directions (§16.2), squares in two tones. `trama` (board/4, identity 3.0,
 * docs/BRAND.md §13): dark grass without stripes and thinner chalk lines (`lineWeight`, share of the base width).
 */
export const SURFACES: Record<
  Pitch["surface"],
  { base: string; stripe?: string; checker?: boolean; line: string; lineWeight?: number }
> = {
  grass: { base: field.grass, line: field.line },
  stripes: { base: field.grass, stripe: field.grassStripe, line: field.line },
  checker: { base: field.grass, stripe: field.grassChecker, checker: true, line: field.line },
  plain: { base: field.plain, line: field.linePlain },
  print: { base: field.paper, line: field.paperLine },
  trama: { base: field.trama.grass, line: field.trama.line, lineWeight: field.trama.lineWeight },
};

/** Colours of objects and effects on the pitch (from @trama/tokens, docs/BRAND.md). */
export const COLORS = {
  white: pitchObjects.white,
  goalkeeper: pitchObjects.goalkeeper,
  cone: pitchObjects.cone,
  coneBorder: pitchObjects.coneBorder,
  marker: pitchObjects.marker,
  pole: pitchObjects.pole,
  mannequin: pitchObjects.mannequin,
  equipment: pitchObjects.equipment,
  goalFill: pitchObjects.goalFill,
  ballBorder: pitchObjects.ballBorder,
  shadow: pitchObjects.shadow,
  press: pitchObjects.press,
  spotlight: pitchObjects.spotlight,
  textOutline: pitchObjects.textOutline,
} as const;

const SIZE_FACTOR: Record<BoardSettings["playerSize"], number> = { s: 0.8, m: 1, l: 1.2 };

export interface Metrics {
  /** Player radius, in metres (TrainMind's `pr`). */
  pr: number;
  /** Base line width, in metres. */
  lw: number;
  /** Margin around the pitch, in metres. */
  margin: number;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Sizes scale with the pitch, like TrainMind's `boardMetrics`, then with `playerSize`. */
export function metrics(pitch: Pick<Pitch, "w" | "h">, size: BoardSettings["playerSize"] = "m"): Metrics {
  const base = Math.min(1.8, Math.max(0.6, Math.max(pitch.w, pitch.h) / 55));
  const pr = base * SIZE_FACTOR[size];
  return {
    pr,
    lw: Math.round(Math.max(0.12, base * 0.14) * 100) / 100,
    margin: r1(Math.max(pitch.w, pitch.h) * 0.04 + 1.5),
  };
}
