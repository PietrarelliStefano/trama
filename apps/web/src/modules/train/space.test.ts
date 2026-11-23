import { describe, expect, it } from "vitest";
import { parseDims, spaceCheck, spacePerPlayer, spaceType } from "./space";

describe("space per player (TrainMind's appBadge)", () => {
  it("reads the area and the players on one field", () => {
    expect(parseDims("30×20 m")).toEqual([30, 20]);
    expect(parseDims("40,5x30")).toEqual([40.5, 30]);
    expect(spacePerPlayer({ name: "Rondo", players: "5c2", space: "12x12", description: "" })).toEqual({
      perPlayer: 21,
      players: 7,
      area: 144,
    });
    // Two fields: half the jollies on each; goalkeepers count in a game with goals.
    expect(
      spacePerPlayer({ name: "Gioco", players: "4c4 + 2 jolly su 2 campi", space: "30x20", description: "" })?.players,
    ).toBe(10);
    expect(spacePerPlayer({ name: "Partita", players: "6c6 + P", space: "40x30", description: "" })?.players).toBe(14);
    expect(spacePerPlayer({ name: "Corsa", players: "tutti", space: "", description: "" })).toBeNull();
  });

  it("the kind of work comes from the name, the phase and the MD day", () => {
    expect(spaceType({ name: "Rondo 5c2", players: "5c2", phase: "iniziale" }, "MD+2")).toBe("rondo");
    expect(spaceType({ name: "Attivazione", players: "", phase: "attivazione" }, "MD-3")).toBeNull();
    expect(spaceType({ name: "Partita 8c8", players: "8c8", phase: "finale" }, "MD+2")).toBe("tension");
    expect(spaceType({ name: "Partita 8c8", players: "8c8", phase: "finale" }, "MD-3")).toBe("game");
    expect(spaceType({ name: "Lavoro di reparto", players: "8c8", phase: "centrale" }, "MD-3")).toBe("endurance");
    expect(spaceType({ name: "Tiro dopo combinazione", players: "3", phase: "finale" }, "MD-2")).toBeNull();
  });

  it("says «stretto» or «largo» outside the range of the kind of work", () => {
    expect(
      spaceCheck({ name: "Rondo 5c2", players: "5c2", space: "12x12", description: "", phase: "iniziale" }, "MD+2"),
    ).toMatchObject({ perPlayer: 21, verdict: "ok", type: "rondo" });
    expect(
      spaceCheck({ name: "Reparto 8c8", players: "8c8", space: "40x30", description: "", phase: "centrale" }, "MD-3")
        ?.verdict,
    ).toBe("narrow");
    expect(
      spaceCheck({ name: "Reparto 8c8", players: "8c8", space: "40x30", description: "", phase: "centrale" }, "MD-3", {
        endurance: [50, 100],
      })?.verdict,
    ).toBe("ok");
  });
});
