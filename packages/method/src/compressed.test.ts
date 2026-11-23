import { describe, expect, it } from "vitest";
import {
  calendarWeekMd,
  compressedLoadCap,
  compressedType,
  mdFromMatches,
  overCompressedCap,
  plannedWeekMd,
  weekMatchDates,
} from "./compressed";
import { addDays, mdLabel } from "./md";

describe("MD days from the matches around (§5.4)", () => {
  it("one match a week gives the classic labels", () => {
    // Matches on Sundays 15 and 22 November 2026.
    const matches = ["2026-11-15", "2026-11-22"];
    const monday = "2026-11-16";
    const { md, compressed } = calendarWeekMd(monday, matches);
    expect(md).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => mdLabel(d, 6)));
    expect(compressed).toBe(false);
  });

  it("Saturday – Wednesday – Saturday is compressed and relabelled", () => {
    const matches = ["2026-11-14", "2026-11-18", "2026-11-21"];
    const { md, compressed } = calendarWeekMd("2026-11-16", matches);
    expect(md).toEqual(["MD+2", "MD-1", "MD", "MD+1", "MD-1", "MD", "MD+1"]);
    expect(compressed).toBe(true);
    expect(mdFromMatches("2026-11-16", [])).toBeNull();
    expect(mdFromMatches(addDays("2026-11-14", 3), ["2026-11-14"])).toBe("MD+3");
  });

  it("compressed model: no high-load types, cap on MD+1 and MD-1", () => {
    expect(["MD+1", "MD+2", "MD+3", "MD-3", "MD-2", "MD-1"].map((m) => compressedType(m as never))).toEqual([
      "MD+1",
      "MD-2",
      "MD-2",
      "MD-2",
      "MD-2",
      "MD-1",
    ]);
    expect(compressedLoadCap()).toBe(360); // MD-3: 8 × 90 / 2
    expect(overCompressedCap("MD-1", 5, 80)).toBe(true);
    expect(overCompressedCap("MD-1", 3, 55)).toBe(false);
    expect(overCompressedCap("MD-2", 8, 90)).toBe(false);
  });
});

describe("match day of the week (TrainMind's «Giorno partita»)", () => {
  const monday = "2026-11-30";
  it("the calendar wins, then the week's choice, then the team's day; a week of rest has none", () => {
    expect(weekMatchDates(monday, ["2026-12-05"], 6, 6)).toEqual(["2026-12-05"]);
    expect(weekMatchDates(monday, [], 4, 6)).toEqual(["2026-12-04"]);
    expect(weekMatchDates(monday, [], null, 6)).toEqual(["2026-12-06"]);
    expect(weekMatchDates(monday, [], "rest", 6)).toEqual([]);
    expect(weekMatchDates(monday, [], null, null)).toEqual([]);
  });

  it("a calendar match in the next week does not take the labels away from this one", () => {
    // Before: one match in the calendar (Saturday 12/12) and nothing else left this week without labels.
    const w = plannedWeekMd(monday, ["2026-12-12"], { previous: null, current: null, next: null }, 6);
    expect(w.md).toEqual(["MD+1", "MD+2", "MD+3", "MD-3", "MD-2", "MD-1", "MD"]);
    expect(w.matchDay).toBe(6);
  });

  it("a different day this week relabels the days; a week of rest keeps only the days after the last match", () => {
    const sat = plannedWeekMd(monday, [], { previous: null, current: 5, next: null }, 6);
    expect(sat.md[5]).toBe("MD");
    expect(sat.md[4]).toBe("MD-1");
    expect(sat.matchDay).toBe(5);
    const rest = plannedWeekMd(monday, [], { previous: null, current: "rest", next: null }, 6);
    expect(rest.matchDay).toBeNull();
    expect(rest.md.slice(0, 2)).toEqual(["MD+1", "MD+2"]);
    expect(rest.md.includes("MD")).toBe(false);
  });
});
