/**
 * From the match to training (docs/MATCH_TRAIN_COLLEGAMENTO.md §5): per principle, the negative and positive
 * clips of the last analysed matches normalised to 90 analysed minutes, the «to train» flag and the trend match
 * by match. Pure: Trama Match sends the counts, Train reads them here.
 */

export interface AnalysedMatch {
  id: string;
  /** "YYYY-MM-DD". */
  playedOn: string;
  eventId: string | null;
  opponent: string;
  analyzedMinutes: number;
  /** ISO time of the sending: of two analyses of the same match the latest counts. */
  sentAt: string;
  findings: { principleId: string; outcome: "positive" | "negative" | "neutral"; clipCount: number }[];
}

export interface MatchThresholds {
  /** Negative clips per 90 minutes from which a principle is «to train» (when above the positive ones). */
  negPer90: number;
  /** Or when the last match is at least this many times the mean of the matches. */
  lastVsMean: number;
  /** Matches analysed for less than this are left out of the flag. */
  minMinutes: number;
}

export const MATCH_THRESHOLDS: MatchThresholds = { negPer90: 3, lastVsMean: 2, minMinutes: 30 };

export interface PrincipleSeen {
  principleId: string;
  negative: number;
  positive: number;
  neg90: number;
  pos90: number;
  toTrain: boolean;
  /** Negative clips per 90 minutes in the last match. */
  lastNeg90: number;
}

const key = (m: AnalysedMatch) => m.eventId ?? `${m.playedOn}|${m.opponent.trim().toLowerCase()}`;
const per90 = (clips: number, minutes: number) => (minutes > 0 ? (clips / minutes) * 90 : 0);
const round = (n: number) => Math.round(n * 10) / 10;

/** One analysis per match (the latest sent), most recent match first. */
export function latestPerMatch(analyses: readonly AnalysedMatch[]): AnalysedMatch[] {
  const by = new Map<string, AnalysedMatch>();
  for (const a of analyses) {
    const old = by.get(key(a));
    if (!old || a.sentAt > old.sentAt) by.set(key(a), a);
  }
  return [...by.values()].sort((a, b) => (a.playedOn < b.playedOn ? 1 : a.playedOn > b.playedOn ? -1 : 0));
}

const count = (m: AnalysedMatch, principleId: string, outcome: "positive" | "negative") =>
  m.findings.filter((f) => f.principleId === principleId && f.outcome === outcome).reduce((a, f) => a + f.clipCount, 0);

/** What was seen in the last `lastN` matches (1–6), by principle; the ones to train first. */
export function seenInMatches(
  analyses: readonly AnalysedMatch[],
  lastN = 3,
  thresholds: MatchThresholds = MATCH_THRESHOLDS,
): PrincipleSeen[] {
  const matches = latestPerMatch(analyses).slice(0, Math.min(6, Math.max(1, lastN)));
  const counted = matches.filter((m) => m.analyzedMinutes >= thresholds.minMinutes);
  const ids = new Set(matches.flatMap((m) => m.findings.map((f) => f.principleId)));
  const out: PrincipleSeen[] = [];
  for (const principleId of ids) {
    const negative = matches.reduce((a, m) => a + count(m, principleId, "negative"), 0);
    const positive = matches.reduce((a, m) => a + count(m, principleId, "positive"), 0);
    const minutes = counted.reduce((a, m) => a + m.analyzedMinutes, 0);
    const neg90 = per90(
      counted.reduce((a, m) => a + count(m, principleId, "negative"), 0),
      minutes,
    );
    const pos90 = per90(
      counted.reduce((a, m) => a + count(m, principleId, "positive"), 0),
      minutes,
    );
    const last = counted[0];
    const lastNeg90 = last ? per90(count(last, principleId, "negative"), last.analyzedMinutes) : 0;
    const mean = counted.length
      ? counted.reduce((a, m) => a + per90(count(m, principleId, "negative"), m.analyzedMinutes), 0) / counted.length
      : 0;
    const toTrain =
      (neg90 >= thresholds.negPer90 && neg90 > pos90) ||
      // The jump in the last match counts only with at least two clips, and more negative than positive ones.
      (counted.length > 1 &&
        !!last &&
        count(last, principleId, "negative") >= 2 &&
        count(last, principleId, "negative") > count(last, principleId, "positive") &&
        lastNeg90 >= thresholds.lastVsMean * mean);
    out.push({
      principleId,
      negative,
      positive,
      neg90: round(neg90),
      pos90: round(pos90),
      toTrain,
      lastNeg90: round(lastNeg90),
    });
  }
  return out.sort((a, b) => Number(b.toTrain) - Number(a.toTrain) || b.neg90 - a.neg90);
}

/** Principles with problems in the last analysed match (for the suggestions and the AI), worst first. */
export function matchProblems(
  analyses: readonly AnalysedMatch[],
  thresholds: MatchThresholds = MATCH_THRESHOLDS,
): string[] {
  const [last] = latestPerMatch(analyses);
  if (!last) return [];
  return seenInMatches([last], 1, thresholds)
    .filter((p) => p.negative > 0 && p.negative > p.positive)
    .sort((a, b) => b.negative - a.negative)
    .map((p) => p.principleId);
}

export interface TrendPoint {
  matchId: string;
  playedOn: string;
  opponent: string;
  neg90: number;
  pos90: number;
}

/** A principle match by match, oldest first (no cause and effect claimed: two series side by side). */
export function principleTrend(analyses: readonly AnalysedMatch[], principleId: string, lastN = 6): TrendPoint[] {
  return latestPerMatch(analyses)
    .slice(0, lastN)
    .reverse()
    .map((m) => ({
      matchId: m.id,
      playedOn: m.playedOn,
      opponent: m.opponent,
      neg90: round(per90(count(m, principleId, "negative"), m.analyzedMinutes)),
      pos90: round(per90(count(m, principleId, "positive"), m.analyzedMinutes)),
    }));
}
