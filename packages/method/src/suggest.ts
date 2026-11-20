/**
 * Suggested exercises for a session (docs/TRAIN_STAGIONE_E_GIOCATORI.md §2 F2, §5.3): deterministic, with
 * the reasons. Score per library exercise against the session and its group:
 * +3 × weight for each principle highlighted in the cycle, +1 for other principles of the model, +3 for a
 * principle with problems in the last match (Trama Match); +2 if the MD day is among its days, −2 if it has
 * days and this is not one; +2 if the players present are between its minimum and maximum, excluded if
 * fewer than the minimum; +1 for the age category; recovery groups only load 1; −2 if used in the last 2
 * weeks, −1 if already used this week; ties by name. Untagged exercises last, only to fill the list.
 * The SQL RPC `suggest_drills` must give the same order (comparison test, when it comes).
 */

export interface DrillTags {
  objective: "technical" | "tactical" | "physical" | "mixed" | null;
  loadLevel: number | null;
  playersMin: number | null;
  playersMax: number | null;
  /** MD offsets: −4 … −1, 0 = match day, +1 … +3. */
  mdDays: number[];
  categories: string[];
  principleIds: string[];
}

export interface SuggestDrill {
  id: string;
  name: string;
  tags: DrillTags | null;
}

export interface SuggestContext {
  /** MD offset of the session (MD−3 → −3), or null. */
  md: number | null;
  /** Players in the group. */
  present: number;
  cyclePrinciples: readonly { principleId: string; weight: number }[];
  /** All principles of the game model. */
  modelPrinciples: readonly string[];
  /** Principles with problems in the last match (Trama Match), when there is one. */
  matchProblems?: readonly string[];
  category?: string | null;
  recovery?: boolean;
  usedLastTwoWeeks?: readonly string[];
  usedThisWeek?: readonly string[];
}

export type SuggestReason =
  | { kind: "cycle"; principleId: string; weight: number }
  | { kind: "model"; principleId: string }
  | { kind: "match"; principleId: string }
  | { kind: "md"; fits: boolean }
  | { kind: "players"; present: number }
  | { kind: "category" }
  | { kind: "usedRecently" }
  | { kind: "usedThisWeek" }
  | { kind: "untagged" };

export interface Suggestion {
  id: string;
  score: number;
  reasons: SuggestReason[];
}

/** «MD-3» → −3, «MD+2» → 2, «MD» → 0. */
export function mdOffset(label: string | null | undefined): number | null {
  if (!label) return null;
  if (label === "MD") return 0;
  const m = /^MD([+-])(\d)$/.exec(label);
  return m ? (m[1] === "-" ? -1 : 1) * Number(m[2]) : null;
}

export function suggestDrills(drills: readonly SuggestDrill[], ctx: SuggestContext, limit = 8): Suggestion[] {
  const tagged: Suggestion[] = [];
  const untagged: Suggestion[] = [];
  const names = new Map(drills.map((d) => [d.id, d.name]));
  for (const d of drills) {
    const t = d.tags;
    if (!t) {
      untagged.push({ id: d.id, score: 0, reasons: [{ kind: "untagged" }] });
      continue;
    }
    if (t.playersMin !== null && ctx.present < t.playersMin) continue;
    if (ctx.recovery && t.loadLevel !== 1) continue;
    const reasons: SuggestReason[] = [];
    let score = 0;
    for (const id of t.principleIds) {
      const c = ctx.cyclePrinciples.find((x) => x.principleId === id);
      if (c) {
        score += 3 * c.weight;
        reasons.push({ kind: "cycle", principleId: id, weight: c.weight });
      } else if (ctx.modelPrinciples.includes(id)) {
        score += 1;
        reasons.push({ kind: "model", principleId: id });
      }
      if (ctx.matchProblems?.includes(id)) {
        score += 3;
        reasons.push({ kind: "match", principleId: id });
      }
    }
    if (ctx.md !== null && t.mdDays.length) {
      const fits = t.mdDays.includes(ctx.md);
      score += fits ? 2 : -2;
      reasons.push({ kind: "md", fits });
    }
    if (t.playersMin !== null || t.playersMax !== null) {
      if ((t.playersMin ?? 0) <= ctx.present && ctx.present <= (t.playersMax ?? Infinity)) {
        score += 2;
        reasons.push({ kind: "players", present: ctx.present });
      }
    }
    if (ctx.category && t.categories.includes(ctx.category)) {
      score += 1;
      reasons.push({ kind: "category" });
    }
    if (ctx.usedLastTwoWeeks?.includes(d.id)) {
      score -= 2;
      reasons.push({ kind: "usedRecently" });
    }
    if (ctx.usedThisWeek?.includes(d.id)) {
      score -= 1;
      reasons.push({ kind: "usedThisWeek" });
    }
    tagged.push({ id: d.id, score, reasons });
  }
  const byScore = (a: Suggestion, b: Suggestion) =>
    b.score - a.score || (names.get(a.id) ?? "").localeCompare(names.get(b.id) ?? "", "it");
  tagged.sort(byScore);
  untagged.sort(byScore);
  return [...tagged, ...untagged].slice(0, limit);
}
