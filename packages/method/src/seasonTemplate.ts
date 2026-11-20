/**
 * Season templates (docs/TRAIN_STAGIONE_E_GIOCATORI.md §2 F1): principles of the game model and cycles with
 * relative lengths, without dates or players, as a versioned JSON (`trama-season/1`). Importing on another
 * team recomputes the dates from the start of its season; principles with the same phase and name are reused.
 */
import { addDays, mondayOf } from "./md";
import { GAME_PHASES, type GamePhase } from "./season";

export interface SeasonTemplateV1 {
  schema: "trama-season/1";
  name: string;
  principles: { key: string; phase: GamePhase; name: string; description?: string; parent?: string }[];
  cycles: { name: string; weeks: number; goals?: string; principles: { key: string; weight: number }[] }[];
}

const weeksOf = (from: string, to: string) =>
  Math.max(1, Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000 / 7 + 1 / 7));

export function buildSeasonTemplate(
  name: string,
  principles: readonly {
    id: string;
    phase: GamePhase;
    name: string;
    description: string | null;
    parentId: string | null;
  }[],
  cycles: readonly {
    name: string;
    startsOn: string;
    endsOn: string;
    goals: string | null;
    principles: readonly { principleId: string; weight: number }[];
  }[],
): SeasonTemplateV1 {
  const key = new Map(principles.map((p, k) => [p.id, `p${k + 1}`]));
  return {
    schema: "trama-season/1",
    name,
    principles: principles.map((p) => ({
      key: key.get(p.id)!,
      phase: p.phase,
      name: p.name,
      ...(p.description ? { description: p.description } : {}),
      ...(p.parentId && key.has(p.parentId) ? { parent: key.get(p.parentId)! } : {}),
    })),
    cycles: cycles.map((c) => ({
      name: c.name,
      weeks: weeksOf(c.startsOn, c.endsOn),
      ...(c.goals ? { goals: c.goals } : {}),
      principles: c.principles
        .filter((x) => key.has(x.principleId))
        .map((x) => ({ key: key.get(x.principleId)!, weight: x.weight })),
    })),
  };
}

/** A template read from a file, or null if it is not one this code knows. */
export function readSeasonTemplate(raw: unknown): SeasonTemplateV1 | null {
  const t = raw as Partial<SeasonTemplateV1> | null;
  if (!t || t.schema !== "trama-season/1" || !Array.isArray(t.principles) || !Array.isArray(t.cycles)) return null;
  const okPrinciples = t.principles.every(
    (p) => typeof p.key === "string" && GAME_PHASES.includes(p.phase) && typeof p.name === "string" && p.name.trim(),
  );
  const okCycles = t.cycles.every(
    (c) =>
      typeof c.name === "string" &&
      Number.isInteger(c.weeks) &&
      c.weeks >= 1 &&
      c.weeks <= 52 &&
      Array.isArray(c.principles),
  );
  return okPrinciples && okCycles ? (t as SeasonTemplateV1) : null;
}

/** Cycles of the template laid from the first Monday on or after `start`, cut at `end`. */
export function templateCycles(t: SeasonTemplateV1, start: string, end: string) {
  let from = mondayOf(start) < start ? addDays(mondayOf(start), 7) : mondayOf(start);
  const out: {
    name: string;
    startsOn: string;
    endsOn: string;
    goals: string | null;
    principles: { key: string; weight: number }[];
  }[] = [];
  for (const c of t.cycles) {
    if (from > end) break;
    const to = addDays(from, c.weeks * 7 - 1);
    out.push({
      name: c.name,
      startsOn: from,
      endsOn: to > end ? end : to,
      goals: c.goals ?? null,
      principles: c.principles.slice(0, 6),
    });
    from = addDays(to, 1);
  }
  return out;
}
