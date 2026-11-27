/** AI of Trama Train: never names towards the AI (contract check and anonymous context), drafts kept in range. */
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_PROFILE, EMPTY_WEEK_PLAN } from "@trama/method";
import {
  EXERCISE_SCHEMA,
  findNames,
  dataOf,
  methodPrompt,
  readDrawing,
  readExerciseDraft,
  readReviewAnalysis,
  readWeekDraft,
  SESSION_SCHEMA,
  userPrompt,
  WEEK_SCHEMA,
} from "../../../../api/_ai/contract";
import { checkRequest, defaultDesignDays, describeExercise, withDrawing, withStartEnd } from "./drafts";
import { core } from "../../../store";
import { aiContext, scrubNames } from "./context";
import { aiContextSchema } from "../../../../api/_ai/limits";

// The core in memory, without the browser's archive (no IndexedDB under Node).
vi.mock("../../../store", async () => {
  const { MemoryCoreData } = await import("@trama/core-data");
  return { core: new MemoryCoreData(undefined, undefined, [{ module: "train", tier: "pro" }]), supabase: null };
});

describe("never names towards the AI", () => {
  it("finds a player's name in a request, whole words, accents and case ignored", () => {
    const names = ["Rossi", "Mario", "Mario Rossi", "Li"];
    expect(findNames("Come sta ROSSI dopo la partita?", names)).toEqual(["Rossi"]);
    expect(findNames("Esercizio per il terzo uomo, Rossetti escluso", names)).toEqual([]);
    expect(findNames("carico di Mário Rossi", names)).toEqual(["Rossi", "Mario", "Mario Rossi"]);
    // Too short to tell apart from ordinary words.
    expect(findNames("li ho visti stanchi", names)).toEqual([]);
  });

  it("the picture of the week carries counts and numbers, never the squad's names", async () => {
    const org = await core.ensurePersonalOrg();
    const team = await core.createTeam(org, { name: "U19 Prova", season: "2026/27", matchWeekday: 7 });
    for (const lastName of ["Cognomeuno", "Cognomedue"])
      await core.createPlayer(team.id, { firstName: "Nomeprova", lastName });
    await core.createEvent(team.id, {
      kind: "match",
      startsAt: "2026-11-22T15:00:00+01:00",
      match: { opponent: "Avversaria" },
    });
    const ctx = await aiContext(team, "2026-11-16");
    const text = JSON.stringify(ctx);
    expect(ctx.team.squadSize).toBe(2);
    expect(findNames(text, ["Cognomeuno", "Cognomedue", "Nomeprova"])).toEqual([]);
    expect(ctx.week.md[6]).toBe("MD");
    expect(ctx.library.length).toBeGreaterThan(10);
  });
});

describe("drafts of the AI", () => {
  it("keeps days, RPE and minutes in range", () => {
    const d = readWeekDraft({
      observations: ["a"],
      principles: [],
      days: [
        {
          day: 1,
          md: "MD+2",
          title: "T",
          focus: "",
          plannedRpe: 14,
          minutes: 500,
          exercises: [{ libraryId: null, name: "X", phase: "boh", minutes: 0 }],
        },
        { day: 9, md: "MD", title: "", focus: "", plannedRpe: 5, minutes: 60, exercises: [] },
      ],
    })!;
    expect(d.days).toHaveLength(1);
    expect(d.days[0]).toMatchObject({ plannedRpe: 10, minutes: 240 });
    expect(d.days[0]!.exercises[0]).toMatchObject({ phase: "centrale", minutes: 10 });
    expect(readWeekDraft({})).toBeNull();
  });
});

describe("groups by staff function (F11)", () => {
  it("the fitness coach changes the recovery groups, the goalkeeping coach the goalkeepers, the assistant all", async () => {
    const { sessionScope } = await import("../groups");
    const m = (staffFunction: string | null, role = "staff") =>
      ({ id: "m", orgId: "o", teamId: "t", userId: "u", role, staffFunction, displayName: null }) as never;
    expect(sessionScope([m("fitness")], "t", "u")).toEqual(["recovery"]);
    expect(sessionScope([m("goalkeeping")], "t", "u")).toEqual(["goalkeepers"]);
    expect(sessionScope([m("assistant")], "t", "u")).toBeNull();
    expect(sessionScope([m(null, "owner")], "t", "u")).toBeNull();
    expect(sessionScope([m("analyst")], "t", "u")).toEqual([]);
  });
});

