/** A new, empty and valid board: full pitch, both teams, one phase. */
import { it } from "./it";
import type { BoardDoc } from "./types";

export interface CreateBoardOptions {
  id?: string;
  title?: string;
  /** Creation time, ISO 8601; defaults to now. */
  now?: string;
}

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
    schema: "board/2",
    id: options.id ?? randomId(),
    title: options.title ?? it.defaults.title,
    pitch: { kind: "full", w: 105, h: 68, surface: "grass", marks: "standard", view: "top" },
    teams: [
      { id: "A", name: it.defaults.teamA, primary: "#1d4ed8", secondary: "#1e3a8a", text: "#ffffff" },
      { id: "B", name: it.defaults.teamB, primary: "#dc2626", secondary: "#7f1d1d", text: "#ffffff" },
    ],
    entities: [],
    phases: [{ id: "f1", duration: 0, hold: DEFAULT_HOLD, positions: {}, annotations: [] }],
    settings: { playerSize: "m", showLabels: true, showTrails: false, aspect: "16:9" },
    meta: { createdAt: now, updatedAt: now, tags: [], locale: "it" },
  };
}
