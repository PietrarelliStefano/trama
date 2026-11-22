import { assertBoard } from "@trama/board-core";
import { describe, expect, it } from "vitest";
import { loginAction } from "./action";
import { lengthOf, nearest, passingLanes, placedPlayers, PLAN, toSegment } from "./faro";

const players = placedPlayers(assertBoard(loginAction()));

describe("sign-in Faro", () => {
  it("places the players of the first phase: 11 of ours, 8 opponents", () => {
    expect(players.filter((p) => p.team === "A")).toHaveLength(11);
    expect(players.filter((p) => p.team === "B")).toHaveLength(8);
  });

  it("measures segments and polylines", () => {
    expect(toSegment({ x: 0, y: 5 }, { x: -10, y: 0 }, { x: 10, y: 0 })).toBe(5);
    expect(toSegment({ x: 20, y: 0 }, { x: -10, y: 0 }, { x: 10, y: 0 })).toBe(10);
    expect(
      lengthOf([
        { x: 0, y: 0 },
        { x: 3, y: 4 },
        { x: 3, y: 10 },
      ]),
    ).toBe(11);
    expect(PLAN.every((a) => lengthOf(a.points) > 3)).toBe(true);
  });

  it("finds the nearest player of the team within reach, or nobody", () => {
    expect(nearest(players, { x: 31, y: 33 }, "A", 8)?.id).toBe("a6");
    expect(nearest(players, { x: 31, y: 33 }, "B", 8)?.id).toBe("b9");
    expect(nearest(players, { x: 100, y: 5 }, "A", 8)).toBeNull();
  });

  it("keeps only the lanes that no opponent cuts", () => {
    const six = players.find((p) => p.id === "a6")!;
    const lanes = passingLanes(players, six).map((p) => p.id);
    expect(lanes.length).toBeGreaterThan(0);
    // The 4 is behind the 9 who presses: that lane is cut.
    const nine = players.find((p) => p.id === "b9")!;
    const four = players.find((p) => p.id === "a4")!;
    expect(toSegment(nine, six, four) < 2.5).toBe(!lanes.includes("a4"));
    for (const id of lanes) {
      const mate = players.find((p) => p.id === id)!;
      expect(players.filter((p) => p.team === "B").every((r) => toSegment(r, six, mate) >= 2.5)).toBe(true);
    }
  });
});