describe("the coach's method in the prompts", () => {
  it("removes the squad's names from the coach's texts, whole words, accents ignored", () => {
    const players = [{ firstName: "Nicolò", lastName: "Cognomeuno" }];
    const out = scrubNames(
      { notes: "Cognomeuno e NICOLO stanchi; Cognomeunoni no", list: ["nicolò cognomeuno ok"], n: 3 },
      players,
    );
    expect(out).toEqual({
      notes: "un giocatore e un giocatore stanchi; Cognomeunoni no",
      list: ["un giocatore ok"],
      n: 3,
    });
  });

  it("the week's context carries the method, the plan and the review, without names", async () => {
    const org = await core.ensurePersonalOrg();
    const team = await core.createTeam(org, { name: "U17 Metodo", season: "2026/27" });
    await core.createPlayer(team.id, { firstName: "Nomeprova", lastName: "Cognometre", positions: ["Portiere"] });
    await core.createPlayer(team.id, { lastName: "Cognomequattro" });
    await core.saveTrainProfile(team.id, { ...DEFAULT_PROFILE, notes: "Cognometre para tutto", level: "Regionale" });
    await core.saveTrainWeek(team.id, "2026-11-16", {
      plan: { ...EMPTY_WEEK_PLAN, idea: "Uscita a 3", matchSystem: "1-4-3-3" },
    });
    const ctx = await aiContext(team, "2026-11-16");
    expect(ctx.available).toEqual({ field: 1, goalkeepers: 1, limited: 0 });
    expect(ctx.method?.level).toBe("Regionale");
    expect(ctx.method?.notes).toBe("un giocatore para tutto");
    expect(ctx.plan?.idea).toBe("Uscita a 3");
    expect(findNames(JSON.stringify(ctx), ["Cognometre", "Cognomequattro", "Nomeprova"])).toEqual([]);
    // The function accepts it as it is (C1: only the fields of AiContext, within their caps).
    expect(aiContextSchema.safeParse(JSON.parse(JSON.stringify(ctx))).success).toBe(true);
    const next = await aiContext(team, "2026-11-16", { next: true });
    expect(aiContextSchema.safeParse(JSON.parse(JSON.stringify(next))).success).toBe(true);
  });

  it("writes TrainMind's rules and lets the coach switch them off", () => {
    const base = {
      team: { category: "U19", season: "2026/27", squadSize: 20, available: 18, unavailable: {} },
      week: {
        monday: "2026-11-16",
        compressed: false,
        md: [],
        events: [
          {
            day: 0,
            kind: "training",
            md: "MD+2",
            title: null,
            minutes: 90,
            plannedRpe: null,
            focus: null,
            present: 0,
            meanRpe: null,
            exercises: [],
          },
          {
            day: 3,
            kind: "training",
            md: "MD-2",
            title: null,
            minutes: 90,
            plannedRpe: null,
            focus: null,
            present: 0,
            meanRpe: null,
            exercises: [],
          },
          {
            day: 5,
            kind: "match",
            md: "MD",
            title: null,
            minutes: 90,
            plannedRpe: null,
            focus: null,
            present: 0,
            meanRpe: null,
            exercises: [],
            opponent: "Avversaria",
          },
        ],
      },
      loads: { plannedWeek: 0, realWeek: 0, previousRealWeek: null, monotony: null },
      readiness: { red: 0, yellow: 0, green: 0, grey: 0 },
      cycle: null,
      model: [],
      coverage: [],
      library: [],
      available: { field: 16, goalkeepers: 2 },
      plan: { ...EMPTY_WEEK_PLAN, matchSystem: "1-4-2-3-1", opponentSystem: "1-3-5-2", idea: "Pressione sul terzino" },
    } as const;
    const method = {
      ...DEFAULT_PROFILE,
      systems: [{ name: "1-4-2-3-1", use: "base", stage: "building" as const }],
      dayStyles: { "0": "Tensione: si va forte" },
      phases: { transition_neg: { want: 'Riaggressione 5"', today: "Si guarda la palla", priority: "high" as const } },
    };
    const on = methodPrompt({ ...base, method } as never, "week");
    expect(on).toContain("SISTEMA DELLA SETTIMANA: 1-4-2-3-1");
    expect(on).toContain("TITOLARI contro RISERVE");
    expect(on).toContain("giovedì");
    expect(on).toContain("(1-3-5-2)");
    expect(on).toContain(
      "IDEA TATTICA DELLA PARTITA (concordata con il mister, guida tutte le sedute): Pressione sul terzino",
    );
    expect(on).toContain("lunedì: Tensione: si va forte");
    expect(on).toContain("SPAZIO PER GIOCATORE");
    expect(on).toContain("Durata (MD-3): giochi e lavori di reparto ampi 150-250");
    expect(on).toContain("PRINCIPI DI PROGETTAZIONE");
    expect(on).toContain("LAVORO CONDIZIONALE");
    expect(on).toContain("l'allenatore è SOLO in campo");
    expect(on).toContain("attivazione di 10'");
    expect(on).toContain("PARTITA (ultimo esercizio");
    expect(on).toContain("16 giocatori di movimento + 2 portieri");
    expect(on.indexOf("Transizione negativa")).toBeLessThan(on.indexOf("Fase offensiva"));
    const rules = Object.fromEntries(Object.keys(method.rules).map((k) => [k, false]));
    const off = methodPrompt(
      { ...base, method: { ...method, rules, fitnessCoach: true, coachAlone: false } } as never,
      "week",
    );
    for (const t of [
      "SISTEMA DELLA SETTIMANA",
      "TITOLARI",
      "IMPOSTAZIONE PREFERITA",
      "SPAZIO PER GIOCATORE",
      "PRINCIPI DI PROGETTAZIONE",
      "LAVORO CONDIZIONALE",
      "SOLO in campo",
      "attivazione di",
      "PARTITA (ultimo",
    ])
      expect(off).not.toContain(t);
    expect(off).toContain("IDEA TATTICA DELLA PARTITA");
  });

  it("the week proposal reads the week being planned and starts from the last match's feedback", () => {
    const ev = (day: number, kind: string) => ({
      day,
      kind,
      md: null,
      title: null,
      minutes: 90,
      plannedRpe: null,
      focus: null,
      present: 0,
      meanRpe: null,
      exercises: [],
    });
    const ctx = {
      team: { category: "U19", season: "2026/27", squadSize: 20, available: 18, unavailable: {} },
      // The context's week: the week of the last match, with its plan and its review.
      week: { monday: "2026-11-16", compressed: false, md: [], events: [ev(1, "training"), ev(6, "match")] },
      plan: { ...EMPTY_WEEK_PLAN, idea: "IDEA SETTIMANA SCORSA", goal: "Uscita dal basso" },
      review: {
        goalsFor: 0,
        goalsAgainst: 2,
        rpe: 8,
        groupState: "",
        idea: "no" as const,
        ideaNote: "",
        phases: { transition_neg: { vote: 1, note: "presi in ripartenza" } },
        worked: "",
        failed: "",
        goals: "",
        notes: "",
        minutes: null,
        ai: null,
      },
      // The week being planned: match on Saturday, trainings on Tuesday and Thursday, its own idea.
      nextWeek: {
        monday: "2026-11-23",
        compressed: false,
        md: [],
        events: [ev(1, "training"), ev(3, "training"), ev(5, "match")],
        plan: { ...EMPTY_WEEK_PLAN, idea: "IDEA DI QUESTA SETTIMANA", opponentSystem: "1-3-5-2" },
      },
      loads: { plannedWeek: 0, realWeek: 0, previousRealWeek: null, monotony: null },
      readiness: { red: 0, yellow: 0, green: 0, grey: 0 },
      cycle: null,
      model: [],
      coverage: [],
      library: [],
      method: DEFAULT_PROFILE,
    };
    const text = methodPrompt(ctx as never, "week");
    expect(text).toContain("IDEA DI QUESTA SETTIMANA");
    expect(text).not.toContain("IDEA SETTIMANA SCORSA\n");
    // The eve of Saturday's match is Thursday, not the day before the last match.
    expect(text).toContain("prima della partita (giovedì)");
    expect(text).toContain("(1-3-5-2)");
    expect(text).toContain("LA SETTIMANA PARTE DAL FEEDBACK DELLA PARTITA PRECEDENTE");
    expect(text).toContain("risultato 0-2");
    expect(text).toContain('SETTIMANA PRECEDENTE: obiettivo "Uscita dal basso"');
    // The plan of the planned week stays out of the data (it is in the rules, already cleaned).
    expect(JSON.stringify(dataOf(ctx as never))).not.toContain("IDEA DI QUESTA SETTIMANA");
  });

  it("the post-match analysis reads the review and keeps the answer in range", () => {
    const review = {
      goalsFor: 1,
      goalsAgainst: 3,
      rpe: 8,
      groupState: "Giù dopo una sconfitta",
      idea: "partly" as const,
      ideaNote: "il quinto non attacca",
      phases: { transition_neg: { vote: 2, note: "gol presi in ripartenza" } },
      worked: "",
      failed: "",
      goals: "",
      notes: "",
      minutes: { heavy: 9, little: 3, none: 6 },
    };
    const text = methodPrompt(
      { week: { events: [] }, review, plan: { ...EMPTY_WEEK_PLAN, idea: "Uscita a 3" } } as never,
      "review",
    );
    expect(text).toContain("risultato 1-3; RPE 8");
    expect(text).toContain('Idea tattica ("Uscita a 3"): in parte – il quinto non attacca');
    expect(text).toContain("Transizione negativa 2/5 – gol presi in ripartenza");
    expect(text).toContain("9 giocatori molto impiegati");
    expect(readReviewAnalysis({ summary: "Ok", priorities: [1, 2, 3, 4, 5, 6] })?.priorities).toHaveLength(5);
    expect(readReviewAnalysis({})).toBeNull();
  });
});

