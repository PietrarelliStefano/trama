import { describe, expect, it } from "vitest";
import { latestPerMatch, matchProblems, principleTrend, seenInMatches, type AnalysedMatch } from "./matchLink";

const match = (
  id: string,
  playedOn: string,
  minutes: number,
  findings: [string, "positive" | "negative", number][],
  extra: Partial<AnalysedMatch> = {},
): AnalysedMatch => ({
  id,
  playedOn,
  eventId: null,
  opponent: `Avversaria ${id}`,
  analyzedMinutes: minutes,
  sentAt: `${playedOn}T20:00:00Z`,
  findings: findings.map(([principleId, outcome, clipCount]) => ({ principleId, outcome, clipCount })),
  ...extra,
});

describe("seen in the matches (§5.1, numbers worked by hand)", () => {
  // Three matches of 90', 90' and 45': riagg. negative 6 + 3 + 3 = 12 in 225' → 4.8 per 90'; positive 2 → 0.8.
  const three = [
    match("m3", "2026-11-14", 90, [
      ["riagg", "negative", 6],
      ["riagg", "positive", 1],
      ["ampiezza", "positive", 5],
      ["ampiezza", "negative", 1],
    ]),
    match("m2", "2026-11-07", 90, [
      ["riagg", "negative", 3],
      ["riagg", "positive", 1],
    ]),
    match("m1", "2026-10-31", 45, [["riagg", "negative", 3]]),
  ];

  it("normalises on the analysed minutes and flags what to train", () => {
    const seen = seenInMatches(three, 3);
    expect(seen[0]).toMatchObject({
      principleId: "riagg",
      negative: 12,
      positive: 2,
      neg90: 4.8,
      pos90: 0.8,
      toTrain: true,
    });
    expect(seen[1]).toMatchObject({ principleId: "ampiezza", neg90: 0.4, pos90: 2, toTrain: false });
  });

  it("flags a principle that doubled in the last match, even under the threshold", () => {
    const seen = seenInMatches(
      [
        match("b", "2026-11-14", 90, [["uscita", "negative", 2]]),
        match("a", "2026-11-07", 90, []),
        match("z", "2026-10-31", 90, []),
      ],
      3,
    );
    // Last 2 per 90', mean 0.67: at least double.
    expect(seen[0]).toMatchObject({ principleId: "uscita", neg90: 0.7, lastNeg90: 2, toTrain: true });
  });

  it("leaves out matches analysed for less than 30 minutes, and uses the latest analysis of a match", () => {
    const short = match("s", "2026-11-14", 20, [["riagg", "negative", 9]]);
    expect(seenInMatches([short], 1)[0]).toMatchObject({ negative: 9, neg90: 0, toTrain: false });
    const first = match("x1", "2026-11-14", 90, [["riagg", "negative", 9]], {
      eventId: "e1",
      sentAt: "2026-11-14T20:00:00Z",
    });
    const again = match("x2", "2026-11-14", 90, [["riagg", "negative", 1]], {
      eventId: "e1",
      sentAt: "2026-11-15T09:00:00Z",
    });
    expect(latestPerMatch([first, again]).map((m) => m.id)).toEqual(["x2"]);
  });

  it("gives the problems of the last match and the trend, oldest first", () => {
    expect(matchProblems(three)).toEqual(["riagg"]);
    expect(matchProblems([])).toEqual([]);
    expect(principleTrend(three, "riagg").map((p) => [p.playedOn, p.neg90, p.pos90])).toEqual([
      ["2026-10-31", 6, 0],
      ["2026-11-07", 3, 1],
      ["2026-11-14", 6, 1],
    ]);
  });
});
