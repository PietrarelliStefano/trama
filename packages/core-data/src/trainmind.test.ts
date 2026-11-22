/** Import of a TrainMind classic backup (anonymous, invented data): plan, write, read back, compare. */
import { describe, expect, it } from "vitest";
import { MemoryCoreData } from "./memory";
import { applyContent, applyImport, compareImport, planImport, readImported, type TrainMindBackup } from "./trainmind";

const toIso = (date: string, time: string) => `${date}T${time}:00+01:00`;

/** A small season of an invented team, in TrainMind's backup format. */
function backup(): TrainMindBackup {
  return {
    app: "TrainMind",
    v: 1,
    esportato: "2026-11-20T10:00:00.000Z",
    collections: {
      squadra: {
        info: {
          nome: "Juniores Prova",
          categoria: "Juniores regionale",
          matchDay: 6,
          giorni: [1, 3, 4],
          orari: { 1: "18:30", 3: "18:30", 4: "19:00" },
          livello: "Settore giovanile",
          sistemi: [{ nome: "1-4-3-3", stato: "in costruzione", uso: "base" }],
          priorita: { transNeg: "alta" },
          regole: { spazio: false },
        },
        classifica: {
          aggiornata: "Dopo la 10ª giornata",
          righe: [
            { squadra: "Squadra Alfa", pt: 22, g: 10, v: 7, n: 1, p: 2, gf: 20, gs: 9 },
            { squadra: "Juniores Prova", pt: 7, g: 10, v: 2, n: 1, p: 7, gf: 20, gs: 27, nostra: true },
          ],
        },
      },
      giocatori: {
        g1: {
          nome: "Nome Uno",
          nascita: "2008",
          ruolo: "POR",
          pos1: "",
          pos2: "",
          piede: "destro",
          stato: "disponibile",
        },
        g2: {
          nome: "Nome Due",
          nascita: "2008",
          ruolo: "DIF",
          pos1: "Difensore centrale",
          pos2: "Terzino",
          piede: "sinistro",
          stato: "infortunato",
          rientro: "2026-12-01",
          note: "da non importare",
        },
        g3: {
          nome: "Tre",
          nascita: "",
          ruolo: "CEN",
          pos1: "Mediano",
          pos2: "",
          piede: "ambidestro",
          stato: "squalificato",
        },
        g4: {
          nome: "Nome Quattro Composto",
          nascita: "2009",
          ruolo: "ATT",
          pos1: "Ala destra",
          pos2: "",
          piede: "",
          stato: "acciaccato",
        },
      },
      partite: {
        m1: {
          data: "2026-11-15",
          ora: "14:30",
          avversario: "Avversaria Uno",
          casa: true,
          competizione: "Campionato",
          golFatti: "2",
          golSubiti: "1",
          giocata: true,
        },
        m2: {
          data: "2026-11-22",
          ora: "",
          avversario: "Avversaria Due",
          casa: false,
          competizione: "Campionato",
          golFatti: "",
          golSubiti: "",
          giocata: false,
        },
      },
      settimane: {
        "2026-11-09": {
          id: "2026-11-09",
          matchDay: 6,
          rpePartita: 8,
          ideaPartita: "Pressione alta sul loro terzino",
          feedback: { minuti: { g1: "90", g2: "75", g4: "15", g3: "" }, idea: "sì", fasi: { difensiva: { voto: 4 } } },
          sessioni: [
            {
              giorno: 1,
              titolo: "Tensione · MD+2",
              md: "MD+2",
              focus: "Riaggressione",
              note: "Campo B",
              durata: 80,
              rpe: 6,
              done: true,
              rpeReale: 7,
              presenti: ["g1", "g2", "g4"],
              ospiti: [{ id: "ospite-1", nome: "Ospite Uno", ospite: true, posizione: "Mediano", pos1: "Mediano" }],
              esercizi: [
                {
                  nome: "Rondo 4c2",
                  fase: "iniziale",
                  durata: 15,
                  giocatori: "4c2",
                  coaching: "Corpo aperto",
                  schema: { campo: "meta", w: 52.5, h: 68, el: [{ k: "A", x: 10, y: 10 }] },
                  salva: false,
                  svolto: true,
                },
              ],
              squadreSeduta: {
                n: 2,
                squadre: [
                  { nome: "Rossi", ids: ["g1"], sub: { A: ["g1"], B: [] }, portieri: ["gx"] },
                  { nome: "Blu", ids: ["g2", "g4"], sub: { A: ["g2"], B: ["g4"] }, portieri: [] },
                ],
              },
            },
            {
              giorno: 3,
              titolo: "Durata · MD-3",
              durata: 90,
              rpe: 8,
              done: true,
              rpeReale: 8,
              presenti: ["g1", "g2", "g3", "g4"],
            },
            { giorno: 4, titolo: "Velocità · MD-2", durata: 65, rpe: 5, done: false, rpeReale: null, presenti: null },
          ],
        },
        "2026-11-16": {
          id: "2026-11-16",
          sessioni: [
            { giorno: 1, titolo: "Ripresa", durata: 75, rpe: 6, done: true, rpeReale: 6, presenti: ["g1", "g3"] },
            {
              giorno: 3,
              titolo: "Durata",
              durata: 90,
              rpe: 8,
              done: true,
              rpeReale: 9,
              presenti: ["g1", "g2", "g3", "g4"],
            },
          ],
        },
      },
      esercizi: {
        e1: { nome: "Possesso 6c3", cat: "possesso", fase: "centrale", durata: 20, spazio: "30×30", usi: 3 },
      },
    },
  };
}

