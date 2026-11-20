import { describe, expect, it } from "vitest";
import { coverage, cycleOf, principlesOf, proposeCycles, seasonDates } from "./season";

const P = [
  { id: "p1", name: "Costruzione dal basso", parentId: null },
  { id: "p1a", name: "Terzo uomo", parentId: "p1" },
  { id: "p2", name: "Riaggressione", parentId: null },
  { id: "p3", name: "Pressione alta", parentId: null },
];

describe("season and cycles", () => {
  it("season dates from its name, cycles of n weeks from a Monday", () => {
    expect(seasonDates("2026/27")).toEqual({ startsOn: "2026-07-01", endsOn: "2027-06-30" });
    expect(seasonDates("2026")).toBeNull();
    const c = proposeCycles("2026-07-01", "2026-08-31", 4);
    expect(c).toEqual([
      { startsOn: "2026-07-06", endsOn: "2026-08-02" },
      { startsOn: "2026-08-03", endsOn: "2026-08-30" },
      { startsOn: "2026-08-31", endsOn: "2026-08-31" },
    ]);
  });

  it("a week belongs to the cycle holding its Monday", () => {
    const cycles = [
      { id: "a", startsOn: "2026-11-02", endsOn: "2026-11-29" },
      { id: "b", startsOn: "2026-11-30", endsOn: "2026-12-27" },
    ];
    expect(cycleOf(cycles, "2026-11-29")?.id).toBe("a"); // Sunday: its Monday is the 23rd
    expect(cycleOf(cycles, "2026-12-01")?.id).toBe("b");
    expect(cycleOf(cycles, "2027-01-04")).toBeNull();
  });
});

describe("coverage of the principles", () => {
  it("matches the «Principio» text to the model, the most specific first", () => {
    expect(principlesOf({ principle: "Riaggressione immediata dopo la perdita" }, P)).toEqual(["p2"]);
    expect(principlesOf({ principle: "Costruzione dal basso, terzo uomo" }, P)).toEqual(["p1", "p1a"]);
    expect(principlesOf({ principle: "Terzo uomo in costruzione dal basso" }, P)).toEqual(["p1a"]);
    expect(principlesOf({ principle: "Tiro in porta" }, P)).toEqual([]);
    expect(principlesOf({ principle: "x", principleIds: ["p3", "zz"] }, P)).toEqual(["p3"]);
  });

  it("splits minutes in equal parts and sums sub-principles into the principle", () => {
    const r = coverage(
      [
        { minutes: 20, principle: "Costruzione dal basso, Riaggressione" },
        { minutes: 15, principle: "Terzo uomo" },
        { minutes: 10, principle: "Tiro" },
      ],
      P,
      [{ principleId: "p2", weight: 3 }],
    );
    expect(r.total).toBe(45);
    expect(r.unmatched).toBe(10);
    expect(r.rows.find((x) => x.principleId === "p1")).toEqual({
      principleId: "p1",
      minutes: 10,
      total: 25,
      weight: 0,
    });
    expect(r.rows.find((x) => x.principleId === "p2")).toEqual({
      principleId: "p2",
      minutes: 10,
      total: 10,
      weight: 3,
    });
    expect(r.rows.find((x) => x.principleId === "p1a")!.total).toBe(15);
  });
});
