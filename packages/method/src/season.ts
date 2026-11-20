/**
 * Season, cycles and coverage of the principles (docs/TRAIN_STAGIONE_E_GIOCATORI.md §2 F1): which cycle a
 * week belongs to (the one holding its Monday), consecutive cycles for a season, and the minutes of
 * exercise per principle in a period. An exercise with more principles splits its minutes in equal parts.
 * Until exercises carry principle ids (F2: tags of the library), an exercise is matched to the game model
 * by its «Principio» text: each part (split on , ; / and «e») equal to a principle's name, or containing it.
 */
import { addDays, mondayOf } from "./md";

export const GAME_PHASES = ["possession", "non_possession", "transition_pos", "transition_neg", "set_pieces"] as const;
export type GamePhase = (typeof GAME_PHASES)[number];

export interface PrincipleRef {
  id: string;
  name: string;
  parentId: string | null;
}

export interface CycleRef {
  id: string;
  startsOn: string;
  endsOn: string;
}

/** The cycle holding the Monday of the week of `day`, or null. */
export function cycleOf<T extends CycleRef>(cycles: readonly T[], day: string): T | null {
  const monday = mondayOf(day);
  return cycles.find((c) => c.startsOn <= monday && monday <= c.endsOn) ?? null;
}

/** Season dates from a name like «2026/27»: 1 July to 30 June. */
export function seasonDates(name: string): { startsOn: string; endsOn: string } | null {
  const m = /^(\d{4})\/(\d{2})$/.exec(name.trim());
  if (!m) return null;
  const y = Number(m[1]);
  return { startsOn: `${y}-07-01`, endsOn: `${y + 1}-06-30` };
}

/**
 * Consecutive cycles of `weeks` weeks from the first Monday on or after `from` to `to`; the last one ends
 * on `to` (shorter if it must). Names «Ciclo 1», «Ciclo 2»… are for the caller to translate.
 */
export function proposeCycles(from: string, to: string, weeks: number): { startsOn: string; endsOn: string }[] {
  const out: { startsOn: string; endsOn: string }[] = [];
  let start = mondayOf(from) < from ? addDays(mondayOf(from), 7) : mondayOf(from);
  const step = Math.max(1, Math.round(weeks)) * 7;
  while (start <= to) {
    const end = addDays(start, step - 1);
    out.push({ startsOn: start, endsOn: end > to ? to : end });
    start = addDays(start, step);
  }
  return out;
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Principles an exercise works on: by ids when it has them, otherwise from its «Principio» text. */
export function principlesOf(
  e: { principle?: string; principleIds?: readonly string[] },
  principles: readonly PrincipleRef[],
): string[] {
  if (e.principleIds?.length) return [...new Set(e.principleIds)].filter((id) => principles.some((p) => p.id === id));
  const parts = (e.principle ?? "")
    .split(/[,;/]|\se\s/)
    .map(norm)
    .filter(Boolean);
  const found = new Set<string>();
  for (const part of parts) {
    // The most specific match: sub-principles before principles, longer names first.
    const hit = [...principles]
      .sort((a, b) => Number(!!b.parentId) - Number(!!a.parentId) || norm(b.name).length - norm(a.name).length)
      .find((p) => {
        const n = norm(p.name);
        return n.length > 2 && (part === n || part.includes(n));
      });
    if (hit) found.add(hit.id);
  }
  return [...found];
}

export interface CoverageRow {
  principleId: string;
  /** Minutes on the principle itself. */
  minutes: number;
  /** With its sub-principles (equal to `minutes` for a sub-principle). */
  total: number;
  /** Weight in the cycle (1–3), 0 if not highlighted. */
  weight: number;
}

/**
 * Minutes per principle of the exercises of a period, with the highlighted principles of the cycle; plus
 * the minutes no principle of the model matched.
 */
export function coverage(
  exercises: readonly { minutes: number; principle?: string; principleIds?: readonly string[] }[],
  principles: readonly PrincipleRef[],
  highlighted: readonly { principleId: string; weight: number }[] = [],
): { rows: CoverageRow[]; unmatched: number; total: number } {
  const own = new Map<string, number>(principles.map((p) => [p.id, 0]));
  let unmatched = 0;
  let total = 0;
  for (const e of exercises) {
    const m = Math.max(0, Number(e.minutes) || 0);
    total += m;
    const ids = principlesOf(e, principles);
    if (!ids.length) unmatched += m;
    for (const id of ids) own.set(id, (own.get(id) ?? 0) + m / ids.length);
  }
  const round = (x: number) => Math.round(x * 10) / 10;
  const rows = principles.map((p) => {
    const minutes = own.get(p.id) ?? 0;
    const children = p.parentId
      ? 0
      : principles.filter((c) => c.parentId === p.id).reduce((a, c) => a + (own.get(c.id) ?? 0), 0);
    return {
      principleId: p.id,
      minutes: round(minutes),
      total: round(minutes + children),
      weight: highlighted.find((h) => h.principleId === p.id)?.weight ?? 0,
    };
  });
  return { rows, unmatched: round(unmatched), total: round(total) };
}
