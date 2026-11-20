/**
 * Suspensions from cards (docs/SQUAD_BASE.md §3): match after match, every `yellowLimit` yellow cards summed
 * over the season give a suspension of one match, a red card gives `redMatches`. A suspension already
 * registered for that match is not proposed again. Two yellows in one match count as a red (sent off)
 * and are not added to the total, as in the usual amateur rules.
 */

export interface MatchCards {
  /** Match date "YYYY-MM-DD". */
  date: string;
  playerId: string;
  yellow: number;
  red: boolean;
}

export interface DisciplineRule {
  yellowLimit: number;
  redMatches: number;
}

export interface SuspensionDue {
  playerId: string;
  /** Date of the match that caused it. */
  afterMatch: string;
  reason: "yellows" | "red";
  matches: number;
  /** Yellow cards counted so far in the season (for «yellows»). */
  yellows: number;
}

export function suspensionsDue(
  cards: readonly MatchCards[],
  rule: DisciplineRule,
  registered: readonly { playerId: string; afterMatch: string }[] = [],
): SuspensionDue[] {
  const out: SuspensionDue[] = [];
  const totals = new Map<string, number>();
  for (const c of [...cards].sort((a, b) => a.date.localeCompare(b.date) || a.playerId.localeCompare(b.playerId))) {
    const sentOff = c.red || c.yellow >= 2;
    let due: SuspensionDue | null = null;
    if (sentOff)
      due = {
        playerId: c.playerId,
        afterMatch: c.date,
        reason: "red",
        matches: rule.redMatches,
        yellows: totals.get(c.playerId) ?? 0,
      };
    else if (c.yellow > 0) {
      const before = totals.get(c.playerId) ?? 0;
      const after = before + c.yellow;
      totals.set(c.playerId, after);
      if (Math.floor(after / rule.yellowLimit) > Math.floor(before / rule.yellowLimit))
        due = { playerId: c.playerId, afterMatch: c.date, reason: "yellows", matches: 1, yellows: after };
    }
    if (due && !registered.some((r) => r.playerId === due.playerId && r.afterMatch === due.afterMatch)) out.push(due);
  }
  return out;
}
