import { describe, expect, it } from "vitest";
import { outForMatchOn, outOn, recentlyBack, statusOn, unavailableOn } from "./availability";
import type { Availability } from "./types";

const rec = (r: Partial<Availability>): Availability => ({
  id: "r",
  playerId: "p",
  status: "absent",
  fromDate: "2026-11-16",
  toDate: null,
  matches: null,
  note: null,
  ...r,
});

describe("availability as in TrainMind", () => {
  it("an absence without end date holds only for its first training", () => {
    const absent = [rec({})];
    expect(statusOn(absent, "2026-11-16", [], ["2026-11-17", "2026-11-19"])).toBe("absent");
    expect(statusOn(absent, "2026-11-17", [], ["2026-11-17", "2026-11-19"])).toBe("absent");
    expect(statusOn(absent, "2026-11-18", [], ["2026-11-17", "2026-11-19"])).toBeNull();
    // Without the calendar: only its own day.
    expect(statusOn(absent, "2026-11-17")).toBeNull();
    // An injury without end date stays.
    expect(statusOn([rec({ status: "injured" })], "2026-12-30")).toBe("injured");
    const events = [{ kind: "training" as const, startsAt: "2026-11-18T18:00:00+01:00" }];
    expect(unavailableOn(absent, "2026-11-18", events).get("p")).toBe("absent");
    expect(unavailableOn(absent, "2026-11-19", events).size).toBe(0);
  });

  it("a doubtful player trains (limited), the others are out", () => {
    const list = [rec({ playerId: "a", status: "doubtful" }), rec({ playerId: "b", status: "injured" })];
    expect([...unavailableOn(list, "2026-11-16").keys()].sort()).toEqual(["a", "b"]);
    expect([...outOn(list, "2026-11-16").keys()]).toEqual(["b"]);
  });

  it("a player in the first team is out of the trainings, until the coach says otherwise, but plays", () => {
    const list = [
      rec({ playerId: "a", status: "first_team" }),
      rec({ playerId: "b", status: "doubtful" }),
      rec({ playerId: "c", status: "suspended" }),
    ];
    expect(statusOn([list[0]!], "2027-03-01")).toBe("first_team");
    expect([...outOn(list, "2026-11-20").keys()].sort()).toEqual(["a", "c"]);
    expect([...outForMatchOn(list, "2026-11-20").keys()]).toEqual(["c"]);
  });

  it("back from an injury in the last 14 days, unless out again", () => {
    const injury = rec({ status: "injured", fromDate: "2026-11-01", toDate: "2026-11-10" });
    expect(recentlyBack([injury], "2026-11-10").size).toBe(0);
    expect(recentlyBack([injury], "2026-11-11").get("p")).toBe("2026-11-11");
    expect(recentlyBack([injury], "2026-11-25").get("p")).toBe("2026-11-11");
    expect(recentlyBack([injury], "2026-11-26").size).toBe(0);
    expect(
      recentlyBack([injury, rec({ status: "suspended", fromDate: "2026-11-20", toDate: "2026-11-30" })], "2026-11-21")
        .size,
    ).toBe(0);
    expect(
      recentlyBack([rec({ status: "suspended", fromDate: "2026-11-01", toDate: "2026-11-10" })], "2026-11-12").size,
    ).toBe(0);
  });
});