describe("the AI on single pieces", () => {
  it("exercise and session schemas ask for the drawing (strict schemas drop unknown keys); the week does not", () => {
    const exercise = EXERCISE_SCHEMA.properties.exercise as { required: readonly string[]; properties: object };
    for (const schema of [exercise, SESSION_SCHEMA.properties.exercises.items]) {
      expect(schema.required).toContain("drawing");
      expect(Object.keys(schema.properties)).toEqual(expect.arrayContaining([...schema.required]));
    }
    // A whole week with drawings took minutes (22/11): drawings are asked later, one exercise at a time.
    const week = WEEK_SCHEMA.properties.days.items.properties.exercises.items;
    expect(week.required).not.toContain("drawing");
    expect(Object.keys(week.properties)).not.toContain("drawing");
    expect(Object.keys(week.properties)).toEqual(expect.arrayContaining([...week.required]));
  });

  it("reads one exercise and one drawing, and puts the drawing on the exercise", () => {
    const drawing = { campo: "rett", w: 30, h: 20, el: [{ k: "A", x: 1, y: 2, x2: null, y2: null }] };
    const ex = readExerciseDraft({ exercise: { libraryId: null, drawing, name: "X", phase: "boh", minutes: 500 } });
    expect(ex?.exercise).toMatchObject({ phase: "centrale", minutes: 120, constraints: "", steps: [] });
    expect(readDrawing({ drawing })?.drawing.el).toHaveLength(1);
    expect(readDrawing({ drawing: { ...drawing, el: [] } })).toBeNull();
    const e = withDrawing(
      {
        name: "X",
        phase: "centrale",
        minutes: 10,
        space: "",
        players: "",
        description: "",
        principle: "",
        coaching: "",
        board: {},
      },
      readDrawing({ drawing })!.drawing,
    );
    expect(e.board).toBeUndefined();
    expect(e.schema).toEqual({ campo: "rett", w: 30, h: 20, el: [{ k: "A", x: 1, y: 2 }] });
  });

  it("describes an exercise for the AI and passes the assistant's guidance to the week", () => {
    const text = describeExercise({
      name: "Rondo 4c2",
      phase: "iniziale",
      minutes: 12,
      space: "12x12",
      players: "4c2",
      description: "Due tocchi",
      principle: "",
      coaching: "",
      constraints: "2 tocchi",
      steps: [{ titolo: "Base", giocatori: "4c2", descrizione: "libero" }],
    });
    expect(text).toContain("«Rondo 4c2»; fase iniziale; 12 minuti; spazio 12x12");
    expect(text).toContain("vincoli: 2 tocchi");
    expect(text).toContain("step 1: Base, 4c2, libero");
    expect(userPrompt("week", {} as never, "Più tensione il martedì")).toContain(
      "RICHIESTA DEL MISTER, VINCOLANTE (rispettala in ogni seduta e in ogni esercizio, anche nei numeri, negli spazi e nelle durate che indica): Più tensione il martedì",
    );
    expect(userPrompt("week", {} as never, "")).not.toContain("Indicazioni");
  });
});

