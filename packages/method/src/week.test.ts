/** The week from the calendar: MD days, session document, loads like TrainMind's. */
import { describe, expect, it } from "vitest";
import { templateSession } from "./session";
import {
  groupMembers,
  groupOfPlayer,
  mainOf,
  migrateSessionDoc,
  playerMinutes,
  readSessionDoc,
  sessionDoc,
  sessionDocOf,
  weekChange,
  weekLoads,
  weekMdLabels,
} from "./week";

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

  it("writes session/2 with the main group, and reads session/1 migrating it", () => {
    const s = templateSession(3, 6, { minutes: 90 });
    const doc = sessionDoc(s.exercises);
    expect(doc.schema).toBe("session/2");
    expect(mainOf(readSessionDoc(JSON.parse(JSON.stringify(doc)))!).items.map((e) => e.name)).toEqual(
      s.exercises.map((e) => e.name),
    );
    const team = { ids: ["a", "b"], sub: { A: ["a"], B: ["b"] }, goalkeepers: ["g"] };
    expect(readSessionDoc(JSON.parse(JSON.stringify(sessionDoc([], "", [team]))))!.teams).toEqual([team]);
    expect(sessionDoc([])).toEqual({
      schema: "session/2",
      groups: [{ id: "main", name: "Principale", kind: "main", playerIds: "rest", items: [] }],
    });
    expect(readSessionDoc(null)).toBeNull();
    expect(readSessionDoc({ schema: "session/3", groups: [] })).toBeNull();
    // Migration of version 1: one main group, exercises with ids, notes and teams kept.
    const v1 = { schema: "session/1", items: s.exercises.slice(0, 2), notes: "Campo B", teams: [team] };
    const v2 = readSessionDoc(JSON.parse(JSON.stringify(v1)))!;
    expect(v2.groups).toHaveLength(1);
    expect(mainOf(v2).items.map((e) => e.id)).toEqual(["e1", "e2"]);
    expect(v2.notes).toBe("Campo B");
    expect(migrateSessionDoc(v1 as never)).toEqual(v2);
  });

  it("groups (F7): players of each group, minutes of a player on their own group", () => {
    const ex = (name: string, minutes: number) => ({ ...templateSession(3, 6).exercises[0]!, name, minutes });
    const doc = sessionDocOf([
      { id: "main", name: "Principale", kind: "main", playerIds: "rest", items: [ex("A", 20), ex("B", 40)] },
      { id: "g1", name: "Recupero", kind: "recovery", playerIds: ["p2", "p9"], items: [ex("Bici", 25)] },
    ]);
    expect(doc.groups.flatMap((g) => g.items.map((e) => e.id))).toEqual(["e1", "e2", "e3"]);
    expect(groupMembers(doc, ["p1", "p2", "p3"])).toEqual(
      new Map([
        ["g1", ["p2"]],
        ["main", ["p1", "p3"]],
      ]),
    );
    expect(playerMinutes(doc, "p2")).toBe(25);
    // Timed in the field: the real length replaces the planned one.
    expect(playerMinutes(doc, "p1", new Map([["main:e2", 30 * 60]]))).toBe(50);
    expect(
      weekLoads([{ day: 1, kind: "training", minutes: 90, realMinutes: 60, plannedRpe: 6, rpes: [7] }]).realWeek.load,
    ).toBe(420);
    expect(playerMinutes(doc, "p1")).toBe(60);
    expect(groupOfPlayer(doc, "p3").id).toBe("main");
    // Ids are kept when the document is read again.
    expect(readSessionDoc(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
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

  it("counts the team's usual match day in the planned load when the match is not in the calendar", () => {
    const trainings = [{ day: 1, kind: "training" as const, minutes: 80, plannedRpe: 6, rpes: [] }];
    expect(weekLoads(trainings).planned).toEqual([0, 480, 0, 0, 0, 0, 0]);
    const withDay = weekLoads(trainings, 6);
    expect(withDay.planned).toEqual([0, 480, 0, 0, 0, 0, 855]);
    expect(withDay.real).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });
});
