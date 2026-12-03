import { describe, expect, it } from "vitest";
import { competitionsOf, seasonStats, type SeasonStatsInput } from "./seasonStats";

/**
 * The same fixture and the same expected numbers as `supabase/tests/zz_season_stats.sql` (comparison with the
 * database's `season_stats`): change both together.
 */
const ev = (id: string, kind: string, date: string, competition: string | null = null, gf?: number, ga?: number) => ({
  id,
  kind,
  date,
  competition,
  goalsFor: gf ?? null,
  goalsAgainst: ga ?? null,
});
const input: SeasonStatsInput = {
  from: "2026-07-01",
  to: "2027-06-30",
  competition: null,
  players: [{ id: "p1" }, { id: "p2" }, { id: "p3" }],
  events: [
    ev("tr0", "training", "2026-06-15"),
    ev("m0", "match", "2026-06-20", "Campionato", 5, 0),
    ev("tr1", "training", "2026-09-01"),
    ev("m1", "match", "2026-09-06", "Campionato", 2, 1),
    ev("tr2", "training", "2026-09-08"),
    ev("tr3", "training", "2026-09-10"),
    ev("m2", "match", "2026-09-13", "Coppa", 0, 0),
    ev("m3", "match", "2026-09-20", "Campionato ", 0, 2),
    ev("m4", "match", "2026-09-27", "Campionato"),
  ],
  attendance: [
    { eventId: "tr0", playerId: "p2", status: "present", minutes: null },
    { eventId: "m0", playerId: "p1", status: "present", minutes: 90 },
    { eventId: "tr1", playerId: "p1", status: "present", minutes: null },
    { eventId: "tr1", playerId: "p2", status: "absent", minutes: null },
    { eventId: "tr2", playerId: "p1", status: "late", minutes: null },
    { eventId: "tr2", playerId: "p2", status: "present", minutes: null },
    { eventId: "tr2", playerId: "p3", status: "present", minutes: null },
    { eventId: "m1", playerId: "p1", status: "present", minutes: 90 },
    { eventId: "m1", playerId: "p2", status: "present", minutes: 30 },
    { eventId: "m2", playerId: "p1", status: "present", minutes: 90 },
    { eventId: "m2", playerId: "p3", status: "present", minutes: 45 },
    { eventId: "m3", playerId: "p1", status: "present", minutes: 0 },
    { eventId: "m3", playerId: "p2", status: "present", minutes: 90 },
  ],
  callups: [
    { eventId: "m0", playerId: "p1", response: "yes" },
    { eventId: "m1", playerId: "p1", response: "yes" },
    { eventId: "m1", playerId: "p2", response: "maybe" },
    { eventId: "m1", playerId: "p3", response: "no" },
    { eventId: "m2", playerId: "p1", response: "yes" },
    { eventId: "m2", playerId: "p3", response: "yes" },
    { eventId: "m3", playerId: "p1", response: "pending" },
    { eventId: "m3", playerId: "p2", response: "yes" },
    { eventId: "m4", playerId: "p1", response: "yes" },
  ],
  lineups: [
    { eventId: "m1", slots: ["p1", ""] },
    { eventId: "m2", slots: ["p1", "p3"] },
    { eventId: "m3", slots: ["p2"] },
  ],
  figures: [
    { eventId: "m1", playerId: "p1", goals: 1, assists: 0, yellow: 1, red: false },
    { eventId: "m1", playerId: "p2", goals: 1, assists: 1, yellow: 2, red: false },
    { eventId: "m2", playerId: "p3", goals: 0, assists: 0, yellow: 1, red: true },
    { eventId: "m3", playerId: "p2", goals: 0, assists: 1, yellow: 0, red: false },
  ],
};

const row = (
  playerId: string,
  [called, played, starts, minutes, goals, assists, yellow, red]: number[],
  [trainings, present, pct]: [number, number, number | null],
) => ({ playerId, called, played, starts, minutes, goals, assists, yellow, red, trainings, present, pct });

describe("seasonStats (F3)", () => {
  it("all competitions: players and team, as the database", () => {
    const s = seasonStats(input);
    expect(s.players).toEqual([
      row("p1", [4, 2, 2, 180, 1, 0, 1, 0], [2, 2, 100]),
      row("p2", [2, 2, 1, 120, 1, 2, 2, 0], [2, 1, 50]),
      row("p3", [1, 1, 1, 45, 0, 0, 1, 1], [1, 1, 100]),
    ]);
    expect(s.team).toEqual({
      played: 3,
      won: 1,
      drawn: 1,
      lost: 1,
      goalsFor: 2,
      goalsAgainst: 3,
      points: 4,
      noResult: 1,
      results: [
        { eventId: "m1", date: "2026-09-06", goalsFor: 2, goalsAgainst: 1, total: 3 },
        { eventId: "m2", date: "2026-09-13", goalsFor: 0, goalsAgainst: 0, total: 4 },
        { eventId: "m3", date: "2026-09-20", goalsFor: 0, goalsAgainst: 2, total: 4 },
      ],
    });
  });

  it("one competition (spaces around the name do not matter); trainings stay the same", () => {
    const s = seasonStats({ ...input, competition: " Campionato" });
    expect(s.players).toEqual([
      row("p1", [3, 1, 1, 90, 1, 0, 1, 0], [2, 2, 100]),
      row("p2", [2, 2, 1, 120, 1, 2, 2, 0], [2, 1, 50]),
      row("p3", [0, 0, 0, 0, 0, 0, 0, 0], [1, 1, 100]),
    ]);
    expect({ ...s.team, results: s.team.results.map((r) => r.total) }).toEqual({
      played: 2,
      won: 1,
      drawn: 0,
      lost: 1,
      goalsFor: 2,
      goalsAgainst: 3,
      points: 3,
      noResult: 1,
      results: [3, 3],
    });
  });

  it("a player without attendance has no percentage; an empty period gives zeros", () => {
    const s = seasonStats({ ...input, players: [{ id: "p9" }], from: "2028-07-01", to: "2029-06-30" });
    expect(s.players).toEqual([row("p9", [0, 0, 0, 0, 0, 0, 0, 0], [0, 0, null])]);
    expect(s.team.played).toBe(0);
    expect(s.team.results).toEqual([]);
  });

  it("lists the competitions of the matches", () => {
    expect(competitionsOf(input.events)).toEqual(["Campionato", "Coppa"]);
  });
});
