import { describe, expect, it } from "vitest";
import { proposeGroups, recoveryReason, type GroupPlayer } from "./groups";

const p = (id: string, o: Partial<GroupPlayer> = {}): GroupPlayer => ({
  id,
  goalkeeper: false,
  recentMatchMinutes: 0,
  red: false,
  gradualReturn: false,
  ...o,
});
const names = { recovery: "Recupero", goalkeepers: "Portieri" };

describe("proposal of the groups (§5.5)", () => {
  it("goalkeepers with their coach, recovery after 60+ minutes, red light or gradual return", () => {
    const players = [
      p("gk1", { goalkeeper: true, recentMatchMinutes: 90 }),
      p("gk2", { goalkeeper: true }),
      p("a", { recentMatchMinutes: 75 }),
      p("b", { red: true }),
      p("c", { gradualReturn: true }),
      p("d", { recentMatchMinutes: 30 }),
    ];
    const r = proposeGroups(players, { goalkeepingCoach: "u-gk" }, names);
    expect(r.groups.map((g) => [g.id, g.playerIds, g.ownerUserId])).toEqual([
      ["goalkeepers", ["gk1", "gk2"], "u-gk"],
      ["recovery", ["a", "b", "c"], undefined],
    ]);
    expect(r.warnings).toEqual([]);
    expect(recoveryReason(players[3]!)).toBe("red");
  });

  it("no goalkeeping coach: goalkeepers stay in the main group (or go to recovery); a group of one goes back with a warning", () => {
    const r = proposeGroups([p("gk", { goalkeeper: true }), p("a", { recentMatchMinutes: 90 }), p("b")], {}, names);
    expect(r.groups).toEqual([]);
    expect(r.warnings).toEqual([{ kind: "alone", group: "recovery", playerId: "a" }]);
    const withFitness = proposeGroups([p("a", { recentMatchMinutes: 90 })], { fitnessCoach: "u-fit" }, names);
    expect(withFitness.groups[0]).toMatchObject({ id: "recovery", playerIds: ["a"], ownerUserId: "u-fit" });
  });
});
