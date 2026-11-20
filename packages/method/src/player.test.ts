import { describe, expect, it } from "vitest";
import { compareEvaluations, playerSummary } from "./player";

describe("season summary of a player (F8)", () => {
  it("counts attendance only where taken, matches, load per week, days unavailable, ratings", () => {
    const s = playerSummary({
      playerId: "p",
      from: "2026-11-02",
      to: "2026-11-15",
      trainings: [
        { id: "t1", date: "2026-11-03", minutes: 90 },
        { id: "t2", date: "2026-11-05", minutes: 80 },
        { id: "t3", date: "2026-11-10", minutes: 90 },
        { id: "t4", date: "2026-11-12", minutes: 90 }, // attendance not taken
      ],
      matches: [{ id: "m1", date: "2026-11-08", minutes: 95 }],
      attendance: [
        { eventId: "t1", playerId: "p", status: "present", rpe: 6, minutes: null },
        { eventId: "t2", playerId: "p", status: "late", rpe: 5, minutes: 70 },
        { eventId: "t3", playerId: "p", status: "injured", rpe: null, minutes: null },
        { eventId: "t3", playerId: "q", status: "present", rpe: 6, minutes: null },
        { eventId: "m1", playerId: "p", status: "present", rpe: 8, minutes: 75 },
      ],
      callups: [{ eventId: "m1", playerId: "p", response: "yes" }],
      lineups: [{ eventId: "m1", slots: ["x", "p"] }],
      figures: [{ eventId: "m1", playerId: "p", goals: 1, assists: 0, yellow: 1, red: false }],
      availability: [{ playerId: "p", status: "injured", fromDate: "2026-11-10", toDate: "2026-11-11" }],
      ratings: [
        { eventId: "t1", playerId: "p", value: 3 },
        { eventId: "t2", playerId: "p", value: 2 },
        { eventId: "t3", playerId: "q", value: 1 },
      ],
    });
    expect(s.trainings).toEqual({ taken: 3, present: 1, late: 1, absences: { injured: 1 }, pct: 67 });
    expect(s.matches).toEqual({
      called: 1,
      played: 1,
      starts: 1,
      minutes: 75,
      goals: 1,
      assists: 0,
      yellow: 1,
      red: 0,
    });
    // Week 2–8 Nov: 6×90 + 5×70 + 8×75 = 1490.
    expect(s.weeklyLoad).toEqual([
      { monday: "2026-11-02", load: 1490 },
      { monday: "2026-11-09", load: 0 },
    ]);
    expect(s.unavailableDays).toBe(2);
    expect(s.ratings).toEqual({
      count: 2,
      mean: 2.5,
      byValue: [0, 1, 1],
      trend: [{ monday: "2026-11-02", mean: 2.5 }],
    });
  });
});

describe("comparison of two evaluations (F4)", () => {
  it("criterion by criterion on the later form", () => {
    const criteria = [
      { id: "pass", label: "Passaggio", group: "technical" as const },
      { id: "press", label: "Pressione", group: "tactical" as const },
    ];
    expect(compareEvaluations({ scores: { pass: 3 } }, { scores: { pass: 4, press: 2 }, criteria })).toEqual([
      { id: "pass", label: "Passaggio", before: 3, after: 4, diff: 1 },
      { id: "press", label: "Pressione", before: null, after: 2, diff: null },
    ]);
  });
});
