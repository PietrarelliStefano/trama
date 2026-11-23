import type { Player } from "@trama/core-data";
import { describe, expect, it } from "vitest";
import { matchReport } from "./report";

const p = (id: string): Player => ({
  id,
  teamId: "t",
  firstName: null,
  lastName: `Giocatore ${id}`,
  number: null,
  positions: [],
  foot: null,
  birthYear: null,
  userId: null,
});
const players = ["a", "b", "c", "d", "e", "f"].map(p);
const att = (playerId: string, minutes: number | null) => ({
  eventId: "m",
  playerId,
  status: "present" as const,
  rpe: null,
  minutes,
});

describe("match report", () => {
  it("lists starters, then subs by minutes, the unused apart, with the totals", () => {
    const r = matchReport({
      players,
      lineup: { schema: "lineup/1", system: "1-4-3-3", slots: ["b", "a", ""], bench: ["c", "d", "e"] },
      attendance: [att("a", 90), att("b", 70), att("d", 20), att("c", 35)],
      figures: [
        { eventId: "m", playerId: "a", goals: 2, assists: 0, yellow: 1, red: false },
        { eventId: "m", playerId: "c", goals: 0, assists: 1, yellow: 0, red: false },
        { eventId: "m", playerId: "f", goals: 0, assists: 0, yellow: 0, red: true },
      ],
      called: ["a", "b", "c", "d", "e"],
    });
    expect(r.rows.map((x) => [x.player.id, x.started, x.minutes])).toEqual([
      ["b", true, 70],
      ["a", true, 90],
      ["c", false, 35],
      ["d", false, 20],
      ["f", false, null],
    ]);
    expect(r.unused.map((x) => x.id)).toEqual(["e"]);
    expect(r.totals).toEqual({ goals: 2, assists: 1, yellow: 1, red: 1, played: 5 });
  });

  it("works without a line-up, from the minutes only", () => {
    const r = matchReport({ players, lineup: null, attendance: [att("e", 60)], figures: [], called: [] });
    expect(r.rows.map((x) => x.player.id)).toEqual(["e"]);
    expect(r.unused).toEqual([]);
  });
});
