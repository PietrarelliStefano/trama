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
