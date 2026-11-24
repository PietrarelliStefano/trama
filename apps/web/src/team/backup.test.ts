import { describe, expect, it, vi } from "vitest";
import { mainOf, readSessionDoc, sessionDocOf } from "@trama/method";
import { core } from "../store";
import { backupFileName, readBackup, restoreBackup, teamBackup } from "./backup";

// The core in memory, without the browser's archive (no IndexedDB under Node).
vi.mock("../store", async () => {
  const { MemoryCoreData } = await import("@trama/core-data");
  return {
    core: new MemoryCoreData(undefined, undefined, [
      { module: "train", tier: "pro" },
      { module: "squad", tier: "pro" },
      { module: "board", tier: "pro" },
    ]),
    supabase: null,
  };
});

describe("team backup (TrainMind's «Scarica un backup»)", () => {
  it("names the file with the team and the day", () => {
    expect(backupFileName({ name: "U19 / Prova" }, new Date(2026, 10, 24))).toBe(
      "Trama backup U19 Prova 24-11-2026.json",
    );
  });

  it("restores a backup as a new team, every reference on the new ids", async () => {
    const org = await core.ensurePersonalOrg();
    const team = await core.createTeam(org, { name: "U19 Prova", season: "2026/27", matchWeekday: 7 });
    const uno = await core.createPlayer(team.id, { lastName: "Giocatore Uno", positions: ["Mediano"] });
    const due = await core.createPlayer(team.id, { lastName: "Giocatore Due", positions: ["Portiere"] });
    await core.addAvailability({
      playerId: due.id,
      status: "injured",
      fromDate: "2026-11-20",
      toDate: null,
      matches: null,
      note: null,
    });
    const principle = await core.savePrinciple(org, { phase: "transition_neg", name: "Riaggressione" });
    const drill = await core.saveDrill(org, { name: "Rondo prova", minutes: 15, exercise: {} });
    const training = await core.createEvent(team.id, {
      kind: "training",
      startsAt: "2026-11-24T18:00:00+01:00",
      durationMin: 90,
    });
    const guest = await core.addGuest(training.id, { name: "Ospite", positions: [] });
    await core.setAttendance(training.id, [{ playerId: uno.id, status: "present", rpe: 6 }]);
    const doc = sessionDocOf(
      [
        {
          id: "main",
          name: "Principale",
          kind: "main",
          playerIds: "rest",
          items: [
            {
              id: "e1",
              name: "Rondo prova",
              phase: "iniziale",
              minutes: 15,
              space: "",
              players: "",
              description: "",
              principle: "",
              coaching: "",
              drillId: drill.id,
            },
          ],
        },
      ],
      "",
      [{ ids: [uno.id, guest.id], sub: { A: [uno.id], B: [guest.id] }, goalkeepers: [due.id] }],
    );
    await core.saveSession(training.id, { md: "MD+2", plannedRpe: 6, focus: "Riaggressione", doc: doc as never });
    await core.saveSessionOutcome(training.id, { status: "done", items: { "main:e1": { rating: "good" } } });
    const season = await core.saveSeason(team.id, { name: "2026/27", startsOn: "2026-08-01", endsOn: "2027-06-30" });
    await core.saveCycle(season.id, {
      name: "Ciclo 1",
      startsOn: "2026-11-02",
      endsOn: "2026-11-29",
      principles: [{ principleId: principle.id, weight: 3 }],
    });

    // Through a file and back, as the coach does.
    const read = readBackup(JSON.parse(JSON.stringify(await teamBackup(team))));
    expect(read?.summary).toMatchObject({ team: "U19 Prova", players: 2, events: 1, sessions: 1 });
    expect(readBackup({ format: "altro" })).toBeNull();
    const { team: restored, skipped } = await restoreBackup(org, read!.backup, "U19 Prova (ripristino)");
    expect(skipped).toEqual([]);

    expect(restored.id).not.toBe(team.id);
    const players = await core.listPlayers(restored.id);
    expect(players.map((p) => p.lastName).sort()).toEqual(["Giocatore Due", "Giocatore Uno"]);
    const [event] = await core.listEvents(restored.id);
    const [session] = await core.listSessions([event!.id]);
    const newUno = players.find((p) => p.lastName === "Giocatore Uno")!.id;
    const newDue = players.find((p) => p.lastName === "Giocatore Due")!.id;
    const [newGuest] = await core.listGuests([event!.id]);
    const restoredDoc = readSessionDoc(session!.doc)!;
    expect(restoredDoc.teams?.[0]).toEqual({
      ids: [newUno, newGuest!.id],
      sub: { A: [newUno], B: [newGuest!.id] },
      goalkeepers: [newDue],
    });
    // The library and the game model are the organisation's: the same exercise and principle, not doubled.
    expect(mainOf(restoredDoc).items[0]!.drillId).toBe(drill.id);
    expect((await core.listDrills(org)).length).toBe(1);
    expect((await core.listPrinciples(org)).length).toBe(1);
    expect(session!.outcome).toEqual({ status: "done", items: { "main:e1": { rating: "good" } } });
    expect((await core.listAttendance(event!.id)).map((a) => [a.playerId, a.rpe])).toEqual([[newUno, 6]]);
    expect((await core.listAvailability([newDue])).length).toBe(1);
    const [newSeason] = await core.listSeasons(restored.id);
    expect(newSeason!.cycles[0]!.principles).toEqual([{ principleId: principle.id, weight: 3 }]);
    // The original team is untouched.
    expect((await core.listPlayers(team.id)).length).toBe(2);
  });
});
