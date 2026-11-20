import { describe, expect, it } from "vitest";
import { addDays } from "./md";
import { loadRatio, readiness, type WellnessEntry } from "./readiness";

const today = "2026-11-20";
const days = (n: number, v: Omit<WellnessEntry, "day">): WellnessEntry[] =>
  Array.from({ length: n }, (_, k) => ({ day: addDays(today, -k - 1), ...v }));
const calm = { sleep: 2, stress: 2, fatigue: 3, soreness: 3 };

describe("readiness (§5.2)", () => {
  it("grey without consent, without today's entry, with fewer than 7 entries", () => {
    expect(readiness({ today, consent: false, wellness: [] }).reasons[0]!.kind).toBe("noConsent");
    expect(readiness({ today, consent: true, wellness: days(10, calm) }).reasons[0]!.kind).toBe("noEntry");
    const few = readiness({ today, consent: true, wellness: [...days(3, calm), { day: today, ...calm }] });
    expect(few).toEqual({ color: "grey", reasons: [{ kind: "fewEntries", count: 4 }] });
  });

  it("green on an ordinary day, red when hooper jumps or one item is 6–7", () => {
    const base = days(20, calm);
    expect(readiness({ today, consent: true, wellness: [...base, { day: today, ...calm }] }).color).toBe("green");
    const worse = readiness({
      today,
      consent: true,
      wellness: [...base, { day: today, sleep: 4, stress: 4, fatigue: 4, soreness: 5 }],
    });
    expect(worse.color).toBe("red");
    expect(worse.reasons[0]).toMatchObject({ kind: "hooper", hooper: 17 });
    const sore = readiness({ today, consent: true, wellness: [...base, { day: today, ...calm, soreness: 6 }] });
    expect(sore.color).toBe("red");
    expect(sore.reasons).toContainEqual({ kind: "item", item: "soreness", value: 6 });
  });

  it("yellow when z is between 0.75 and 1.5 (sd at least 1)", () => {
    const base = days(20, calm); // hooper 10, sd 0 → divided by 1
    const r = readiness({ today, consent: true, wellness: [...base, { day: today, ...calm, fatigue: 4 }] });
    expect(r.color).toBe("yellow");
  });

  it("uses the 7-day load against the reference", () => {
    const w = [...days(20, calm), { day: today, ...calm }];
    expect(readiness({ today, consent: true, wellness: w, load7: 2000, reference: 1500 }).color).toBe("yellow");
    expect(readiness({ today, consent: true, wellness: w, load7: 2400, reference: 1500 }).color).toBe("red");
    expect(readiness({ today, consent: true, wellness: w, load7: 2400, reference: null }).color).toBe("green");
  });
});

describe("7-day load and reference (§5.1)", () => {
  it("sums today and the 6 days before; reference from days −35…−8 with at least 3 weeks", () => {
    const loads = [
      { day: today, load: 500 },
      { day: addDays(today, -6), load: 400 },
      { day: addDays(today, -7), load: 9999 }, // outside both windows
      { day: addDays(today, -8), load: 1200 },
      { day: addDays(today, -15), load: 1200 },
      { day: addDays(today, -22), load: 1200 },
    ];
    expect(loadRatio(loads, today)).toEqual({ load7: 900, reference: 900 });
    expect(loadRatio(loads.slice(0, 5), today).reference).toBeNull();
  });
});
