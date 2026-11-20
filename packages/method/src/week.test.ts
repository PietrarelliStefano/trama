/** The week from the calendar: MD days, session document, loads like TrainMind's. */
import { describe, expect, it } from "vitest";
import { templateSession } from "./session";
import { readSessionDoc, sessionDoc, weekChange, weekLoads, weekMdLabels } from "./week";

describe("week of Train", () => {
  it("labels the days from the week's match, or from the team's usual match day", () => {
    expect(weekMdLabels([{ day: 5, kind: "match" }], 6)).toEqual([
      "MD+2",
      "MD+3",
      "MD-3",
      "MD-2",
      "MD-1",
      "MD",
      "MD+1",
    ]);
    expect(weekMdLabels([], 6)).toEqual(["MD+1", "MD+2", "MD+3", "MD-3", "MD-2", "MD-1", "MD"]);
    expect(weekMdLabels([], null)).toEqual([null, null, null, null, null, null, null]);
  });

  it("keeps the exercises of a template session in a session/1 document", () => {
    const s = templateSession(3, 6, { minutes: 90 });
    const doc = sessionDoc(s.exercises);
    expect(doc.schema).toBe("session/1");
    expect(readSessionDoc(JSON.parse(JSON.stringify(doc)))!.items.map((e) => e.name)).toEqual(
      s.exercises.map((e) => e.name),
    );
    expect(readSessionDoc({ schema: "session/2", groups: [] })).toBeNull();
    const team = { ids: ["a", "b"], sub: { A: ["a"], B: ["b"] }, goalkeepers: ["g"] };
    expect(readSessionDoc(JSON.parse(JSON.stringify(sessionDoc([], "", [team]))))!.teams).toEqual([team]);
    expect(sessionDoc([])).toEqual({ schema: "session/1", items: [] });
    expect(readSessionDoc(null)).toBeNull();
  });

  it("computes planned and real loads as TrainMind: session RPE × minutes, match 9 × 95 planned", () => {
    const loads = weekLoads([
      { day: 1, kind: "training", minutes: 80, plannedRpe: 6, rpes: [7, 7, 8, 6] },
      { day: 3, kind: "training", minutes: 90, plannedRpe: 8, rpes: [] },
      { day: 6, kind: "match", minutes: 95, plannedRpe: null, rpes: [8, 8] },
    ]);
    expect(loads.planned).toEqual([0, 480, 0, 720, 0, 0, 855]);
    expect(loads.real).toEqual([0, 560, 0, 0, 0, 0, 760]);
    expect(loads.plannedWeek.load).toBe(2055);
    expect(loads.realWeek.load).toBe(1320);
    expect(loads.plannedWeek.monotony).not.toBeNull();
    expect(weekChange(1320, 1200)).toBe(10);
    expect(weekChange(100, 0)).toBeNull();
  });
});
