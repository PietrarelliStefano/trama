import { describe, expect, it } from "vitest";
import { boardDocSchema, createBoard } from "@trama/board-core";
import { lineupSpots, planBoard } from "./planLayout";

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

describe("schemi del piano gara con i nostri titolari", () => {
  const slots = ["gk", "dc1", "dc2", "ter1", "ter2", "med1", "mez1", "mez2", "est1", "pun1", "est2"];
  const starters = new Map(
    slots.map((id, i) => [id, { playerId: id, number: String(i + 1), name: id === "pun1" ? "Nico" : "" }]),
  );

  it("fasi di gioco: campo intero, i nostri con numero di maglia e nome breve nella nostra metà, l'avversario in 4-4-2", () => {
    const board = planBoard({
      base: createBoard({ title: "Uscita" }),
      system: "1-4-3-3",
      slots,
      starters,
      section: "play",
    });
    expect(boardDocSchema.safeParse(board).success).toBe(true);
    const ours = board.entities.filter((e) => e.team === "A");
    expect(ours).toHaveLength(11);
    expect(ours.map((e) => e.label).sort()).toEqual(slots.map((_, i) => String(i + 1)).sort());
    expect(ours.find((e) => e.label === "10")?.labelBottom).toBe("Nico");
    expect(ours.filter((e) => e.kind === "goalkeeper")).toHaveLength(1);
    for (const e of ours) expect(board.phases[0]!.positions[e.id]!.x).toBeLessThanOrEqual(52.5);
    expect(board.entities.filter((e) => e.team === "B")).toHaveLength(11);
  });

  it("palle inattive: metà campo d'attacco, dieci dei nostri attorno all'area, undici a difenderla", () => {
    const board = planBoard({
      base: createBoard({ title: "Angolo" }),
      system: "1-4-3-3",
      slots,
      starters,
      section: "setPieces",
    });
    expect(boardDocSchema.safeParse(board).success).toBe(true);
    expect(board.pitch).toMatchObject({ kind: "half", w: 52.5 });
    expect(board.entities.filter((e) => e.team === "A")).toHaveLength(10);
    expect(board.entities.filter((e) => e.team === "B")).toHaveLength(11);
    for (const p of Object.values(board.phases[0]!.positions)) expect(p.x).toBeLessThanOrEqual(52.5);
  });
});
