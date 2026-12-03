/**
 * Templates of spaces for exercises (docs/BOARDMIND_PROGETTAZIONE.md §7.3): rondo, possession with
 * jollies, small-sided games. They reuse TrainMind's drawing from the text of an exercise
 * (`autoSchema`, then `fromTrainMind`), so a template and the same exercise written in Train look
 * alike. Pure, no DOM.
 */
import { autoSchema, type ExerciseText } from "./autoSchema";
import { defaultTeam } from "./create";
import { it } from "./it";
import { fromTrainMind } from "./trainmind";
import type { BoardDoc, Team } from "./types";

/** The exercise text each template is drawn from (same words a coach writes in Train). */
const TEXTS = {
  rondo41: { name: "Rondo", space: "10x10", players: "4c1" },
  rondo52: { name: "Rondo", space: "12x12", players: "5c2" },
  possession: { name: "Possesso", space: "30x25", players: "4c4+3" },
  possessionWide: { name: "Possesso", space: "40x30", players: "6c6+2" },
  smallGoals: { name: "Partita a tema", space: "40x30", players: "5c5", description: "porticine" },
  goalkeepers: { name: "Partita a tema", space: "60x40", players: "6c6 portieri" },
} as const satisfies Record<string, ExerciseText>;

export type SpaceKey = keyof typeof TEXTS;
export const SPACE_KEYS = Object.keys(TEXTS) as SpaceKey[];

/** Name and short description shown in the editor. */
export function spaceLabel(key: SpaceKey): { name: string; detail: string } {
  return it.spaces[key];
}

/** A new board drawn from a template, with the template's name as title. */
export function spaceBoard(key: SpaceKey, options: { id?: string; now?: string } = {}): BoardDoc {
  const doc = fromTrainMind(autoSchema(TEXTS[key]), { ...options, title: it.spaces[key].name });
  // A template makes a new board: the Trama pitch, like createBoard (TrainMind imports keep their stripes).
  return withSuiteTeams({ ...doc, pitch: { ...doc.pitch, surface: "trama" } }, []);
}

/**
 * Puts a template on an existing board: pitch size, players, cones, goals and ball are replaced
 * and the board goes back to one phase; title, settings, surface and team colours stay.
 */
export function applySpace(doc: BoardDoc, key: SpaceKey): BoardDoc {
  const t = fromTrainMind(autoSchema(TEXTS[key]), { id: doc.id, now: doc.meta.updatedAt });
  const out: BoardDoc = {
    ...doc,
    pitch: { ...doc.pitch, kind: t.pitch.kind, w: t.pitch.w, h: t.pitch.h, marks: t.pitch.marks },
    entities: t.entities,
    phases: t.phases.map((ph, i) => (i === 0 ? { ...ph, hold: doc.phases[0]?.hold ?? ph.hold } : ph)),
  };
  return withSuiteTeams(out, doc.teams);
}

/** Keeps the board's own teams, adding the jollies (team N) when the template has them. */
function withSuiteTeams(doc: BoardDoc, own: Team[]): BoardDoc {
  const base: Team[] = (["A", "B"] as const).map(
    (id) => own.find((t) => t.id === id) ?? defaultTeam(id, doc.pitch.surface),
  );
  const needsN = doc.entities.some((e) => e.team === "N");
  if (needsN) base.push(own.find((t) => t.id === "N") ?? defaultTeam("N", doc.pitch.surface));
  return { ...doc, teams: base };
}