describe("the week designed as TrainMind's «Progetta il microciclo»", () => {
  const item = (day: number, extra: Record<string, unknown> = {}) =>
    ({
      event: { id: `e${day}`, kind: "training", startsAt: "", durationMin: 90, title: "Seduta" },
      day,
      session: null,
      rpes: [],
      present: 0,
      realMinutes: null,
      played: [],
      ...extra,
    }) as never;
  const week = (items: unknown[]) =>
    ({
      monday: "2026-11-23",
      items,
      md: ["MD+1", "MD+2", "MD+3", "MD-3", "MD-2", "MD-1", "MD"],
      matchDay: 6,
      compressed: false,
      matchChoice: null,
      teamMatchDay: 6,
    }) as never;

  it("designs by default the training days from today on, never a session already done", () => {
    const w = week([item(1, { present: 12 }), item(3)]);
    // Wednesday 25/11: Tuesday is gone; Thursday and Friday (team's days) stay.
    expect(defaultDesignDays(w, [1, 3, 4], "2026-11-25")).toEqual([3, 4]);
    // The week after: every training day, except the done one.
    expect(defaultDesignDays(w, [1, 3, 4], "2026-11-16")).toEqual([3, 4]);
    expect(defaultDesignDays(week([item(1)]), [1, 3, 4], "2026-11-16")).toEqual([1, 3, 4]);
  });

  it("checks the coach's request on durations, spaces, ball and goals", () => {
    const e = {
      name: "Rondo",
      minutes: 15,
      space: "20x20",
      description: "Passaggio a due tocchi",
      setup: "",
      drawing: { campo: "rett", w: 20, h: 20, el: [{ k: "porta", x: 0, y: 0, x2: null, y2: null }] },
    } as never;
    expect(checkRequest("", e)).toEqual([]);
    expect(checkRequest("esercizi da 12' in 30x20", e)).toEqual([
      "«Rondo»: durata 15' invece di 12'",
      '«Rondo»: spazio "20x20" invece di 30x20',
    ]);
    expect(checkRequest("senza palla e senza porte", e)).toEqual([
      "«Rondo»: la descrizione usa il pallone (Passaggio)".replace("Passaggio", "passaggio"),
      "«Rondo»: il disegno contiene porte",
    ]);
  });

  it("every designed session starts with the activation and ends with a game", () => {
    const es = withStartEnd([{ name: "Possesso 6c6", phase: "centrale", minutes: 30 } as never], "MD-3", 90, {
      activation: 10,
      finalGame: 15,
      rules: DEFAULT_PROFILE.rules,
    });
    expect(es[0]!.phase).toBe("attivazione");
    expect(es.at(-1)!.phase).toBe("finale");
    expect(es.reduce((a, e) => a + Number(e.minutes), 0)).toBe(90);
    const off = withStartEnd([{ name: "Possesso", phase: "centrale", minutes: 30 } as never], "MD-3", 90, {
      activation: 10,
      finalGame: 15,
      rules: { ...DEFAULT_PROFILE.rules, activation: false, finalGame: false },
    });
    expect(off).toHaveLength(1);
  });

  it("the prompt says which sessions to design, which stay, the numbers of each day and the free idea", () => {
    const ev = (day: number, kind: string, extra = {}) => ({
      day,
      kind,
      md: null,
      title: "Ripresa",
      minutes: 90,
      plannedRpe: null,
      focus: null,
      present: 0,
      meanRpe: null,
      exercises: [{ name: "Rondo", phase: "iniziale", minutes: 15 }],
      ...extra,
    });
    const text = methodPrompt(
      {
        team: { category: "U19", season: "2026/27", squadSize: 20, available: 18, unavailable: {} },
        week: { monday: "2026-11-16", compressed: false, md: [], events: [] },
        nextWeek: {
          monday: "2026-11-23",
          compressed: false,
          md: ["MD+1", "MD+2", "MD+3", "MD-3", "MD-2", "MD-1", "MD"],
          events: [ev(1, "training", { meanRpe: 6 }), ev(3, "training"), ev(6, "match")],
        },
        design: {
          days: [3, 4],
          expected: [
            { day: 3, field: 14, goalkeepers: 2 },
            { day: 4, field: 12, goalkeepers: 1 },
          ],
          free: true,
        },
        method: { ...DEFAULT_PROFILE, sessionMinutes: 75 },
        loads: { plannedWeek: 0, realWeek: 0, previousRealWeek: null, monotony: null },
        readiness: { red: 0, yellow: 0, green: 0, grey: 0 },
        cycle: null,
        model: [],
        coverage: [],
        library: [],
      } as never,
      "week",
    );
    expect(text).toContain("SEDUTE DA PROGETTARE: giovedì MD-3, venerdì MD-2");
    expect(text).toContain("SEDUTE CHE RESTANO COME SONO");
    expect(text).toContain("martedì MD+2 (svolta, RPE 6): Ripresa – Rondo");
    expect(text).toContain(
      "giovedì 14 giocatori di movimento + 2 portieri; venerdì 12 giocatori di movimento + 1 portieri",
    );
    expect(text).toContain("le durate degli esercizi sommano a 75'");
    expect(text).toContain("IDEA LIBERA");
    expect(userPrompt("week", { week: { events: [] } } as never, "senza palla")).toContain(
      "RICHIESTA DEL MISTER, VINCOLANTE",
    );
  });
});

