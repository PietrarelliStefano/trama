import { describe, expect, it } from "vitest";
import { lineupSpots } from "./planLayout";

describe("starters on the plan's pitch", () => {
  it("places a 4-4-2 in rows from the goalkeeper to the strikers", () => {
    const slots = ["gk", "dc1", "dc2", "ter1", "ter2", "med1", "med2", "est1", "est2", "pun1", "pun2"];
    const spots = lineupSpots("1-4-4-2", slots);
    expect(spots).toHaveLength(11);
    const at = (id: string) => spots.find((s) => s.playerId === id)!;
    expect(at("gk")).toMatchObject({ x: 0.5, y: 0.06 });
    expect(at("pun1").y).toBeGreaterThan(at("med1").y);
    expect(at("est1").x).toBeLessThan(0.2);
    expect(at("est2").x).toBeGreaterThan(0.8);
    expect(at("dc1").x).toBeLessThan(at("dc2").x);
  });

  it("leaves empty places out", () => {
    expect(lineupSpots("1-4-3-3", ["gk", "", "", "", "", "", "", "", "", "", "f"]).map((s) => s.playerId)).toEqual([
      "gk",
      "f",
    ]);
  });
});
