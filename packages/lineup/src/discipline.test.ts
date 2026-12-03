import { describe, expect, it } from "vitest";
import { cautioned, suspensionsDue } from "./discipline";

const rule = { yellowLimit: 3, redMatches: 1 };

describe("suspensions from cards", () => {
  it("every n yellows one match, a red card its matches, two yellows in a match = sent off", () => {
    const cards = [
      { date: "2026-10-04", playerId: "a", yellow: 1, red: false },
      { date: "2026-10-11", playerId: "a", yellow: 1, red: false },
      { date: "2026-10-18", playerId: "a", yellow: 1, red: false },
      { date: "2026-10-18", playerId: "b", yellow: 0, red: true },
      { date: "2026-10-25", playerId: "c", yellow: 2, red: false },
      { date: "2026-11-01", playerId: "a", yellow: 1, red: false },
    ];
    expect(suspensionsDue(cards, rule)).toEqual([
      { playerId: "a", afterMatch: "2026-10-18", reason: "yellows", matches: 1, yellows: 3 },
      { playerId: "b", afterMatch: "2026-10-18", reason: "red", matches: 1, yellows: 0 },
      { playerId: "c", afterMatch: "2026-10-25", reason: "red", matches: 1, yellows: 0 },
    ]);
  });

  it("does not propose again what is registered", () => {
    const cards = [{ date: "2026-10-18", playerId: "b", yellow: 0, red: true }];
    expect(
      suspensionsDue(cards, { yellowLimit: 5, redMatches: 2 }, [{ playerId: "b", afterMatch: "2026-10-18" }]),
    ).toEqual([]);
    expect(suspensionsDue(cards, { yellowLimit: 5, redMatches: 2 })[0]!.matches).toBe(2);
  });
});

describe("players one yellow away (diffidati)", () => {
  it("counts the yellows as the suspensions do and flags limit − 1, 2·limit − 1…", () => {
    const cards = [
      { date: "2026-10-04", playerId: "a", yellow: 1, red: false },
      { date: "2026-10-11", playerId: "a", yellow: 1, red: false },
      { date: "2026-10-04", playerId: "b", yellow: 2, red: false },
      { date: "2026-10-11", playerId: "b", yellow: 1, red: false },
      { date: "2026-10-04", playerId: "c", yellow: 1, red: true },
      { date: "2026-10-11", playerId: "c", yellow: 1, red: false },
      ...[1, 2, 3, 4, 5].map((k) => ({ date: `2026-11-0${k}`, playerId: "d", yellow: 1, red: false })),
    ];
    expect(cautioned(cards, rule)).toEqual([
      { playerId: "a", yellows: 2 },
      { playerId: "d", yellows: 5 },
    ]);
    expect(cautioned(cards, { yellowLimit: 2, redMatches: 1 }).map((x) => x.playerId)).toEqual(["b", "c", "d"]);
  });
});
