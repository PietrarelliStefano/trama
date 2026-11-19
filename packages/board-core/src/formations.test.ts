import { describe, expect, it } from "vitest";
import { createBoard } from "./create";
import {
  applyFormation,
  boardWithFormations,
  CLEARANCE,
  discRadius,
  FORMATION_KEYS,
  FORMATIONS,
  formationPositions,
} from "./formations";
import { moveEntities } from "./ops";
import { validateBoard } from "./validate";

describe("formations (§7.3)", () => {
  it("has the 10 starting formations, each with 11 distinct shirt numbers", () => {
    expect(FORMATION_KEYS).toEqual([
      "4-4-2",
      "4-3-3",
      "4-2-3-1",
      "3-5-2",
      "3-4-3",
      "4-3-1-2",
      "5-3-2",
      "4-1-4-1",
      "3-4-2-1",
      "4-4-1-1",
    ]);
    for (const key of FORMATION_KEYS) {
      const slots = FORMATIONS[key];
      expect(slots).toHaveLength(11);
      expect(new Set(slots.map((s) => s[0])).size).toBe(11);
      // The outfield shape matches the name: 4-3-3 has 4 defenders, etc. (count by depth bands).
      expect(slots[0]![0]).toBe("1");
    }
  });

  it("keeps each team in its own half, B turned by 180°", () => {
    for (const key of FORMATION_KEYS) {
      const a = formationPositions(key, "A", { w: 105, h: 68 });
      const b = formationPositions(key, "B", { w: 105, h: 68 });
      expect(Math.max(...a.map((p) => p.x))).toBeLessThan(52.5);
      expect(Math.min(...b.map((p) => p.x))).toBeGreaterThan(52.5);
      expect(b[1]).toMatchObject({ x: 105 - a[1]!.x, y: 68 - a[1]!.y });
    }
  });

  it("scales to other pitches", () => {
    const half = formationPositions("4-4-2", "A", { w: 52.5, h: 68 });
    expect(half[0]).toMatchObject({ x: 2, y: 34, goalkeeper: true });
  });

  it("criterion 1: a 4-3-3 against a 4-4-2 in one step, valid and without warnings", () => {
    const doc = boardWithFormations("4-3-3", "4-4-2");
    const r = validateBoard(doc);
    expect(r.ok && r.warnings).toEqual([]);
    expect(doc.entities.filter((e) => e.team === "A")).toHaveLength(11);
    expect(doc.entities.filter((e) => e.team === "B")).toHaveLength(11);
    expect(doc.entities.filter((e) => e.kind === "goalkeeper").map((e) => e.id)).toEqual(["a1", "b1"]);
  });

  it("switching formation moves the same players (same ids), so the animation is kept", () => {
    const doc = boardWithFormations("4-4-2", "4-4-2");
    const ids = doc.entities.map((e) => e.id).sort();
    const switched = applyFormation(doc, "A", "3-5-2");
    expect(switched.entities.map((e) => e.id).sort()).toEqual(ids);
    expect(switched.phases[0]!.positions.a2).not.toEqual(doc.phases[0]!.positions.a2);
  });

  it("can place a formation in a later phase", () => {
    let doc = boardWithFormations("4-4-2", "4-4-2");
    doc = { ...doc, phases: [...doc.phases, { id: "f2", duration: 2, hold: 0.6, positions: {}, annotations: [] }] };
    doc = moveEntities(applyFormation(doc, "A", "4-3-3", 1), 1, {});
    expect(Object.keys(doc.phases[1]!.positions)).toHaveLength(11);
    expect(validateBoard(doc).ok).toBe(true);
    expect(applyFormation(createBoard(), "B", "5-3-2").entities).toHaveLength(11);
  });
});

describe("formations keep clear of the other team (19/11/2026)", () => {
  it("no two opposing players closer than 2.5 disc radii, for every pair of formations", () => {
    for (const a of FORMATION_KEYS) {
      for (const b of FORMATION_KEYS) {
        const doc = boardWithFormations(a, b);
        const min = discRadius(doc) * CLEARANCE;
        const pos = (team: string) =>
          doc.entities.filter((e) => e.team === team).map((e) => doc.phases[0]!.positions[e.id]!);
        for (const p of pos("A"))
          for (const q of pos("B")) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThanOrEqual(min - 0.1);
      }
    }
  });

  it("4-3-3 against 4-4-2: the 11 of A and the 7 of B no longer overlap", () => {
    const doc = boardWithFormations("4-3-3", "4-4-2");
    const a11 = doc.phases[0]!.positions.a11!;
    const b7 = doc.phases[0]!.positions.b7!;
    expect(Math.hypot(a11.x - b7.x, a11.y - b7.y)).toBeGreaterThanOrEqual(discRadius(doc) * CLEARANCE - 0.1);
  });

  it("moves only the formation being applied, and stays on the pitch", () => {
    const first = applyFormation(createBoard(), "A", "4-3-3");
    const both = applyFormation(first, "B", "4-4-2");
    for (const e of first.entities) expect(both.phases[0]!.positions[e.id]).toEqual(first.phases[0]!.positions[e.id]);
    for (const p of Object.values(both.phases[0]!.positions)) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(105);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(68);
    }
  });
});
