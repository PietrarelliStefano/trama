import { weekLoads } from "@trama/method";
import { describe, expect, it } from "vitest";
import type { ClubTeam } from "@trama/core-data";
import { mondaysBetween, romeDate, summarize } from "./summary";

const team = (events: ClubTeam["events"]): ClubTeam => ({
  teamId: "t",
  name: "Allievi",
  category: null,
  matchWeekday: 7,
  players: 20,
  evaluations: 3,
  events,
});

describe("vista della società", () => {
  it("settimane dal lunedì del primo giorno", () => {
    expect(mondaysBetween("2026-11-18", "2026-12-03")).toEqual(["2026-11-16", "2026-11-23", "2026-11-30"]);
  });

  it("giorno a Roma, anche a cavallo della mezzanotte", () => {
    expect(romeDate("2026-12-01T23:30:00Z")).toBe("2026-12-02");
  });

  it("presenze sugli allenamenti, carichi uguali a quelli della settimana della squadra", () => {
    const s = summarize(
      team([
        {
          kind: "training",
          startsAt: "2026-11-30T16:00:00Z",
          minutes: 90,
          plannedRpe: 5,
          rpes: [6, 4],
          present: 2,
          recorded: 4,
        },
        {
          kind: "training",
          startsAt: "2026-12-02T16:00:00Z",
          minutes: 60,
          plannedRpe: 3,
          rpes: [],
          present: 3,
          recorded: 4,
        },
        {
          kind: "match",
          startsAt: "2026-12-06T13:00:00Z",
          minutes: 90,
          plannedRpe: null,
          rpes: [8],
          present: 14,
          recorded: 14,
        },
      ]),
      ["2026-11-23", "2026-11-30"],
    );
    expect(s.attendance).toBe(63);
    expect(s.trainings).toBe(2);
    expect(s.matches).toBe(1);
    const same = weekLoads(
      [
        { day: 0, kind: "training", minutes: 90, plannedRpe: 5, rpes: [6, 4] },
        { day: 2, kind: "training", minutes: 60, plannedRpe: 3, rpes: [] },
        { day: 6, kind: "match", minutes: 90, plannedRpe: null, rpes: [8] },
      ],
      6,
    );
    expect(s.weeks[1]).toEqual({
      monday: "2026-11-30",
      planned: Math.round(same.plannedWeek.load),
      real: Math.round(same.realWeek.load),
    });
    // A week without events: the planned load still counts the usual match day (as on the team's week).
    const empty = weekLoads([], 6);
    expect(s.weeks[0]).toEqual({
      monday: "2026-11-23",
      planned: Math.round(empty.plannedWeek.load),
      real: Math.round(empty.realWeek.load),
    });
    expect(s.meanReal).toBe(Math.round(same.realWeek.load));
  });

  it("senza presenze registrate: nessuna percentuale", () => {
    expect(summarize(team([]), ["2026-11-30"]).attendance).toBeNull();
  });
});
