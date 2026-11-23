import type { LineupDoc, Player } from "@trama/core-data";
import { describe, expect, it } from "vitest";
import { moveInTeams, sideStats, startersTeams } from "./exercises";

const player = (id: string, position: string, foot: Player["foot"] = "right"): Player => ({
  id,
  teamId: "t",
  firstName: null,
  lastName: `Giocatore ${id}`,
  number: null,
  positions: [position],
  foot,
  birthYear: null,
  userId: null,
});

const squad = [
  player("g1", "Portiere"),
  player("g2", "Portiere"),
  player("d1", "Difensore", "left"),
  player("d2", "Difensore"),
  player("d3", "Difensore"),
  player("m1", "Centrocampista"),
  player("m2", "Centrocampista", "left"),
  player("m3", "Centrocampista"),
  player("a1", "Attaccante"),
  player("a2", "Attaccante"),
];

describe("teams of the session (parity with TrainMind)", () => {
  it("moves a player to another side or team, by hand", () => {
    const teams = [
      { ids: ["d1", "m1"], sub: { A: ["d1"], B: ["m1"] }, goalkeepers: ["g1"] },
      { ids: ["d2"], sub: { A: ["d2"], B: [] }, goalkeepers: [] },
    ];
    const moved = moveInTeams(teams, "d1", { team: 1, side: "B" });
    expect(moved[0]).toEqual({ ids: ["m1"], sub: { A: [], B: ["m1"] }, goalkeepers: ["g1"] });
    expect(moved[1]).toEqual({ ids: ["d2", "d1"], sub: { A: ["d2"], B: ["d1"] }, goalkeepers: [] });
    const keeper = moveInTeams(moved, "g1", { team: 1, side: "goalkeepers" });
    expect(keeper[1]!.goalkeepers).toEqual(["g1"]);
    expect(keeper[0]!.goalkeepers).toEqual([]);
  });

  it("counts roles and left-footed players of a side", () => {
    expect(sideStats(["d1", "d2", "m2", "a1", "x"], squad)).toEqual({ DEF: 2, MID: 1, FWD: 1, left: 2 });
  });

  it("puts the starters of the line-up against the reserves on the eve of the match", () => {
    const lineup: LineupDoc = {
      schema: "lineup/1",
      system: "1-4-3-3",
      slots: ["g1", "d1", "d2", "m1", "a1", ""],
      bench: [],
    };
    const [starters, reserves] = startersTeams(squad, lineup, null, 7);
    expect(starters!.goalkeepers).toEqual(["g1"]);
    expect([...starters!.ids].sort()).toEqual(["a1", "d1", "d2", "m1"]);
    expect(reserves!.goalkeepers).toEqual(["g2"]);
    expect([...reserves!.ids].sort()).toEqual(["a2", "d3", "m2", "m3"]);
    expect([...starters!.sub.A, ...starters!.sub.B].sort()).toEqual(["a1", "d1", "d2", "m1"]);
  });
});
