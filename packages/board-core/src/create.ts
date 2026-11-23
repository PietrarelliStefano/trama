/** A new, empty and valid board: full pitch, both teams, one phase. */
import { it } from "./it";
import { field, pitchObjects } from "@trama/tokens";
import type { BoardDoc, Team } from "./types";

export interface CreateBoardOptions {
  id?: string;
  title?: string;
  /** Creation time, ISO 8601; defaults to now. */
  now?: string;
}

/** Default teams (docs/BRAND.md §3): A blue, B red, jollies yellow, never amber. */
export const DEFAULT_TEAMS: Record<Team["id"], Omit<Team, "id">> = {
  A: { name: it.defaults.teamA, primary: field.teamA, secondary: field.teamABorder, text: pitchObjects.white },
  B: { name: it.defaults.teamB, primary: field.teamB, secondary: field.teamBBorder, text: pitchObjects.white },
  N: { name: it.defaults.neutrals, primary: field.teamN, secondary: field.teamNBorder, text: pitchObjects.ink },
};

/** Hold of a phase when nobody sets it (§4.2). */
export const DEFAULT_HOLD = 0.6;

function randomId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createBoard(options: CreateBoardOptions = {}): BoardDoc {
  const now = options.now ?? new Date().toISOString();
  return {
    schema: "board/3",
    id: options.id ?? randomId(),
    title: options.title ?? it.defaults.title,
    pitch: { kind: "full", w: 105, h: 68, surface: "grass", marks: "standard", view: "top" },
    teams: [
      { id: "A", ...DEFAULT_TEAMS.A },
      { id: "B", ...DEFAULT_TEAMS.B },
    ],
    entities: [],
    phases: [{ id: "f1", duration: 0, hold: DEFAULT_HOLD, positions: {}, annotations: [] }],
    settings: { playerSize: "m", showLabels: true, showTrails: false, aspect: "16:9" },
    meta: { createdAt: now, updatedAt: now, tags: [], locale: "it" },
  };
}
