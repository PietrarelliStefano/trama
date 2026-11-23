import { describe, expect, it, vi } from "vitest";

vi.mock("../store", () => ({ core: {} }));
const { todos } = await import("./today");

const base = {
  train: true,
  squad: true,
  nextMatch: null,
  lastTraining: null,
  lastMatch: null,
  emptySessionToday: false,
};

describe("what is open today", () => {
  it("the match first: call-ups, then line-up, then the plan", () => {
    const match = { opponent: "Avversaria", called: 18, pending: 2, hasLineup: false, planReady: false };
    expect(todos({ ...base, nextMatch: match }).map((t) => [t.kind, t.count])).toEqual([
      ["callups", 2],
      ["lineup", undefined],
    ]);
    expect(todos({ ...base, nextMatch: { ...match, pending: 0, hasLineup: true } }).map((t) => t.kind)).toEqual([
      "plan",
    ]);
    expect(todos({ ...base, nextMatch: { ...match, called: 0 } })[0]).toMatchObject({ kind: "callups", count: 0 });
    expect(todos({ ...base, nextMatch: { ...match, pending: 0, hasLineup: true, planReady: true } })).toEqual([]);
  });

  it("training: empty session today, missing RPE, match not reviewed", () => {
    expect(
      todos({
        ...base,
        emptySessionToday: true,
        lastTraining: { title: "Durata", missingRpe: 5 },
        lastMatch: { opponent: "Avversaria", reviewed: false },
      }).map((t) => t.kind),
    ).toEqual(["session", "rpe", "review"]);
    expect(
      todos({
        ...base,
        lastTraining: { title: "Durata", missingRpe: 0 },
        lastMatch: { opponent: "A", reviewed: true },
      }),
    ).toEqual([]);
  });

  it("the last days: sessions without attendance, missing RPE, matches without a score, empty sessions ahead", () => {
    const list = todos({
      ...base,
      lastTraining: { title: "Durata", missingRpe: 2 },
      pastTrainings: [
        { title: "Velocità", href: "#/settimana/seduta/2026-11-16/c", attendance: 10, missingRpe: 2 },
        { title: "Durata", href: "#/settimana/seduta/2026-11-16/b", attendance: 0, missingRpe: 0 },
        { title: "Ripresa", href: "#/settimana/seduta/2026-11-16/a", attendance: 0, missingRpe: 0 },
        { title: "Recupero", href: "#/settimana/seduta/2026-11-09/z", attendance: 8, missingRpe: 3 },
      ],
      matchesNoResult: [{ opponent: "Avversaria" }],
      emptyAhead: { count: 2, href: "#/settimana/seduta/2026-11-23/x" },
    });
    expect(list.map((t) => [t.kind, t.count, t.href])).toEqual([
      ["result", 1, "#/partite"],
      ["attendance", 2, "#/settimana/seduta/2026-11-16/a"],
      ["rpe", 5, "#/settimana/seduta/2026-11-16/c"],
      ["emptyWeek", 2, "#/settimana/seduta/2026-11-23/x"],
    ]);
  });

  it("only for the products the organisation has", () => {
    const match = { opponent: "Avversaria", called: 0, pending: 0, hasLineup: false, planReady: false };
    expect(todos({ ...base, squad: false, nextMatch: match, emptySessionToday: true }).map((t) => t.product)).toEqual([
      "train",
    ]);
    expect(
      todos({ ...base, train: false, nextMatch: match, emptySessionToday: true }).every((t) => t.product === "squad"),
    ).toBe(true);
  });
});
