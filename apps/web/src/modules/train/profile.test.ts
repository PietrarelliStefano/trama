import { describe, expect, it } from "vitest";
import { weekProfile } from "./profile";

const DAYS = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

describe("weekProfile", () => {
  it("planned for every day, done only up to today, MD labels and the match marked", () => {
    const days = weekProfile(
      [null, "MD+2", null, "MD-3", "MD-2", "MD-1", "MD"],
      [0, 412.4, 0, 600, 480, 300, 0],
      [0, 380.6, 0, 0, 0, 0, 0],
      "2026-11-23",
      "2026-11-25",
      DAYS,
    );
    expect(days.map((d) => d.label)).toEqual(["Lun", "MD+2", "Mer", "MD-3", "MD-2", "MD-1", "MD"]);
    expect(days[1]).toEqual({ label: "MD+2", planned: 412, real: 381 });
    expect(days[2]).toEqual({ label: "Mer", planned: 0, real: 0, today: true });
    expect(days[3]!.real).toBeNull();
    expect(days[6]).toMatchObject({ label: "MD", match: true, real: null });
  });
});
