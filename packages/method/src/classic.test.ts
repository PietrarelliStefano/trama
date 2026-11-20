/**
 * Same results as TrainMind classic: fixtures/classic-golden.json holds inputs and the outputs of
 * TrainMind's own functions (scripts/extract-trainmind-method.mjs); the new code must match them.
 */
import { describe, expect, it } from "vitest";
import golden from "../fixtures/classic-golden.json";
import data from "./data/classic.json";
import { dailyLoads, monotony, weekSummary } from "./load";
import { addDays, daysForSlots, fromIsoWeekday, isoWeek, mdLabel, mondayOf, normMd, type Weekday } from "./md";
import { BASE_DRILLS, ensureFinalGame, finalGame, fitDurations, templateWeek, type Exercise } from "./session";

/** TrainMind's exercise fields → the new ones. */
type Classic = Record<string, unknown>;
const toNew = (e: Classic): Exercise =>
  ({
    name: e.nome,
    phase: e.fase,
    minutes: e.durata,
    space: e.spazio ?? "",
    players: e.giocatori ?? "",
    description: e.descrizione ?? "",
    principle: e.principio ?? "",
    coaching: e.coaching ?? "",
  }) as Exercise;
/** The new exercise, back to TrainMind's fields (only those the golden cases keep). */
const toClassic = (e: Exercise): Classic => {
  const o: Classic = { nome: e.name, fase: e.phase, durata: e.minutes };
  const map: Array<[keyof Exercise, string]> = [
    ["space", "spazio"],
    ["players", "giocatori"],
    ["description", "descrizione"],
    ["principle", "principio"],
    ["coaching", "coaching"],
    ["system", "sistema"],
    ["setup", "organizzazione"],
    ["conditional", "condizionale"],
    ["constraints", "vincoli"],
  ];
  for (const [k, c] of map) if (e[k] !== undefined) o[c] = e[k];
  return o;
};
const minutesOf = (es: readonly { durata?: unknown; minutes?: unknown }[]) => es.map((e) => e.durata ?? e.minutes);

describe("MD labels and days (same as TrainMind)", () => {
  it("labels every day for every match day", () => {
    for (const c of golden.mdLabel) expect(mdLabel(c.day, c.matchDay)).toBe(c.out);
    for (const c of golden.normMd) expect(normMd(c.md)).toBe(c.out);
  });

  it("chooses the training days for n sessions", () => {
    for (const c of golden.daysForSlots) expect(daysForSlots(c.n, c.matchDay)).toEqual(c.out);
  });

  it("counts ISO weeks and moves through dates", () => {
    for (const c of golden.weekNo) expect(isoWeek(c.date)).toBe(c.out);
    expect(mondayOf("2026-11-29")).toBe("2026-11-23");
    expect(mondayOf("2026-11-23")).toBe("2026-11-23");
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect([1, 7].map(fromIsoWeekday)).toEqual([0, 6]);
  });
});

describe("durations and final game (same as TrainMind)", () => {
  it("scales the minutes to the target", () => {
    for (const c of golden.fitDurations) {
      const input = c.in.map(toNew);
      expect(minutesOf(fitDurations(input, c.target))).toEqual(minutesOf(c.out));
      // Nothing changed in place (TrainMind does).
      expect(minutesOf(input)).toEqual(minutesOf(c.in));
    }
  });

  it("ends every session with a game, before the cool-down", () => {
    for (const c of golden.ensureFinalGame) {
      const out = ensureFinalGame(c.es.map(toNew), c.min, c.total);
      expect(out.map((e) => ({ nome: e.name, fase: e.phase, durata: e.minutes }))).toEqual(
        c.out.map((e) => ({ nome: e.nome, fase: e.fase, durata: e.durata })),
      );
    }
    expect(finalGame(15).schema).toEqual(data.finalGame.schema);
  });
});

