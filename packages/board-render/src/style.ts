/**
 * Look of the board. Colours and proportions follow TrainMind's `svgBoard`
 * (app/src/board.js), so converted exercises look the same (criterion 7 of §13).
 * They move to the shared `tokens` package when it exists.
 */
import type { BoardSettings, Pitch } from "@mind/board-core";

export const FONT_FAMILY = "'Barlow Condensed', 'Source Sans 3', Arial, sans-serif";

/** `checker`: the grass mown in both directions (§16.2), squares in two tones. */
export const SURFACES: Record<Pitch["surface"], { base: string; stripe?: string; checker?: boolean; line: string }> = {
  grass: { base: "#3D8A4B", line: "rgba(255,255,255,.88)" },
  stripes: { base: "#3D8A4B", stripe: "#44934F", line: "rgba(255,255,255,.88)" },
  checker: { base: "#3D8A4B", stripe: "#46964F", checker: true, line: "rgba(255,255,255,.88)" },
  plain: { base: "#26332B", line: "rgba(255,255,255,.8)" },
  print: { base: "#FFFFFF", line: "#1E1E1E" },
};

export const COLORS = {
  white: "#FFFFFF",
  goalkeeper: "#1E1E1E",
  cone: "#FF8A1F",
  coneBorder: "#7A3A00",
  marker: "#F2C230",
  pole: "#E4572E",
  mannequin: "#2B2B2B",
  equipment: "#FFFFFF",
  goalFill: "rgba(255,255,255,.35)",
  ballBorder: "#111111",
  shadow: "rgba(0,0,0,.35)",
  press: "#FF5A5A",
  spotlight: "rgba(0,0,0,.45)",
  textOutline: "rgba(0,0,0,.6)",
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
