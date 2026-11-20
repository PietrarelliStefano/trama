/** The in-memory core behaves like the Supabase one for the app: checks, ordering, cascades. */
import { describe, expect, it } from "vitest";
import { MemoryCoreData } from "./memory";

describe("MemoryCoreData", () => {
  it("creates the personal space once, teams, players in squad order", async () => {
    const core = new MemoryCoreData();
    const org = await core.ensurePersonalOrg();
    expect(await core.ensurePersonalOrg()).toBe(org);
    const team = await core.createTeam(org, { name: "Juniores U19", season: "2026/27", matchWeekday: 7 });
    await core.createPlayer(team.id, { lastName: "Zeta" });
    await core.createPlayer(team.id, { lastName: "Uno", number: 9 });
    expect((await core.listPlayers(team.id)).map((p) => p.lastName)).toEqual(["Uno", "Zeta"]);
    await expect(core.createTeam(org, { name: "x", season: "26" })).rejects.toThrow("Stagione");
  });

  it("keeps the calendar in time order, attendance only within the team, and cascades deletes", async () => {
    const core = new MemoryCoreData();
    const org = await core.ensurePersonalOrg();
    const a = await core.createTeam(org, { name: "A", season: "2026/27" });
    const b = await core.createTeam(org, { name: "B", season: "2026/27" });
    const p = await core.createPlayer(a.id, { lastName: "Uno" });
    const q = await core.createPlayer(b.id, { lastName: "Due" });
    const late = await core.createEvent(a.id, {
      kind: "match",
      startsAt: "2026-11-29T15:00:00+01:00",
      match: { opponent: "Avversaria" },
    });
    const early = await core.createEvent(a.id, { kind: "training", startsAt: "2026-11-24T18:00:00+01:00" });
    expect((await core.listEvents(a.id)).map((e) => e.id)).toEqual([early.id, late.id]);
    expect((await core.listEvents(a.id, "2026-11-25T00:00:00+01:00")).map((e) => e.id)).toEqual([late.id]);
    await core.setAttendance(early.id, [{ playerId: p.id, status: "present", rpe: 6 }]);
    await core.setAttendance(early.id, [{ playerId: p.id, status: "late", rpe: 7 }]);
    expect(await core.listAttendance(early.id)).toEqual([
      { eventId: early.id, playerId: p.id, status: "late", rpe: 7, minutes: null },
    ]);
    await expect(core.setAttendance(early.id, [{ playerId: q.id, status: "present" }])).rejects.toThrow("non trovato");
    await core.deleteTeam(a.id);
    expect(await core.listAttendance(early.id)).toEqual([]);
    expect(await core.listTeams(org)).toHaveLength(1);
  });
});

describe("rights in memory", () => {
  it("gives every organisation the catalog's free grants, or the ones passed for development", async () => {
    const core = new MemoryCoreData();
    const org = await core.ensurePersonalOrg();
    const [board] = await core.myEntitlements(org);
    expect(board).toMatchObject({ orgId: org, module: "board", tier: "free", active: true });
    expect(board!.limits.ai_monthly).toBe(3);
    const dev = new MemoryCoreData("u", undefined, [
      { module: "board", tier: "free" },
      { module: "train", tier: "pro" },
    ]);
    await dev.ensurePersonalOrg();
    expect((await dev.myEntitlements()).map((e) => `${e.module}:${e.tier}`)).toEqual(["board:free", "train:pro"]);
  });
});
