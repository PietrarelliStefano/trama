import type { TeamTodo } from "@trama/core-data";
import { describe, expect, it, vi } from "vitest";

vi.mock("../store", () => ({ core: {} }));
const { todos, todoBoard } = await import("./today");

const base = {
  train: true,
  squad: true,
  nextMatch: null,
  lastMatch: null,
  emptySessionToday: null,
};

describe("what is open today", () => {
  it("the match first: call-ups, then line-up, then the plan, each opening its own step", () => {
    const match = { id: "m1", opponent: "Avversaria", called: 18, pending: 2, hasLineup: false, planReady: false };
    expect(todos({ ...base, nextMatch: match }).map((t) => [t.kind, t.count, t.href])).toEqual([
      ["callups", 2, "#/partite/partita/m1/convocazione"],
      ["lineup", undefined, "#/partite/partita/m1/distinta"],
    ]);
    expect(todos({ ...base, nextMatch: { ...match, pending: 0, hasLineup: true } }).map((t) => t.href)).toEqual([
      "#/partite/partita/m1/piano",
    ]);
    expect(todos({ ...base, nextMatch: { ...match, called: 0, pending: 0 } })[0]).toMatchObject({
      kind: "callups",
      count: 0,
    });
    expect(todos({ ...base, nextMatch: { ...match, pending: 0, hasLineup: true, planReady: true } })).toEqual([]);
  });

  it("training: today's empty session opens on «Modifica», the review opens its dialog", () => {
    const list = todos({
      ...base,
      emptySessionToday: { id: "s0", monday: "2026-11-23" },
      lastMatch: { id: "m0", monday: "2026-11-16", opponent: "Avversaria", reviewed: false },
    });
    expect(list.map((t) => [t.kind, t.href])).toEqual([
      ["session", "#/settimana/seduta/2026-11-23/s0/modifica"],
      ["review", "#/settimana/dopo-partita/2026-11-16"],
    ]);
    expect(todos({ ...base, lastMatch: { id: "m0", monday: "2026-11-16", opponent: "A", reviewed: true } })).toEqual(
      [],
    );
  });

  it("one item per thing: each match without a score, each session without attendance or RPE, each empty one", () => {
    const t = (id: string, title: string, attendance: number, missingRpe: number) => ({
      id,
      monday: "2026-11-16",
      date: "2026-11-2" + id.length,
      title,
      attendance,
      missingRpe,
    });
    const list = todos({
      ...base,
      pastTrainings: [
        t("c", "Velocità", 10, 2),
        t("b", "Durata", 0, 0),
        t("a", "Ripresa", 0, 0),
        t("z", "Recupero", 8, 3),
      ],
      matchesNoResult: [
        { id: "m2", opponent: "Seconda", date: "2026-11-22" },
        { id: "m1", opponent: "Prima", date: "2026-11-15" },
      ],
      emptyAhead: [{ id: "x", monday: "2026-11-23", date: "2026-11-25", title: "Forza" }],
    });
    expect(list.map((t) => [t.key, t.href])).toEqual([
      ["result:m2", "#/partite/partita/m2/risultato"],
      ["result:m1", "#/partite/partita/m1/risultato"],
      ["attendance:a", "#/settimana/seduta/2026-11-16/a/dopo"],
      ["attendance:b", "#/settimana/seduta/2026-11-16/b/dopo"],
      ["rpe:c", "#/settimana/seduta/2026-11-16/c/dopo"],
      ["rpe:z", "#/settimana/seduta/2026-11-16/z/dopo"],
      ["empty:x", "#/settimana/seduta/2026-11-23/x/modifica"],
    ]);
    expect(list.find((t) => t.key === "result:m1")).toMatchObject({ name: "Prima", date: "2026-11-15" });
  });

  it("only for the products the organisation has", () => {
    const match = { id: "m", opponent: "Avversaria", called: 0, pending: 0, hasLineup: false, planReady: false };
    const today = { id: "s", monday: "2026-11-23" };
    expect(todos({ ...base, squad: false, nextMatch: match, emptySessionToday: today }).map((t) => t.product)).toEqual([
      "train",
    ]);
    expect(
      todos({ ...base, train: false, nextMatch: match, emptySessionToday: today }).every((t) => t.product === "squad"),
    ).toBe(true);
  });
});

describe("«Da fare» managed by the staff", () => {
  const row = (x: Partial<TeamTodo>): TeamTodo => ({
    id: x.key ?? x.text ?? "r",
    teamId: "t",
    key: null,
    text: null,
    due: null,
    snoozedUntil: null,
    doneAt: null,
    updatedAt: "2026-11-20T10:00:00Z",
    ...x,
  });
  const items = todos({
    ...base,
    matchesNoResult: [
      { id: "m2", opponent: "Seconda", date: "2026-11-22" },
      { id: "m1", opponent: "Prima", date: "2026-11-15" },
    ],
    emptySessionToday: { id: "s0", monday: "2026-11-23" },
  });

  it("put off until a day, ignored: out of the list, back on the day", () => {
    const rows = [
      row({ key: "result:m1", doneAt: "2026-11-23T10:00:00Z" }),
      row({ key: "session:s0", snoozedUntil: "2026-11-25" }),
    ];
    const board = todoBoard(items, rows, "2026-11-24");
    expect(board.open.map((l) => ("auto" in l ? l.auto.key : l.task.text))).toEqual(["result:m2"]);
    expect(board.later.map((l) => ("auto" in l ? l.auto.key : l.task.text))).toEqual(["result:m1", "session:s0"]);
    expect(todoBoard(items, rows, "2026-11-25").open.map((l) => ("auto" in l ? l.auto.key : ""))).toEqual([
      "result:m2",
      "session:s0",
    ]);
  });

  it("written tasks: after the automatic items, by day; a later day waits, ticked ones go", () => {
    const rows = [
      row({ text: "Senza data" }),
      row({ text: "Scaduto", due: "2026-11-20" }),
      row({ text: "Più avanti", due: "2026-11-28" }),
      row({ text: "Fatto", doneAt: "2026-11-24T08:00:00Z" }),
      row({ text: "Rimandato", snoozedUntil: "2026-11-25" }),
    ];
    const board = todoBoard([], rows, "2026-11-24");
    expect(board.open.map((l) => ("task" in l ? l.task.text : ""))).toEqual(["Scaduto", "Senza data"]);
    expect(board.later.map((l) => ("task" in l ? l.task.text : ""))).toEqual(["Più avanti", "Rimandato"]);
  });
});
