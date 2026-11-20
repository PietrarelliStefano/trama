import { describe, expect, it } from "vitest";
import { mdOffset, suggestDrills, type DrillTags, type SuggestDrill } from "./suggest";

const tags = (t: Partial<DrillTags>): DrillTags => ({
  objective: "tactical",
  loadLevel: 2,
  playersMin: null,
  playersMax: null,
  mdDays: [],
  categories: [],
  principleIds: [],
  ...t,
});

const drills: SuggestDrill[] = [
  { id: "a", name: "Rondo", tags: tags({ principleIds: ["p1"], mdDays: [-3], playersMin: 6, playersMax: 12 }) },
  { id: "b", name: "Partita a tema", tags: tags({ principleIds: ["p2"], mdDays: [-1] }) },
  { id: "c", name: "Possesso 10c10", tags: tags({ principleIds: ["p1"], playersMin: 20 }) },
  { id: "d", name: "Senza etichette", tags: null },
  { id: "e", name: "Aerobico", tags: tags({ loadLevel: 1, objective: "physical" }) },
];

describe("suggested exercises (§5.3)", () => {
  it("reads MD labels as offsets", () => {
    expect([mdOffset("MD-3"), mdOffset("MD+2"), mdOffset("MD"), mdOffset(null)]).toEqual([-3, 2, 0, null]);
  });

  it("scores cycle principles, MD day and players, with the reasons; excludes too few players", () => {
    const s = suggestDrills(drills, {
      md: -3,
      present: 10,
      cyclePrinciples: [{ principleId: "p1", weight: 3 }],
      modelPrinciples: ["p1", "p2"],
    });
    expect(s.map((x) => x.id)).toEqual(["a", "e", "b", "d"]);
    expect(s[0]).toEqual({
      id: "a",
      score: 9 + 2 + 2,
      reasons: [
        { kind: "cycle", principleId: "p1", weight: 3 },
        { kind: "md", fits: true },
        { kind: "players", present: 10 },
      ],
    });
    expect(s.find((x) => x.id === "b")!.score).toBe(1 - 2);
  });

  it("lowers what was used, keeps only load 1 for recovery, is deterministic", () => {
    const ctx = {
      md: -3,
      present: 10,
      cyclePrinciples: [{ principleId: "p1", weight: 1 }],
      modelPrinciples: ["p1", "p2"],
      usedLastTwoWeeks: ["a"],
      usedThisWeek: ["a"],
      matchProblems: ["p2"],
    };
    const s = suggestDrills(drills, ctx);
    expect(s.find((x) => x.id === "a")!.score).toBe(3 + 2 + 2 - 2 - 1);
    expect(s.find((x) => x.id === "b")!.score).toBe(1 + 3 - 2);
    expect(suggestDrills(drills, { ...ctx, recovery: true }).map((x) => x.id)).toEqual(["e", "d"]);
    expect(suggestDrills(drills, ctx)).toEqual(s);
    expect(suggestDrills(drills, ctx, 2)).toHaveLength(2);
  });
});
