import { describe, expect, it } from "vitest";
import { autoSchema } from "./autoSchema";
import { fromTrainMind } from "./trainmind";

const kinds = (s: ReturnType<typeof autoSchema>) =>
  s.el.reduce<Record<string, number>>((n, e) => ({ ...n, [e.k]: (n[e.k] ?? 0) + 1 }), {});

describe("drawing guessed from the exercise's text (TrainMind's autoSchema)", () => {
  it("places the players of «4c4+3» in the given space, with cones, jolly and a ball", () => {
    const s = autoSchema({ name: "Possesso 4c4+3", space: "30x20", players: "4c4+3" });
    expect([s.campo, s.w, s.h]).toEqual(["rett", 30, 20]);
    expect(kinds(s)).toEqual({ A: 4, B: 4, J: 3, cono: 4, palla: 1 });
    expect(s.el.every((e) => e.x >= 0 && e.x <= 30 && e.y >= 0 && e.y <= 20)).toBe(true);
    // A board that the editor and the previews can show.
    expect(fromTrainMind(s, { title: "Possesso" }).entities.length).toBeGreaterThan(8);
  });

  it("puts a rondo in a circle and reads goalkeepers, small goals and the half pitch", () => {
    const rondo = autoSchema({ name: "Rondo 5c2", players: "5c2" });
    const a = rondo.el.filter((e) => e.k === "A");
    const dist = a.map((e) => Math.hypot(e.x - rondo.w / 2, e.y - rondo.h / 2));
    expect(Math.max(...dist) - Math.min(...dist)).toBeLessThan(0.3);
    expect(kinds(autoSchema({ players: "6c6 con portieri", space: "60x40" }))).toMatchObject({ P: 2, porta: 2 });
    expect(kinds(autoSchema({ players: "3c3", description: "a porticine" }))).toMatchObject({ porticina: 2 });
    const half = autoSchema({ players: "7+Pc7", space: "metà campo" });
    expect([half.campo, kinds(half).porta, kinds(half).P]).toEqual(["meta", 1, 1]);
  });
});