describe("«Compila oggi dalle analisi» and the AI drawings switch", () => {
  it("reads «oggi la squadra» per phase, empty where the reviews say nothing", async () => {
    const { readTodayDraft } = await import("../../../../api/_ai/contract");
    expect(readTodayDraft({ phases: { possession: " Costruisce corto ", set_pieces: 3 } })).toEqual({
      phases: {
        possession: "Costruisce corto",
        non_possession: "",
        transition_pos: "",
        transition_neg: "",
        set_pieces: "",
      },
    });
    expect(readTodayDraft({})).toBeNull();
  });

  it("the AI drawings are off unless the coach turns them on (they cost one request each)", async () => {
    const { readProfile } = await import("@trama/method");
    expect(readProfile({}).aiDrawings).toBe(false);
    expect(readProfile({ aiDrawings: true }).aiDrawings).toBe(true);
  });
});

describe("AI drawings on the proposed week (switch in Train › Metodo)", () => {
  it("draws the new exercises without a drawing; library ones and failures stay as they are", async () => {
    const { applyDraftDay } = await import("./drafts");
    const { loadWeek } = await import("../week");
    const { readSessionDoc, mainOf } = await import("@trama/method");
    const org = await core.ensurePersonalOrg();
    const team = await core.createTeam(org, { name: "U17 Disegni", season: "2026/27", matchWeekday: 7 });
    const week = await loadWeek(team, "2026-11-23");
    const ex = (name: string) => ({
      libraryId: null,
      drawing: null,
      name,
      phase: "centrale" as const,
      minutes: 20,
      space: "30x20",
      players: "6c6",
      description: "",
      coaching: "",
      principle: "",
      constraints: "",
      setup: "",
      conditional: "",
      system: "",
      steps: [],
    });
    const day = {
      day: 1,
      md: "MD+2",
      title: "Prova",
      focus: "",
      plannedRpe: 6,
      minutes: 40,
      exercises: [ex("Uno"), ex("Due")],
    };
    const draw = vi.fn(async (e: { name: string }) => {
      if (e.name === "Due") throw new Error("limite");
      return { ...e, board: { schema: "board/3" } } as never;
    });
    await applyDraftDay(team, week, day, [], "18:00", null, draw);
    const after = await loadWeek(team, "2026-11-23");
    const items = mainOf(readSessionDoc(after.items.find((i) => i.day === 1)!.session!.doc)!).items;
    expect(draw).toHaveBeenCalledTimes(2);
    expect(items.find((e) => e.name === "Uno")!.board).toEqual({ schema: "board/3" });
    expect(items.find((e) => e.name === "Due")!.board).toBeUndefined();
  });
});
