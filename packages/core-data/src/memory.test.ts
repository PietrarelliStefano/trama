/** The in-memory core behaves like the Supabase one for the app: checks, ordering, cascades. */
import { describe, expect, it } from "vitest";
import { EMPTY_WEEK_PLAN } from "@trama/method";
import { coreStrings } from "./index";
import { MemoryCoreData } from "./memory";
import { ConflictError, readMatchPlan } from "./types";

/** An organisation with Board only (the free plan before 24/11): what needs Train is refused. */
const BOARD_ONLY = [{ module: "board", tier: "free" }] as const;

describe("MemoryCoreData", () => {
  it("staff seats as the database: Train Pro 4 counting open invitations, viewers free, no limit without Train", async () => {
    const pro = new MemoryCoreData("u", undefined, [{ module: "train", tier: "pro" }]);
    const org = await pro.ensurePersonalOrg();
    const team = await pro.createTeam(org, { name: "U17", season: "2026/27" });
    expect(await pro.teamStaffSeats(team.id)).toEqual({ used: 1, seats: 4 });
    for (const f of ["assistant", "fitness", "goalkeeping"] as const) await pro.createInvite(team.id, "staff", f);
    await expect(pro.createInvite(team.id, "staff", "analyst")).rejects.toThrow("posti dello staff finiti");
    await pro.createInvite(team.id, "viewer", null);
    expect(await pro.teamStaffSeats(team.id)).toEqual({ used: 4, seats: 4 });
    const free = new MemoryCoreData("u", undefined, BOARD_ONLY);
    const org2 = await free.ensurePersonalOrg();
    const team2 = await free.createTeam(org2, { name: "U15", season: "2026/27" });
    expect((await free.teamStaffSeats(team2.id)).seats).toBeNull();
  });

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

describe("Train sessions in memory", () => {
  it("saves a session on a training only with the train right", async () => {
    const free = new MemoryCoreData("u", undefined, BOARD_ONLY);
    const org = await free.ensurePersonalOrg();
    const team = await free.createTeam(org, { name: "U19", season: "2026/27" });
    const t = await free.createEvent(team.id, {
      kind: "training",
      startsAt: "2026-11-24T18:00:00+01:00",
      durationMin: 90,
    });
    await expect(free.saveSession(t.id, { md: "MD-3", plannedRpe: 8 })).rejects.toThrow("Serve Trama Train");

    const train = new MemoryCoreData("u", undefined, [{ module: "train", tier: "pro" }]);
    const o = await train.ensurePersonalOrg();
    const tm = await train.createTeam(o, { name: "U19", season: "2026/27" });
    const tr = await train.createEvent(tm.id, { kind: "training", startsAt: "2026-11-24T18:00:00+01:00" });
    const match = await train.createEvent(tm.id, { kind: "match", startsAt: "2026-11-29T15:00:00+01:00" });
    await train.saveSession(tr.id, { md: "MD-3", plannedRpe: 8, doc: { schema: "session/1", items: [] } });
    await train.saveSession(tr.id, { md: "MD-3", plannedRpe: 7 });
    expect(await train.listSessions([tr.id])).toEqual([
      { eventId: tr.id, md: "MD-3", plannedRpe: 7, focus: null, doc: null, version: 2 },
    ]);
    await expect(train.saveSession(match.id, { md: "MD" })).rejects.toThrow("non trovato");
    await expect(train.saveSession(tr.id, { doc: { items: [] } as never })).rejects.toThrow();
    await train.deleteEvent(tr.id);
    expect(await train.listSessions([tr.id])).toEqual([]);
  });
});

describe("wellness in memory (as the database)", () => {
  it("needs a consent, hides it once revoked, refuses future days", async () => {
    const core = new MemoryCoreData("u", () => "2026-11-20T08:00:00.000Z", [{ module: "train", tier: "pro" }]);
    const org = await core.ensurePersonalOrg();
    const team = await core.createTeam(org, { name: "U19", season: "2026/27" });
    const p = await core.createPlayer(team.id, { lastName: "Uno" });
    const w = {
      playerId: p.id,
      day: "2026-11-20",
      sleep: 2,
      stress: 3,
      fatigue: 4,
      soreness: 5,
      note: "Gambe pesanti",
    };
    await expect(core.saveWellness(w)).rejects.toThrow("consenso");
    const c = await core.grantConsent(p.id, "wellness", "staff", "2026-11");
    await core.saveWellness(w);
    await expect(core.saveWellness({ ...w, day: "2026-11-21" })).rejects.toThrow("futuro");
    await expect(core.saveWellness({ ...w, sleep: 8 })).rejects.toThrow("Sonno: da 1 (ottimo) a 7 (pessimo)");
    expect(await core.listWellness([p.id], "2026-11-01", "2026-11-30")).toEqual([{ ...w, source: "staff" }]);
    await core.revokeConsent(c.id);
    expect(await core.listWellness([p.id], "2026-11-01", "2026-11-30")).toEqual([]);
  });
});

describe("library of exercises in memory", () => {
  it("saves, raises the version on change, keeps the drawing versioned", async () => {
    const core = new MemoryCoreData();
    const org = await core.ensurePersonalOrg();
    const d = await core.saveDrill(org, {
      name: "Rondo 4c2",
      phase: "iniziale",
      minutes: 15,
      exercise: { coaching: "x" },
    });
    expect(d.version).toBe(1);
    const d2 = await core.saveDrill(org, { name: "Rondo 4c2", minutes: 20 }, d.id);
    expect(d2).toMatchObject({ id: d.id, version: 2, minutes: 20 });
    await expect(core.saveDrill(org, { name: "X", board: { phases: [] } as never })).rejects.toThrow();
    await expect(core.saveDrill(org, { name: "" })).rejects.toThrow("Nome: obbligatorio");
    expect((await core.listDrills(org)).map((x) => x.name)).toEqual(["Rondo 4c2"]);
  });
});

describe("game model and season in memory (as the database)", () => {
  it("one level of sub-principles, cycles inside the season and without overlaps", async () => {
    const core = new MemoryCoreData("u", undefined, [{ module: "train", tier: "pro" }]);
    const org = await core.ensurePersonalOrg();
    const team = await core.createTeam(org, { name: "U19", season: "2026/27" });
    const p = await core.savePrinciple(org, { phase: "possession", name: "Costruzione dal basso" });
    const sub = await core.savePrinciple(org, { phase: "possession", name: "Terzo uomo", parentId: p.id });
    await expect(core.savePrinciple(org, { phase: "possession", name: "X", parentId: sub.id })).rejects.toThrow(
      "sotto-principi",
    );
    await expect(core.savePrinciple(org, { phase: "set_pieces", name: "X", parentId: p.id })).rejects.toThrow("fase");
    const s = await core.saveSeason(team.id, { name: "2026/27", startsOn: "2026-07-01", endsOn: "2027-06-30" });
    await expect(core.saveSeason(team.id, { name: "B", startsOn: "2027-06-01", endsOn: "2027-12-31" })).rejects.toThrow(
      "sovrappone",
    );
    const c = await core.saveCycle(s.id, {
      name: "Ciclo 1",
      startsOn: "2026-11-02",
      endsOn: "2026-11-29",
      principles: [{ principleId: p.id, weight: 3 }],
    });
    await expect(core.saveCycle(s.id, { name: "C2", startsOn: "2026-11-23", endsOn: "2026-12-20" })).rejects.toThrow(
      "sovrappone",
    );
    await expect(core.saveCycle(s.id, { name: "C3", startsOn: "2027-06-20", endsOn: "2027-07-10" })).rejects.toThrow(
      "dentro la stagione",
    );
    expect((await core.listSeasons(team.id))[0]!.cycles).toEqual([c]);
    await core.deletePrinciple(p.id);
    expect(await core.listPrinciples(org)).toEqual([]);
    expect((await core.listSeasons(team.id))[0]!.cycles[0]!.principles).toEqual([]);
  });
});

describe("tags of the library in memory", () => {
  it("saves objective, load, players, MD days and principles", async () => {
    const core = new MemoryCoreData("u", undefined, [
      { module: "board", tier: "free" },
      { module: "train", tier: "pro" },
    ]);
    const org = await core.ensurePersonalOrg();
    const p = await core.savePrinciple(org, { phase: "possession", name: "Costruzione" });
    const d = await core.saveDrill(org, { name: "Rondo" });
    expect(d.tags).toBeNull();
    await core.saveDrillTags(d.id, {
      objective: "tactical",
      loadLevel: 2,
      playersMin: 7,
      mdDays: [-2, -3, -3],
      principleIds: [p.id],
    });
    expect((await core.listDrills(org))[0]!.tags).toEqual({
      objective: "tactical",
      loadLevel: 2,
      playersMin: 7,
      playersMax: null,
      mdDays: [-3, -2],
      categories: [],
      principleIds: [p.id],
    });
    await expect(core.saveDrillTags(d.id, { playersMin: 8, playersMax: 4 })).rejects.toThrow("meno del minimo");
  });
});

describe("Trama Squad in memory (as the database)", () => {
  it("call-ups with response time, line-up and figures only on matches, with the squad right", async () => {
    const core = new MemoryCoreData("u", () => "2026-11-20T10:00:00.000Z", [{ module: "squad", tier: "pro" }]);
    const org = await core.ensurePersonalOrg();
    const team = await core.createTeam(org, { name: "U19", season: "2026/27" });
    const a = await core.createPlayer(team.id, { lastName: "Uno" });
    const b = await core.createPlayer(team.id, { lastName: "Due" });
    const match = await core.createEvent(team.id, { kind: "match", startsAt: "2026-11-29T15:00:00+01:00" });
    const training = await core.createEvent(team.id, { kind: "training", startsAt: "2026-11-26T18:00:00+01:00" });
    await core.setCallups(match.id, [{ playerId: a.id, response: "yes" }, { playerId: b.id }]);
    expect((await core.listCallups([match.id])).map((c) => [c.response, c.respondedAt])).toEqual([
      ["yes", "2026-11-20T10:00:00.000Z"],
      ["pending", null],
    ]);
    await core.setCallups(match.id, [{ playerId: a.id, response: "yes" }]);
    expect(await core.listCallups([match.id])).toHaveLength(1);
    await expect(core.setCallups(training.id, [{ playerId: a.id }])).rejects.toThrow("partita");
    await core.saveLineup(match.id, { schema: "lineup/1", system: "1-4-3-3", slots: [a.id], bench: [], captain: a.id });
    expect((await core.getLineup(match.id))?.captain).toBe(a.id);
    await expect(
      core.saveLineup(match.id, { schema: "lineup/1", system: "433x", slots: [], bench: [] }),
    ).rejects.toThrow("Modulo");
    await core.setMatchPlayers(match.id, [{ playerId: a.id, goals: 2, yellow: 1 }, { playerId: b.id }]);
    expect(await core.listMatchPlayers([match.id])).toEqual([
      { eventId: match.id, playerId: a.id, goals: 2, assists: 0, yellow: 1, red: false },
    ]);
    expect(await core.getDisciplineRule(team.id)).toEqual({ yellowLimit: 5, redMatches: 1 });
    await core.deleteEvent(match.id);
    expect(await core.listCallups([match.id])).toEqual([]);
  });
});

describe("quick ratings and evaluations in memory", () => {
  it("one rating per rater and player, evaluations with scores 1–5", async () => {
    const core = new MemoryCoreData("u", undefined, [{ module: "train", tier: "pro" }]);
    const org = await core.ensurePersonalOrg();
    const team = await core.createTeam(org, { name: "U19", season: "2026/27" });
    const p = await core.createPlayer(team.id, { lastName: "Uno" });
    const t = await core.createEvent(team.id, { kind: "training", startsAt: "2026-11-24T18:00:00+01:00" });
    await core.rate(t.id, p.id, 3);
    await core.rate(t.id, p.id, 2);
    expect((await core.listRatings([t.id])).map((r) => r.value)).toEqual([2]);
    await core.rate(t.id, p.id, null);
    expect(await core.listRatings([t.id])).toEqual([]);
    const criteria = [{ id: "pass", label: "Passaggio", group: "technical" as const }];
    await core.saveEvaluation({ playerId: p.id, criteria, evaluatedOn: "2026-11-20", scores: { pass: 4 } });
    await expect(
      core.saveEvaluation({ playerId: p.id, criteria, evaluatedOn: "2026-11-20", scores: { pass: 6 } }),
    ).rejects.toThrow("Voto: da 1 a 5");
    expect((await core.listEvaluations(p.id))[0]).toMatchObject({ scores: { pass: 4 }, shared: false });
  });
});

describe("field mode in memory (as apply_field_ops)", () => {
  it("applies once, latest device time wins, RPE only for who was there", async () => {
    const core = new MemoryCoreData("u", undefined, [{ module: "train", tier: "pro" }]);
    const org = await core.ensurePersonalOrg();
    const team = await core.createTeam(org, { name: "U19", season: "2026/27" });
    const a = await core.createPlayer(team.id, { lastName: "Uno" });
    const b = await core.createPlayer(team.id, { lastName: "Due" });
    const ev = await core.createEvent(team.id, { kind: "training", startsAt: "2026-11-24T18:00:00+01:00" });
    const op = (
      opId: string,
      clientAt: string,
      kind: "attendance" | "rpe" | "timer",
      payload: Record<string, unknown>,
    ) => ({
      opId,
      deviceId: "tel",
      clientAt,
      kind,
      payload: { eventId: ev.id, ...payload },
    });
    const r = await core.applyFieldOps([
      op("1", "2026-11-24T18:05:00Z", "attendance", { playerId: a.id, status: "late" }),
      op("2", "2026-11-24T19:30:00Z", "rpe", { playerId: a.id, rpe: 7 }),
      op("3", "2026-11-24T19:30:00Z", "rpe", { playerId: b.id, rpe: 7 }),
      op("4", "2026-11-24T18:20:00Z", "timer", { itemId: "e1", groupId: "main", seconds: 900 }),
    ]);
    // Sorted by device time: 1, 4, 2, 3.
    expect(r.map((x) => [x.opId, x.result])).toEqual([
      ["1", "applied"],
      ["4", "applied"],
      ["2", "applied"],
      ["3", "rejected"],
    ]);
    expect(
      await core.applyFieldOps([op("1", "2026-11-24T18:05:00Z", "attendance", { playerId: a.id, status: "absent" })]),
    ).toEqual([{ opId: "1", result: "duplicate" }]);
    await core.applyFieldOps([op("5", "2026-11-24T18:01:00Z", "attendance", { playerId: a.id, status: "absent" })]);
    expect((await core.listAttendance(ev.id))[0]).toMatchObject({ status: "late", rpe: 7 });
    expect(await core.listTimers(ev.id)).toEqual([{ eventId: ev.id, itemId: "e1", groupId: "main", seconds: 900 }]);
  });
});

describe("method and weeks in memory", () => {
  it("keeps the method and the week, Monday only, with Train", async () => {
    const core = new MemoryCoreData("u", undefined, [{ module: "train", tier: "pro" }]);
    const org = await core.ensurePersonalOrg();
    const team = await core.createTeam(org, { name: "U19", season: "2026/27" });
    expect((await core.getTrainProfile(team.id)).finalGame).toBe(15);
    const profile = await core.getTrainProfile(team.id);
    await core.saveTrainProfile(team.id, { ...profile, level: "Dilettanti", finalGame: 20 });
    expect(await core.getTrainProfile(team.id)).toMatchObject({ level: "Dilettanti", finalGame: 20 });
    const week = await core.saveTrainWeek(team.id, "2026-11-16", { plan: { ...EMPTY_WEEK_PLAN, idea: "Uscita a 3" } });
    expect(week.plan.idea).toBe("Uscita a 3");
    await core.saveTrainWeek(team.id, "2026-11-16", { review: { goalsFor: 2, rpe: 7 } as never });
    const [stored] = await core.listTrainWeeks(team.id, "2026-11-09", "2026-11-23");
    expect(stored).toMatchObject({ plan: { idea: "Uscita a 3" }, review: { goalsFor: 2, rpe: 7 } });
    await expect(core.saveTrainWeek(team.id, "2026-11-17", {})).rejects.toThrow("lunedì");
    const noTrain = new MemoryCoreData("v", undefined, BOARD_ONLY);
    await expect(noTrain.saveTrainProfile(team.id, profile)).rejects.toThrow("Train");
  });
});

describe("assistant's conversation in memory", () => {
  it("keeps the last messages, only valid ones", async () => {
    const core = new MemoryCoreData();
    expect(await core.getChat("t")).toEqual([]);
    const many = Array.from(
      { length: 70 },
      (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `m${i}` }) as const,
    );
    await core.saveChat("t", [...many, { role: "system", content: "x" } as never, { role: "user", content: "" }]);
    const chat = await core.getChat("t");
    expect(chat).toHaveLength(60);
    expect(chat.at(-1)).toEqual({ role: "assistant", content: "m69" });
  });

  it("keeps every conversation with its title, newest first, at most 30", async () => {
    let clock = 0;
    const core = new MemoryCoreData("u", () => new Date(Date.UTC(2026, 10, 23, 9, 0, clock++)).toISOString());
    const a = await core.saveChatThread("t", [{ role: "user", content: "  Come   va il carico?\n" }]);
    expect(a.title).toBe("Come va il carico?");
    const b = await core.saveChatThread("t", [{ role: "user", content: "Rientri" }]);
    await core.saveChatThread(
      "t",
      [
        { role: "user", content: "Come va il carico?" },
        { role: "assistant", content: "Bene" },
      ],
      a.id,
    );
    expect((await core.listChatThreads("t")).map((c) => c.id)).toEqual([a.id, b.id]);
    expect((await core.getChatThread(a.id))?.messages).toHaveLength(2);
    expect(await core.listChatThreads("other")).toEqual([]);
    for (let i = 0; i < 31; i++) await core.saveChatThread("t", [{ role: "user", content: `q${i}` }]);
    const list = await core.listChatThreads("t");
    expect(list).toHaveLength(30);
    expect(list.some((c) => c.id === b.id)).toBe(false);
    await core.deleteChatThread(list[0]!.id);
    expect(await core.getChatThread(list[0]!.id)).toBeNull();
  });
});

describe("match plan in memory", () => {
  it("keeps the plan of a match only, in range", async () => {
    const core = new MemoryCoreData("u", undefined, [{ module: "squad", tier: "pro" }]);
    const org = await core.ensurePersonalOrg();
    const team = await core.createTeam(org, { name: "U19", season: "2026/27" });
    const m = await core.createEvent(team.id, { kind: "match", startsAt: "2026-11-28T15:30:00+01:00" });
    const t = await core.createEvent(team.id, { kind: "training", startsAt: "2026-11-26T18:00:00+01:00" });
    expect(await core.getMatchPlan(m.id)).toBeNull();
    await core.saveMatchPlan(m.id, {
      schema: "match-plan/1",
      labels: { p1: "  Nico  ", p2: "" },
      concepts: [{ title: "Quando non abbiamo la palla", text: "Blocco compatto" }],
      diagrams: [
        { id: "d1", title: "Rinvio", section: "play", note: "", board: { schema: "board/2" } },
        { id: "d2" } as never,
      ],
      penalties: ["p6", "p7"],
      notes: "",
      junk: 1,
    } as never);
    const plan = (await core.getMatchPlan(m.id))!;
    expect(plan.labels).toEqual({ p1: "Nico" });
    expect(plan.diagrams.map((d) => d.id)).toEqual(["d1"]);
    expect(plan.penalties).toEqual(["p6", "p7"]);
    expect("junk" in plan).toBe(false);
    await expect(core.saveMatchPlan(t.id, plan)).rejects.toThrow();
  });
});

describe("how the exercises went, and the library's uses", () => {
  it("keeps the outcome beside the session and counts the uses of the held sessions", async () => {
    const core = new MemoryCoreData("u", () => "2026-11-20T12:00:00.000Z", [
      { module: "train", tier: "pro" },
      { module: "board", tier: "pro" },
    ]);
    const org = await core.ensurePersonalOrg();
    const team = await core.createTeam(org, { name: "U17", season: "2026/27" });
    const player = await core.createPlayer(team.id, { lastName: "Uno" });
    const drill = await core.saveDrill(org, {
      name: "Rondo 5c2",
      category: null,
      phase: "iniziale",
      minutes: 15,
      exercise: {},
      board: null,
    });
    const doc = {
      schema: "session/2",
      groups: [
        {
          id: "main",
          name: "Principale",
          kind: "main",
          playerIds: "rest",
          items: [{ id: "e1", name: "Rondo 5c2", drillId: drill.id }],
        },
      ],
    } as never;
    const held = async (startsAt: string, present: boolean) => {
      const e = await core.createEvent(team.id, { kind: "training", startsAt });
      await core.saveSession(e.id, { md: null, plannedRpe: null, focus: "", doc });
      if (present)
        await core.setAttendance(e.id, [{ playerId: player.id, status: "present", rpe: null, minutes: null }]);
      return e.id;
    };
    const a = await held("2026-11-02T18:00:00+01:00", true);
    const b = await held("2026-11-09T18:00:00+01:00", true);
    const skipped = await held("2026-11-16T18:00:00+01:00", true);
    await held("2026-11-17T18:00:00+01:00", false);
    await held("2026-12-01T18:00:00+01:00", true);
    await core.saveSessionOutcome(a, { items: { "main:e1": { rating: "review" }, "bad key": { done: false } } });
    await core.saveSessionOutcome(b, { items: { "main:e1": { done: true, rating: "good" } } });
    await core.saveSessionOutcome(skipped, { items: { "main:e1": { done: false } } });
    const [sa] = await core.listSessions([a]);
    expect(sa!.outcome).toEqual({ items: { "main:e1": { rating: "review" } } });
    // Saving the session again keeps the outcome.
    await core.saveSession(a, { md: "MD-3", plannedRpe: 6, focus: "", doc });
    expect((await core.listSessions([a]))[0]!.outcome?.items["main:e1"]?.rating).toBe("review");
    expect(await core.drillUsage(org)).toEqual([
      { drillId: drill.id, uses: 2, lastUsed: "2026-11-09", rating: "good" },
    ]);
  });
});

describe("models of a week in memory", () => {
  it("are saved by name with their sessions kept in range, only with Train", async () => {
    const core = new MemoryCoreData("u", () => "2026-11-23T10:00:00.000Z", [{ module: "train", tier: "pro" }]);
    const m = await core.saveWeekModel("t", "  Settimana tipo  ", [
      { day: 1, time: "18:30", minutes: 90, title: "Ripresa", md: "MD+2", plannedRpe: 6, focus: "", doc: null },
      { day: 9, time: "x", minutes: 90, title: "", md: null, plannedRpe: null, focus: null, doc: null },
      { day: 3, time: "25:00", minutes: 9999, title: "Durata", md: "MD-3", plannedRpe: 14, focus: null, doc: null },
    ]);
    expect(m.name).toBe("Settimana tipo");
    expect(m.sessions.map((s) => [s.day, s.time, s.minutes, s.plannedRpe])).toEqual([
      [1, "18:30", 90, 6],
      [3, "18:00", 600, 10],
    ]);
    await core.saveWeekModel("t", "Settimana compressa", [], undefined);
    expect((await core.listWeekModels("t")).map((x) => x.name)).toEqual(["Settimana compressa", "Settimana tipo"]);
    await core.deleteWeekModel(m.id);
    expect((await core.listWeekModels("t")).map((x) => x.name)).toEqual(["Settimana compressa"]);
    const free = new MemoryCoreData("u", undefined, BOARD_ONLY);
    await expect(free.saveWeekModel("t", "X", [])).rejects.toThrow("Train");
  });

  it("«Da fare»: written tasks and one row per automatic item", async () => {
    const core = new MemoryCoreData("u", () => "2026-11-24T10:00:00.000Z");
    const task = await core.saveTodo("t", { text: "  Chiamare il magazziniere ", due: "2026-11-25" });
    expect([task.text, task.due, task.key]).toEqual(["Chiamare il magazziniere", "2026-11-25", null]);
    await core.saveTodo("t", { text: task.text!, due: task.due, doneAt: "2026-11-24T11:00:00.000Z" }, task.id);
    await core.saveTodo("t", { key: "result:abc", snoozedUntil: "2026-11-25" });
    const ignored = await core.saveTodo("t", { key: "result:abc", doneAt: "2026-11-24T12:00:00.000Z" });
    const list = await core.listTodos("t");
    expect(list).toHaveLength(2);
    expect(list.find((x) => x.key)).toMatchObject({ id: ignored.id, snoozedUntil: null });
    expect(list.find((x) => x.text)?.doneAt).toBe("2026-11-24T11:00:00.000Z");
    await expect(core.saveTodo("t", { text: "   " })).rejects.toThrow("Scrivi");
    await expect(core.saveTodo("t", { key: "Result: x" })).rejects.toThrow("non riconosciuta");
    await core.deleteTodo(task.id);
    expect(await core.listTodos("t")).toHaveLength(1);
    expect(await core.listTodos("altra")).toEqual([]);
  });
});

// C2: two devices never overwrite each other in silence (same rules as the database, supabase.versions.test.ts).
describe("versions of the saves in memory", () => {
  async function setup() {
    const core = new MemoryCoreData("u", undefined, [
      { module: "train", tier: "pro" },
      { module: "squad", tier: "pro" },
    ]);
    const org = await core.ensurePersonalOrg();
    const team = await core.createTeam(org, { name: "U19", season: "2026/27" });
    const tr = await core.createEvent(team.id, { kind: "training", startsAt: "2026-11-24T18:00:00+01:00" });
    const m = await core.createEvent(team.id, { kind: "match", startsAt: "2026-11-29T15:00:00+01:00" });
    return { core, team, tr, m };
  }

  it("session: a first save, then each save on the version read; a stale one is a conflict", async () => {
    const { core, tr } = await setup();
    const first = await core.saveSession(tr.id, { md: "MD-3", focus: "Uscita" }, null);
    expect(first.version).toBe(1);
    await expect(core.saveSession(tr.id, { md: "MD-3", focus: "Altro" }, null)).rejects.toBeInstanceOf(ConflictError);
    const second = await core.saveSession(tr.id, { md: "MD-3", focus: "Uscita a 3" }, 1);
    expect(second.version).toBe(2);
    // The other device still holds version 1: refused, nothing lost.
    await expect(core.saveSession(tr.id, { md: "MD-2", focus: "Sovrascritta" }, 1)).rejects.toThrow(
      coreStrings.errors.conflict,
    );
    expect((await core.listSessions([tr.id]))[0]).toMatchObject({ focus: "Uscita a 3", version: 2 });
    // «Tieni la mia»: saved on the version now stored.
    expect((await core.saveSession(tr.id, { md: "MD-2", focus: "Mia" }, 2)).version).toBe(3);
  });

  it("session: the outcome of the exercises does not raise the version of the document", async () => {
    const { core, tr } = await setup();
    await core.saveSession(tr.id, { md: "MD-3" }, null);
    await core.saveSessionOutcome(tr.id, { items: { "main:e1": { rating: "good" } } });
    const player = await core.createPlayer((await core.listTeams())[0]!.id, { lastName: "Giocatore Uno" });
    await core.setAttendance(tr.id, [{ playerId: player.id, status: "present" }]);
    expect((await core.listSessions([tr.id]))[0]!.version).toBe(1);
    expect((await core.saveSession(tr.id, { md: "MD-2" }, 1)).version).toBe(2);
  });

  it("week: plan and review on the version read", async () => {
    const { core, team } = await setup();
    const w1 = await core.saveTrainWeek(team.id, "2026-11-23", { plan: { ...EMPTY_WEEK_PLAN, idea: "A" } }, null);
    expect(w1.version).toBe(1);
    const w2 = await core.saveTrainWeek(team.id, "2026-11-23", { review: null }, 1);
    expect(w2.version).toBe(1); // nothing changed
    const w3 = await core.saveTrainWeek(team.id, "2026-11-23", { plan: { ...EMPTY_WEEK_PLAN, idea: "B" } }, 1);
    expect(w3.version).toBe(2);
    await expect(
      core.saveTrainWeek(team.id, "2026-11-23", { plan: { ...EMPTY_WEEK_PLAN, idea: "C" } }, 1),
    ).rejects.toBeInstanceOf(ConflictError);
    expect((await core.listTrainWeeks(team.id, "2026-11-23", "2026-11-23"))[0]).toMatchObject({ version: 2 });
  });

  it("match plan: loaded with its version, saved on it", async () => {
    const { core, m } = await setup();
    expect(await core.loadMatchPlan(m.id)).toBeNull();
    const plan = readMatchPlan(null, [{ title: "Pressione", text: "" }]);
    expect((await core.saveMatchPlan(m.id, plan, null)).version).toBe(1);
    expect((await core.saveMatchPlan(m.id, { ...plan, notes: "alta" }, 1)).version).toBe(2);
    await expect(core.saveMatchPlan(m.id, { ...plan, notes: "bassa" }, 1)).rejects.toBeInstanceOf(ConflictError);
    expect(await core.loadMatchPlan(m.id)).toMatchObject({ version: 2, plan: { notes: "alta" } });
  });

  it("imports and restores write without the check", async () => {
    const { core, tr } = await setup();
    await core.saveSession(tr.id, { md: "MD-3" }, null);
    expect((await core.saveSession(tr.id, { md: "MD-1" })).version).toBe(2);
  });
});

describe("deleting the account in memory (C7)", () => {
  it("leaves nothing behind: organisations, teams, players, sessions", async () => {
    const core = new MemoryCoreData("u", undefined, [{ module: "train", tier: "pro" }]);
    const org = await core.ensurePersonalOrg();
    const team = await core.createTeam(org, { name: "U19", season: "2026/27" });
    await core.createPlayer(team.id, { lastName: "Giocatore Uno" });
    await core.deleteMyAccount();
    expect(await core.listOrgs()).toEqual([]);
    expect(await core.listTeams()).toEqual([]);
    expect(await core.listPlayers(team.id)).toEqual([]);
  });
});
