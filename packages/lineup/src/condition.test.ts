import { describe, expect, it } from "vitest";
import { lineupPlayer } from "./positions";
import { conditionFactor, proposeFormation } from "./teams";

describe("line-up with the players' condition", () => {
  it("weighs readiness, a limit and the trainings of the week, with the reasons", () => {
    expect(conditionFactor({})).toEqual({ factor: 1, reasons: [] });
    expect(conditionFactor({ readiness: "green", trained: [3, 3] })).toEqual({ factor: 1, reasons: [] });
    const c = conditionFactor({ readiness: "yellow", limited: true, trained: [1, 3] });
    expect(c.factor).toBe(0.35);
    expect(c.reasons).toEqual([
      { kind: "readiness", color: "yellow" },
      { kind: "limited" },
      { kind: "trained", present: 1, total: 3 },
    ]);
    expect(conditionFactor({ readiness: "red", limited: true, trained: [0, 4] }).factor).toBe(0.09);
  });

  it("prefers the fresher player for a place, and the fitter goalkeeper", () => {
    const players = [
      lineupPlayer({ id: "gk1", positions: ["Portiere"], foot: null }),
      lineupPlayer({ id: "gk2", positions: ["Portiere"], foot: null }),
      ...["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8", "s9", "s10", "s11", "s12"].map((id) =>
        lineupPlayer({ id, positions: ["Attaccante"], foot: null }),
      ),
    ];
    const plain = proposeFormation("1-4-3-3", players);
    expect(plain[0]).toBe("gk1");
    const tired = plain.find((id) => id.startsWith("s"))!;
    const left = players.filter((p) => p.role !== "GK" && !plain.includes(p.id));
    expect(left.length).toBeGreaterThan(0);
    const withCondition = proposeFormation(
      "1-4-3-3",
      players,
      new Map([
        ["gk1", 0.25],
        [tired, 0.3],
      ]),
    );
    expect(withCondition[0]).toBe("gk2");
    expect(withCondition).not.toContain(tired);
  });
});
