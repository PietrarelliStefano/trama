import { describe, expect, it } from "vitest";
import { demoTesters } from "./demo";
import {
  activated,
  fromMonday,
  funnel,
  heatLevels,
  nextStep,
  productOf,
  stepsDone,
  testerState,
  visits,
  watchList,
} from "./logic";

const now = new Date("2026-11-25T12:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();
const base = { status: "active" as const, joinedAt: daysAgo(30), lastSeen: daysAgo(1), activeDays: 0 };

describe("state of a tester (docs/BETA_ADMIN.md §6)", () => {
  it("new for the first 7 days, whatever they did", () => {
    expect(testerState({ ...base, joinedAt: daysAgo(6), lastSeen: null }, now)).toBe("new");
  });
  it("active with 3 active days in 14", () => {
    expect(testerState({ ...base, activeDays: 3 }, now)).toBe("active");
  });
  it("stopped after 10 days without use, or never used", () => {
    expect(testerState({ ...base, lastSeen: daysAgo(10) }, now)).toBe("stopped");
    expect(testerState({ ...base, lastSeen: null }, now)).toBe("stopped");
  });
  it("declining in between", () => {
    expect(testerState({ ...base, activeDays: 2, lastSeen: daysAgo(4) }, now)).toBe("declining");
  });
  it("paused and left as the admin set them", () => {
    expect(testerState({ ...base, status: "left", activeDays: 9 }, now)).toBe("left");
    expect(testerState({ ...base, status: "paused" }, now)).toBe("paused");
  });
});

describe("steps", () => {
  const steps = {
    entered: "x",
    teamReady: "x",
    firstSession: null,
    firstBoard: "x",
    weekPlanned: null,
    onField: null,
    habitual: null,
  };
  it("counts the steps reached and finds where the tester stopped", () => {
    expect(stepsDone(steps)).toBe(3);
    expect(nextStep(steps)).toBe("firstSession");
    expect(activated(steps)).toBe(false);
  });
});

describe("«Da guardare»", () => {
  it("stopped first (longest silence first, never used at the top), then declining, then errors", () => {
    const list = watchList(demoTesters(), 3, new Date());
    expect(list.map((w) => w.kind)).toEqual(["stopped", "stopped", "declining", "declining", "errors"]);
    expect(list[0]!.name).toBe("Nicola T.");
    expect(list[0]!.days).toBeNull();
    expect(list[1]!.name).toBe("Paolo G.");
  });
  it("no errors, no line for them", () => {
    expect(watchList([], 0, now)).toEqual([]);
  });
});

describe("visits", () => {
  it("groups by visit, newest visit first, events in order, with the length in minutes", () => {
    const e = (at: string, session: string, name = "session.saved") => ({
      at,
      name,
      props: {},
      route: null,
      device: "phone" as const,
      session,
    });
    const v = visits([
      e("2026-11-25T18:20:00Z", "b"),
      e("2026-11-25T18:01:00Z", "b", "app.open"),
      e("2026-11-24T21:00:00Z", "a"),
    ]);
    expect(v.map((x) => x.session)).toEqual(["b", "a"]);
    expect(v[0]!.events[0]!.name).toBe("app.open");
    expect(v[0]!.minutes).toBe(19);
    expect(v[1]!.minutes).toBe(1);
  });
});

describe("small helpers", () => {
  it("names the product of an event", () => {
    expect(productOf("attendance.saved")).toBe("train");
    expect(productOf("board.exported")).toBe("board");
    expect(productOf("lineup.saved")).toBe("squad");
    expect(productOf("ai.used")).toBe("ai");
    expect(productOf("app.open")).toBe("other");
  });
  it("heat levels go from 0 to 4 by share of the busiest day", () => {
    expect(heatLevels([0, 1, 5, 10])).toEqual([0, 1, 2, 4]);
    expect(heatLevels([0, 0])).toEqual([0, 0]);
  });
  it("the heat map starts on a Monday", () => {
    // 2026-11-23 is a Monday.
    expect(fromMonday([{ day: "2026-11-21" }, { day: "2026-11-22" }, { day: "2026-11-23" }])).toEqual([
      { day: "2026-11-23" },
    ]);
  });
});

describe("funnel (§7.5)", () => {
  const at = (d: number) => new Date(Date.UTC(2026, 10, d)).toISOString();
  const s = (dates: (number | null)[]) => ({
    steps: {
      entered: dates[0] === null || dates[0] === undefined ? null : at(dates[0]),
      teamReady: dates[1] === null || dates[1] === undefined ? null : at(dates[1]),
      firstSession: dates[2] === null || dates[2] === undefined ? null : at(dates[2]),
      firstBoard: null,
      weekPlanned: null,
      onField: null,
      habitual: null,
    },
  });
  it("counts who reached each step and the median days from the one before", () => {
    const f = funnel([s([1, 2, 5]), s([1, 4, null]), s([1, null, null])]);
    expect(f.map((x) => x.reached)).toEqual([3, 2, 1, 0, 0, 0, 0]);
    expect(f[0]!.medianDays).toBeNull();
    expect(f[1]!.medianDays).toBe(2);
    expect(f[2]!.medianDays).toBe(3);
    expect(f[3]!.medianDays).toBeNull();
  });
});
