import { describe, expect, it } from "vitest";
import { buildSeasonTemplate, readSeasonTemplate, templateCycles } from "./seasonTemplate";

describe("season templates (trama-season/1)", () => {
  const principles = [
    { id: "a", phase: "possession" as const, name: "Costruzione", description: null, parentId: null },
    { id: "b", phase: "possession" as const, name: "Terzo uomo", description: "Tra le linee", parentId: "a" },
  ];
  const cycles = [
    {
      name: "Preparazione",
      startsOn: "2026-07-06",
      endsOn: "2026-08-02",
      goals: "Base",
      principles: [{ principleId: "b", weight: 3 }],
    },
    { name: "Ciclo 2", startsOn: "2026-08-03", endsOn: "2026-08-23", goals: null, principles: [] },
  ];

  it("keeps principles and cycle lengths, without dates", () => {
    const t = buildSeasonTemplate("Modello U19", principles, cycles);
    expect(t.principles[1]).toEqual({
      key: "p2",
      phase: "possession",
      name: "Terzo uomo",
      description: "Tra le linee",
      parent: "p1",
    });
    expect(t.cycles.map((c) => c.weeks)).toEqual([4, 3]);
    expect(t.cycles[0]!.principles).toEqual([{ key: "p2", weight: 3 }]);
    expect(JSON.stringify(t)).not.toContain("2026");
    expect(readSeasonTemplate(JSON.parse(JSON.stringify(t)))).toEqual(t);
    expect(readSeasonTemplate({ schema: "trama-season/2" })).toBeNull();
  });

  it("lays the cycles from the first Monday of another season", () => {
    const t = buildSeasonTemplate("Modello", principles, cycles);
    expect(templateCycles(t, "2027-07-01", "2028-06-30").map((c) => [c.startsOn, c.endsOn])).toEqual([
      ["2027-07-05", "2027-08-01"],
      ["2027-08-02", "2027-08-22"],
    ]);
    expect(templateCycles(t, "2027-07-01", "2027-07-20")).toHaveLength(1);
  });
});