describe("TrainMind classic backup → core", () => {
  it("plans team, squad, availability, matches and sessions", () => {
    const plan = planImport(backup());
    expect(plan.team).toEqual({
      name: "Juniores Prova",
      season: "2026/27",
      category: "Juniores regionale",
      matchWeekday: 7,
    });
    expect(plan.players.map((p) => [p.firstName, p.lastName, p.positions, p.foot, p.birthYear])).toEqual([
      ["Nome", "Uno", ["Portiere"], "right", 2008],
      ["Nome", "Due", ["Difensore centrale", "Terzino"], "left", 2008],
      [null, "Tre", ["Mediano"], "both", null],
      ["Nome", "Quattro Composto", ["Ala destra"], null, 2009],
    ]);
    expect(plan.players.map((p) => p.availability)).toEqual([
      null,
      { status: "injured", fromDate: "2026-11-20", toDate: "2026-12-01" },
      { status: "suspended", fromDate: "2026-11-20", toDate: null },
      { status: "doubtful", fromDate: "2026-11-20", toDate: null },
    ]);
    const matches = plan.events.filter((e) => e.kind === "match");
    expect(matches.map((e) => [e.date, e.time, e.match])).toEqual([
      [
        "2026-11-15",
        "14:30",
        { home: true, opponent: "Avversaria Uno", competition: "Campionato", goalsFor: 2, goalsAgainst: 1 },
      ],
      ["2026-11-22", "15:00", { home: false, opponent: "Avversaria Due", competition: "Campionato" }],
    ]);
    const trainings = plan.events.filter((e) => e.kind === "training");
    expect(trainings.map((e) => `${e.date} ${e.time}`)).toEqual([
      "2026-11-10 18:30",
      "2026-11-12 18:30",
      "2026-11-13 19:00",
      "2026-11-17 18:30",
      "2026-11-19 18:30",
    ]);
    // Attendance only for the sessions TrainMind counts (done, attendance taken): 4 sessions × 4 players.
    expect(plan.attendance.filter((a) => a.minutes === null)).toHaveLength(16);
    // Match minutes and RPE on the match of the first week (from the list of matches).
    expect(
      plan.attendance.filter((a) => a.eventKey === "partita:m1").map((a) => [a.playerKey, a.minutes, a.rpe]),
    ).toEqual([
      ["g1", 90, 8],
      ["g2", 75, 8],
      ["g4", 15, 8],
    ]);
    expect(plan.warnings).toEqual([
      "Note libere dei giocatori non importate (1): possono contenere dati sulla salute.",
    ]);
  });

  it("writes into the core and reads back the same attendance and loads as TrainMind", async () => {
    const core = new MemoryCoreData("u", undefined, [
      { module: "board", tier: "free" },
      { module: "train", tier: "pro" },
    ]);
    const org = await core.ensurePersonalOrg();
    const raw = backup();
    const plan = planImport(raw);
    const steps: number[] = [];
    const { teamId, playerIds, events, warnings } = await applyImport(core, org, plan, toIso, (done) =>
      steps.push(done),
    );
    expect(warnings).toEqual([]);
    expect(steps.at(-1)).toBe(plan.players.length + plan.events.length + plan.drills.length + 1);
    // The team's method and the week's plan and review.
    const profile = await core.getTrainProfile(teamId);
    expect(profile).toMatchObject({ level: "Settore giovanile", phases: { transition_neg: { priority: "high" } } });
    expect(profile.systems[0]).toEqual({ name: "1-4-3-3", use: "base", stage: "building" });
    expect(profile.rules.space).toBe(false);
    const [week] = await core.listTrainWeeks(teamId, "2026-11-09", "2026-11-09");
    expect(week?.plan.idea).toBe("Pressione alta sul loro terzino");
    expect(week?.review).toMatchObject({ idea: "yes", rpe: 8, phases: { non_possession: { vote: 4, note: "" } } });
    expect(JSON.stringify(week)).not.toContain("g1");
    const table = await core.getStandings(teamId);
    expect(table?.updated).toBe("Dopo la 10ª giornata");
    expect(table?.rows[1]).toMatchObject({ team: "Juniores Prova", points: 7, goalsAgainst: 27, ours: true });
    // Content of the sessions and personal drills.
    const tension = events.find((e) => e.title === "Tensione · MD+2")!;
    const [session] = await core.listSessions([tension.id]);
    expect(session).toMatchObject({ md: "MD+2", plannedRpe: 6, focus: "Riaggressione" });
    const doc = session!.doc as {
      schema: string;
      groups: { items: { name: string; schema?: unknown }[] }[];
      notes: string;
      teams: unknown[];
    };
    expect(doc.schema).toBe("session/2");
    const items = doc.groups[0]!.items;
    expect(items.map((e) => e.name)).toEqual(["Rondo 4c2"]);
    expect(items[0]!.schema).toBeTruthy();
    expect(doc.notes).toBe("Campo B");
    // Teams with the new ids; a goalkeeper no longer in the squad is dropped.
    expect(doc.teams).toEqual([
      { ids: [playerIds.get("g1")], sub: { A: [playerIds.get("g1")], B: [] }, goalkeepers: [] },
      {
        ids: [playerIds.get("g2"), playerIds.get("g4")],
        sub: { A: [playerIds.get("g2")], B: [playerIds.get("g4")] },
        goalkeepers: [],
      },
    ]);
    const drills = await core.listDrills(org);
    expect(drills).toHaveLength(1);
    expect(drills[0]).toMatchObject({ name: "Possesso 6c3", category: "possesso", phase: "centrale", minutes: 20 });
    expect(drills[0]!.exercise).toMatchObject({ space: "30×30" });
    expect(await core.listPlayers(teamId)).toHaveLength(4);
    expect((await core.listAvailability([...playerIds.values()])).map((a) => a.status).sort()).toEqual([
      "doubtful",
      "injured",
      "suspended",
    ]);

    const stored = await readImported(core, teamId, plan, playerIds);
    const cmp = compareImport(raw, stored);
    expect(cmp.same).toBe(true);
    expect(cmp.players.map((p) => [p.name, p.classic])).toEqual([
      ["Nome Uno", "4/4 (100%)"],
      ["Nome Due", "3/4 (75%)"],
      ["Tre", "3/4 (75%)"],
      ["Nome Quattro Composto", "3/4 (75%)"],
    ]);
    // Week 1: 7×80 + 8×90 + match 8×95 = 2040; week 2: 6×75 + 9×90 = 1260.
    expect(cmp.weeks).toEqual([
      { week: "2026-11-09", classic: 2040, imported: 2040, same: true },
      { week: "2026-11-16", classic: 1260, imported: 1260, same: true },
    ]);
  });

  it("completes a team imported before the content was carried over, once", async () => {
    const core = new MemoryCoreData("u", undefined, [
      { module: "board", tier: "free" },
      { module: "train", tier: "pro" },
    ]);
    const org = await core.ensurePersonalOrg();
    const plan = planImport(backup());
    // As the import of block 4: no content.
    const { teamId, events } = await applyImport(
      {
        ...core,
        createTeam: core.createTeam.bind(core),
        createPlayer: core.createPlayer.bind(core),
        addAvailability: core.addAvailability.bind(core),
        createEvent: core.createEvent.bind(core),
        setAttendance: core.setAttendance.bind(core),
      },
      org,
      plan,
      toIso,
    );
    expect(await core.listSessions(events.map((e) => e.id))).toEqual([]);
    expect(plan.sessions.find((x) => x.guests.length)?.guests).toEqual([
      { name: "Ospite Uno", positions: ["Mediano"] },
    ]);
    expect(await applyContent(core, org, teamId, plan)).toEqual({ sessions: 5, drills: 1, guests: 1, warnings: [] });
    expect((await core.getTrainProfile(teamId)).level).toBe("Settore giovanile");
    expect(await core.listTrainWeeks(teamId, "2026-11-09", "2026-11-16")).toHaveLength(1);
    const tension = events.find((e) => e.title === "Tensione · MD+2")!;
    const doc = (await core.listSessions([tension.id]))[0]!.doc as { teams: { ids: string[] }[] };
    expect(doc.teams[1]!.ids).toHaveLength(2);
    expect((await core.listGuests([tension.id])).map((g) => g.name)).toEqual(["Ospite Uno"]);
    // Once: guests are added only where the session has none.
    expect(await applyContent(core, org, teamId, plan)).toEqual({ sessions: 0, drills: 0, guests: 0, warnings: [] });
  });

  it("does not duplicate events when the same backup is imported into the same team again", async () => {
    const core = new MemoryCoreData();
    const org = await core.ensurePersonalOrg();
    const plan = planImport(backup());
    const { teamId } = await applyImport(core, org, plan, toIso);
    const team = (await core.listTeams(org)).find((t) => t.id === teamId)!;
    // A second run against the same team would hit the import ids.
    await expect(
      core.createEvent(team.id, {
        kind: "training",
        startsAt: toIso("2026-11-10", "18:30"),
        source: "trainmind",
        sourceUid: plan.events.find((e) => e.kind === "training")!.key,
      }),
    ).rejects.toThrow("Esiste già");
  });

  it("says when a load cannot be rebuilt, and the comparison shows it", async () => {
    const raw = backup();
    const week = raw.collections.settimane!["2026-11-16"]!;
    (week.sessioni as Record<string, unknown>[]).push({
      giorno: 4,
      titolo: "Senza presenze",
      durata: 60,
      rpe: 5,
      done: true,
      rpeReale: 5,
      presenti: null,
    });
    const plan = planImport(raw);
    expect(plan.warnings).toContain(
      "Sedute fatte con RPE ma senza presenze (1): il loro carico non si può ricostruire.",
    );
    const cmp = compareImport(raw, plan);
    expect(cmp.same).toBe(false);
    expect(cmp.weeks.find((w) => w.week === "2026-11-16")).toEqual({
      week: "2026-11-16",
      classic: 1560,
      imported: 1260,
      same: false,
    });
  });

  it("refuses a file that is not a TrainMind backup", () => {
    expect(() => planImport({ foo: 1 })).toThrow("non è un backup di TrainMind");
  });
});
