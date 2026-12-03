import { describe, expect, it } from "vitest";
import { boardWithFormations } from "./formations";
import { applySpace, SPACE_KEYS, spaceBoard, spaceLabel } from "./spaces";
import { validateBoard } from "./validate";

const count = (doc: ReturnType<typeof spaceBoard>, pred: (e: (typeof doc.entities)[number]) => boolean) =>
  doc.entities.filter(pred).length;

describe("templates of spaces (§7.3)", () => {
  it("every template is a valid board with players inside the space", () => {
    for (const key of SPACE_KEYS) {
      const doc = spaceBoard(key, { id: "t", now: "2026-12-03T10:00:00.000Z" });
      expect(validateBoard(doc).ok, key).toBe(true);
      expect(doc.title).toBe(spaceLabel(key).name);
      expect(doc.phases).toHaveLength(1);
      for (const e of doc.entities) {
        const p = doc.phases[0]!.positions[e.id]!;
        expect(p.x, `${key} ${e.id}`).toBeGreaterThanOrEqual(0);
        expect(p.x, `${key} ${e.id}`).toBeLessThanOrEqual(doc.pitch.w);
        expect(p.y, `${key} ${e.id}`).toBeGreaterThanOrEqual(0);
        expect(p.y, `${key} ${e.id}`).toBeLessThanOrEqual(doc.pitch.h);
      }
    }
  });

  it("draws the numbers the name says", () => {
    const r = spaceBoard("rondo52");
    expect([r.pitch.w, r.pitch.h, r.pitch.marks]).toEqual([12, 12, "none"]);
    expect(count(r, (e) => e.team === "A")).toBe(5);
    expect(count(r, (e) => e.team === "B")).toBe(2);
    expect(count(r, (e) => e.kind === "ball")).toBe(1);

    const p = spaceBoard("possession");
    expect(count(p, (e) => e.team === "N")).toBe(3);
    expect(p.teams.map((t) => t.id)).toEqual(["A", "B", "N"]);

    const g = spaceBoard("goalkeepers");
    expect(count(g, (e) => e.kind === "goalkeeper")).toBe(2);
    expect(count(g, (e) => e.kind === "goal")).toBe(2);

    expect(count(spaceBoard("smallGoals"), (e) => e.kind === "minigoal")).toBe(2);
  });

  it("uses the suite's team colours, not TrainMind's", () => {
    const plain = spaceBoard("rondo41");
    const fresh = boardWithFormations("4-3-3", "4-4-2");
    expect(plain.teams).toEqual(fresh.teams);
  });

  it("applies a template keeping title, settings, surface and colours", () => {
    const doc = boardWithFormations("4-3-3", "4-4-2");
    doc.title = "Martedì";
    doc.pitch.surface = "checker";
    doc.teams[0] = { ...doc.teams[0]!, primary: "#123456" };
    const out = applySpace(
      { ...doc, phases: [...doc.phases, { ...doc.phases[0]!, id: "f2", duration: 2 }] },
      "possession",
    );
    expect(validateBoard(out).ok).toBe(true);
    expect(out.id).toBe(doc.id);
    expect(out.title).toBe("Martedì");
    expect(out.settings).toEqual(doc.settings);
    expect(out.pitch).toMatchObject({ w: 30, h: 25, surface: "checker", marks: "none", kind: "rect" });
    expect(out.teams[0]!.primary).toBe("#123456");
    expect(out.teams.map((t) => t.id)).toEqual(["A", "B", "N"]);
    expect(out.phases).toHaveLength(1);
    expect(out.entities.some((e) => e.id.startsWith("a"))).toBe(true);
  });
});
