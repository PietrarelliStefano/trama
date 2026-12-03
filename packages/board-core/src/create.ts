/** A new, empty and valid board: full Trama pitch, both teams, one phase. */
import { it } from "./it";
import { field, pitchObjects } from "@trama/tokens";
import type { BoardDoc, Pitch, Team } from "./types";

export interface CreateBoardOptions {
  id?: string;
  title?: string;
  /** Creation time, ISO 8601; defaults to now. */
  now?: string;
}

/** Default teams of the old surfaces (docs/BRAND.md §3, «erba»): A blue, B red, jollies yellow, never amber. */
export const DEFAULT_TEAMS: Record<Team["id"], Omit<Team, "id">> = {
  A: { name: it.defaults.teamA, primary: field.teamA, secondary: field.teamABorder, text: pitchObjects.white },
  B: { name: it.defaults.teamB, primary: field.teamB, secondary: field.teamBBorder, text: pitchObjects.white },
  N: { name: it.defaults.neutrals, primary: field.teamN, secondary: field.teamNBorder, text: pitchObjects.ink },
};

/**
 * Default teams of the Trama pitch (docs/BRAND.md §13): flat discs with a chalk ring, A light blue, B dark red,
 * jollies pale yellow, dark numbers; apart in grey too.
 */
export const TRAMA_TEAMS: Record<Team["id"], Omit<Team, "id">> = {
  A: { name: it.defaults.teamA, primary: field.trama.teamA, secondary: field.trama.ring, text: field.trama.teamAText },
  B: { name: it.defaults.teamB, primary: field.trama.teamB, secondary: field.trama.ring, text: field.trama.teamBText },
  N: {
    name: it.defaults.neutrals,
    primary: field.trama.teamN,
    secondary: field.trama.ring,
    text: field.trama.teamNText,
  },
};

/** Default colours of a team added to a board, matching its surface (old boards keep the old colours). */
export function defaultTeam(id: Team["id"], surface: Pitch["surface"]): Team {
  return { id, ...(surface === "trama" ? TRAMA_TEAMS : DEFAULT_TEAMS)[id] };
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
    schema: "board/4",
    id: options.id ?? randomId(),
    title: options.title ?? it.defaults.title,
    pitch: { kind: "full", w: 105, h: 68, surface: "trama", marks: "standard", view: "top" },
    teams: [defaultTeam("A", "trama"), defaultTeam("B", "trama")],
    entities: [],
    phases: [{ id: "f1", duration: 0, hold: DEFAULT_HOLD, positions: {}, annotations: [] }],
    settings: { playerSize: "m", showLabels: true, showTrails: false, aspect: "16:9" },
    meta: { createdAt: now, updatedAt: now, tags: [], locale: "it" },
  };
}
