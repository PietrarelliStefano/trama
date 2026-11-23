import type { LineupDoc, Player } from "@trama/core-data";
import { describe, expect, it } from "vitest";
import { moveInTeams, sideStats, startersTeams, teamCoverage, teamsLine, teamsMode, teamsSystems } from "./exercises";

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

describe("teams of the day against the systems (TrainMind)", () => {
  it("balances on the match system of the week; the team's systems when nothing else says one", () => {
    expect(teamsSystems([], { matchSystem: "1-4-3-3", teamSystems: ["1-3-5-2"] })).toEqual(["1-4-3-3"]);
    expect(teamsSystems([], { teamSystems: ["1-3-5-2"] })).toEqual(["1-3-5-2"]);
  });

  it("says whether a team covers the system, or what is missing", () => {
    const eleven = [
      ["dc1", "Difensore centrale"],
      ["dc2", "Difensore centrale"],
      ["td", "Terzino destro"],
      ["ts", "Terzino sinistro"],
      ["med", "Mediano"],
      ["mz1", "Mezzala"],
      ["mz2", "Mezzala"],
      ["ad", "Ala destra"],
      ["as", "Ala sinistra"],
      ["pc", "Attaccante centrale"],
    ].map(([id, pos]) => player(id!, pos!));
    const ids = eleven.map((p) => p.id);
    expect(teamCoverage(ids, eleven, ["1-4-3-3"])).toEqual(["1-4-3-3 ✓"]);
    // Eight players: places left empty because the team is small.
    expect(teamCoverage(ids.slice(0, 8), eleven, ["1-4-3-3"])[0]).toMatch(/^1-4-3-3 ✓ \(in 8: senza/);
    // Ten players without centre-backs: missing.
    const noCb = [...eleven.filter((p) => !p.id.startsWith("dc")), player("x1", "Mediano"), player("x2", "Mediano")];
    expect(
      teamCoverage(
        noCb.map((p) => p.id),
        noCb,
        ["1-4-3-3"],
      )[0],
    ).toMatch(/^1-4-3-3: manca centrale/);
  });

  it("two-footed players count with the left-footed, as TrainMind balances them", () => {
    expect(sideStats(["a", "b"], [player("a", "Mediano", "both"), player("b", "Mediano", "left")]).left).toBe(2);
  });
});

describe("teams of the day in each exercise (session/3, TrainMind's exMode)", () => {
  const ex = (name: string, players: string, phase = "centrale", teams?: "teams" | "sub" | "none") =>
    ({
      name,
      players,
      phase,
      minutes: 15,
      space: "",
      description: "",
      principle: "",
      coaching: "",
      ...(teams ? { teams } : {}),
    }) as never;
  it("guesses the mode when the coach did not choose one", () => {
    expect(teamsMode(ex("Partita 8c8", "8c8"))).toBe("teams");
    expect(teamsMode(ex("Rondo 5c2", "5c2"))).toBe("sub");
    expect(teamsMode(ex("4c4 su 2 campi", "4c4 su 2 campi"))).toBe("sub");
    expect(teamsMode(ex("Attivazione", "tutti", "attivazione"))).toBe("none");
    expect(teamsMode(ex("Partita 8c8", "8c8", "centrale", "none"))).toBe("none");
  });
  it("writes the teams as TrainMind's line", () => {
    expect(teamsLine("teams", 2)).toBe("Rossi contro Blu");
    expect(teamsLine("sub", 2)).toBe("Campo 1: Rossi A – Blu A · Campo 2: Rossi B – Blu B");
    expect(teamsLine("sub", 3)).toBe("Rossi A / Rossi B · Blu A / Blu B · Gialli A / Gialli B");
    expect(teamsLine("teams", 0)).toBe("");
  });
});
