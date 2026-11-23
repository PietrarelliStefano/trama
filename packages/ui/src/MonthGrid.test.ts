import { describe, expect, it } from "vitest";
import { monthDays, shiftMonth } from "./MonthGrid";

describe("month grid", () => {
  it("shows whole weeks from Monday to Sunday", () => {
    const days = monthDays("2026-11"); // 1 November 2026 is a Sunday
    expect(days[0]).toBe("2026-10-26");
    expect(days[6]).toBe("2026-11-01");
    expect(days.at(-1)).toBe("2026-12-06");
    expect(days.length % 7).toBe(0);
  });

  it("moves across the year", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
});