describe("template weeks (same as TrainMind)", () => {
  const id = () => {
    let n = 0;
    return () => `s${n++}`;
  };
  const settings = (t: Record<string, unknown>) => ({
    matchDay: (t.matchDay as number | null) ?? null,
    ...(t.sedute !== undefined ? { sessions: t.sedute as number } : {}),
    ...(t.giorni !== undefined ? { days: t.giorni as Weekday[] } : {}),
    ...(t.durata !== undefined ? { minutes: t.durata as number } : {}),
    ...(t.attivazione !== undefined ? { warmUp: t.attivazione as number } : {}),
    ...(t.partitaFinale !== undefined ? { finalGame: t.partitaFinale as number } : {}),
  });

  // The one deliberate difference: TrainMind's templateSession ignores what ensureFinalGame returns,
  // so a session ending with a cool-down (MD+1) loses it. Here the cool-down stays, after the game.
  const coolDown = (e: Exercise) => /defaticament|stretching/i.test(e.name);

  for (const c of golden.templateWeek)
    it(c.name, () => {
      const week = templateWeek(settings(c.team), undefined, id());
      week.forEach((s, i) => {
        const classic = c.out[i]!;
        // TrainMind drops the final cool-down only when it adds or adjusts the final game.
        const lost = s.exercises.length === classic.esercizi.length + 1 && coolDown(s.exercises.at(-1)!);
        const kept = lost ? s.exercises.slice(0, -1) : s.exercises;
        const extra = s.minutes - kept.reduce((a, e) => a + e.minutes, 0);
        expect({
          id: s.id,
          giorno: s.day,
          md: s.md,
          tipo: s.type,
          titolo: s.title,
          focus: s.focus,
          durata: s.minutes - extra,
          rpe: s.rpe,
        }).toEqual({
          id: classic.id,
          giorno: classic.giorno,
          md: classic.md,
          tipo: classic.tipo,
          titolo: classic.titolo,
          focus: classic.focus,
          durata: classic.durata,
          rpe: classic.rpe,
        });
        expect(
          kept.map((e) => ({ ...toClassic(e), hasSchema: e.schema !== undefined, steps: e.steps?.length ?? 0 })),
        ).toEqual(classic.esercizi);
      });
    });

  it("keeps the cool-down at the end of the recovery session (TrainMind loses it)", () => {
    const recovery = templateWeek({ matchDay: 2, sessions: 6, minutes: 70 }, undefined, id()).find(
      (s) => s.md === "MD+1",
    )!;
    expect(recovery.exercises.at(-1)!.name).toBe("Defaticamento e stretching");
    expect(recovery.exercises.at(-2)!.phase).toBe("finale");
    expect(recovery.minutes).toBe(70);
  });

  it("a different match day for one week", () => {
    const c = golden.templateWeekMatchOverride;
    expect(templateWeek(settings(c.team), c.matchDay, id()).map((s) => ({ giorno: s.day, md: s.md }))).toEqual(c.out);
  });

  it("keeps the base library: 39 drills, each template drill exists", () => {
    expect(BASE_DRILLS).toHaveLength(data.drills.length);
    for (const ids of Object.values(data.templates))
      for (const i of ids) expect(BASE_DRILLS.some((d) => d.id === i)).toBe(true);
  });
});

describe("load and monotony (same as TrainMind)", () => {
  const week = (w: Record<string, unknown>) => ({
    sessions: ((w.sessioni as Classic[]) ?? []).map((s) => ({
      day: s.giorno as number,
      rpe: s.rpe as number,
      minutes: s.durata as number,
      ...(s.done !== undefined ? { done: s.done as boolean } : {}),
      ...(s.rpeReale !== undefined ? { actualRpe: s.rpeReale as number } : {}),
    })),
    ...("matchDay" in w ? { matchDay: w.matchDay as number | null } : {}),
    ...("rpePartita" in w ? { matchRpe: w.rpePartita as number } : {}),
  });

  it("daily loads, planned and real", () => {
    for (const c of golden.dailyLoads) {
      expect(dailyLoads(week(c.w), c.team.matchDay, "planned")).toEqual(c.planned);
      expect(dailyLoads(week(c.w), c.team.matchDay, "real")).toEqual(c.real);
    }
  });

  it("monotony, and the week's load and strain", () => {
    for (const c of golden.monotony) expect(monotony(c.in)).toBe(c.out);
    expect(weekSummary([400, 400, 400, 400, 400, 400, 400])).toEqual({ load: 2800, monotony: null, strain: null });
    const s = weekSummary([300, 0, 500, 720, 0, 0, 855]);
    expect(s.load).toBe(2375);
    expect(s.strain).toBeCloseTo(2375 * s.monotony!, 9);
  });
});
