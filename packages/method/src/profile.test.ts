import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROFILE,
  phasesByPriority,
  profileFromTrainMind,
  readProfile,
  readReview,
  readWeekPlan,
  timeOfDay,
  weekFromTrainMind,
} from "./profile";

describe("team method", () => {
  it("keeps the team's usual week: days, a time per day, the length of a session", () => {
    const p = readProfile({ trainingDays: [3, 1, 1, "x"], times: { "1": "19:30", "3": "25:00" }, sessionMinutes: 500 });
    expect(p.trainingDays).toEqual([1, 3]);
    expect(p.times).toEqual({ "1": "19:30" });
    expect(timeOfDay(p, 1)).toBe("19:30");
    expect(timeOfDay(p, 3)).toBe("18:00");
    expect(p.sessionMinutes).toBe(240);
    const tm = profileFromTrainMind({ giorni: [0, 2, 4], orari: { "2": "17:45" }, durata: 75 });
    expect([tm.trainingDays, tm.times, tm.sessionMinutes]).toEqual([[0, 2, 4], { "2": "17:45" }, 75]);
  });

  it("fills an empty profile with TrainMind's defaults", () => {
    const p = readProfile({});
    expect(p).toEqual(DEFAULT_PROFILE);
    expect(p.rules.finalGame).toBe(true);
    expect(p.spaces.endurance).toEqual([150, 250]);
    expect(p.activation).toBe(10);
  });

  it("keeps values in range and drops what is not valid", () => {
    const p = readProfile({
      activation: 99,
      systems: [{ name: "1-4-3-3", stage: "boh" }, { name: "" }],
      spaces: { rondo: [40, 10], game: [100, 300] },
      rules: { space: false },
      dayStyles: { 0: "Tensione", 9: "x" },
      unknown: 1,
    });
    expect(p.activation).toBe(30);
    expect(p.systems).toEqual([{ name: "1-4-3-3", use: "", stage: "building" }]);
    expect(p.spaces.rondo).toEqual([8, 35]);
    expect(p.spaces.game).toEqual([100, 300]);
    expect(p.rules.space).toBe(false);
    expect(p.rules.system).toBe(true);
    expect(p.dayStyles).toEqual({ "0": "Tensione" });
    expect("unknown" in p).toBe(false);
  });

  it("sorts the phases by priority, high first", () => {
    const p = readProfile({ phases: { set_pieces: { priority: "high" }, possession: { priority: "low" } } });
    expect(phasesByPriority(p)[0]).toBe("set_pieces");
    expect(phasesByPriority(p).at(-1)).toBe("possession");
  });

  it("reads TrainMind's team settings", () => {
    const p = profileFromTrainMind({
      livello: "Giovanili",
      sistemi: [{ nome: "1-4-2-3-1", stato: "consolidato", uso: "base" }],
      principi: { offensiva: "Costruzione a 4" },
      realta: { offensiva: "Lanci lunghi" },
      priorita: { offensiva: "alta" },
      stileGiorni: { 0: "Tensione" },
      app: { durata: [160, 240] },
      prepAtletico: "no",
      prepPortieri: "mai",
      gkDays: [0, 2],
      attivazione: 12,
      partitaFinale: 20,
      regole: { spazio: false, finale: true },
    });
    expect(p.systems).toEqual([{ name: "1-4-2-3-1", use: "base", stage: "consolidated" }]);
    expect(p.phases.possession).toEqual({ want: "Costruzione a 4", today: "Lanci lunghi", priority: "high" });
    expect(p.spaces.endurance).toEqual([160, 240]);
    expect(p.goalkeeperCoach).toBe("never");
    expect(p).toMatchObject({ activation: 12, finalGame: 20, fitnessCoach: false, goalkeeperDays: [0, 2] });
    expect(p.rules).toMatchObject({ space: false, finalGame: true, days: true });
    expect(profileFromTrainMind({ sistema: "1-4-4-2 / 1-3-5-2" }).systems.map((s) => s.name)).toEqual([
      "1-4-4-2",
      "1-3-5-2",
    ]);
  });

  it("reads TrainMind's week plan and feedback, without minutes and physical notes", () => {
    const { plan, review } = weekFromTrainMind({
      sistemaPartita: "1-4-2-3-1",
      ideaPartita: "Uscita a 3",
      obiettivo: "Riaggressione",
      gkCoach: [2],
      rpePartita: 8,
      feedback: {
        golFatti: "2",
        golSubiti: 1,
        idea: "in parte",
        fasi: { transNeg: { voto: 2, nota: "lenti" } },
        minuti: { x: 90 },
        fisico: { x: "botta" },
        ai: { sintesi: "Bene", priorita: ["A", "B"], obiettivo: "C", carico: "D", indicazioni: "E" },
      },
    });
    expect(plan).toMatchObject({
      matchSystem: "1-4-2-3-1",
      idea: "Uscita a 3",
      goal: "Riaggressione",
      goalkeeperDays: [2],
    });
    expect(review).toMatchObject({ goalsFor: 2, goalsAgainst: 1, rpe: 8, idea: "partly" });
    expect(review?.phases.transition_neg).toEqual({ vote: 2, note: "lenti" });
    expect(review?.ai?.priorities).toEqual(["A", "B"]);
    expect(JSON.stringify(review)).not.toMatch(/botta|minuti/);
    expect(weekFromTrainMind({}).review).toBeNull();
  });

  it("reads plans and reviews defensively", () => {
    expect(readWeekPlan(null).goalkeeperDays).toBeNull();
    expect(readReview(null)).toBeNull();
    expect(readReview({ rpe: 12, phases: { possession: { vote: 9 } } })).toMatchObject({
      rpe: 10,
      phases: { possession: { vote: 5, note: "" } },
      ai: null,
    });
  });
});
