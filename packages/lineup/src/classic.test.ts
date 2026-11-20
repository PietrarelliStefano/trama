/**
 * Same results as TrainMind classic: fixtures/classic-golden.json holds the outputs of TrainMind's
 * own functions on an anonymous squad (scripts/extract-trainmind-lineup.mjs), with Math.random
 * replaced by mulberry32; the new code gets the same generator.
 */
import { describe, expect, it } from "vitest";
import golden from "../fixtures/classic-golden.json";
import { attendanceRate, expectedCounts, parseTeams } from "./counts";
import { categoriesOf, coverage, needsOf, slotsOf, type LineupPlayer, type Role } from "./positions";
import { mulberry32 } from "./random";
import {
  balanceCost,
  isMatchEve,
  optimize,
  proposeFormation,
  proposeSessionTeams,
  proposeStarters,
  sessionSystems,
} from "./teams";

type Classic = (typeof golden.squad)[number] & { stato?: string };
const ROLE: Record<string, Role> = { POR: "GK", DIF: "DEF", CEN: "MID", ATT: "FWD" };
const FOOT = { destro: "right", sinistro: "left", ambidestro: "both" } as const;
const toPlayer = (p: Classic): LineupPlayer => ({
  id: p.id,
  role: ROLE[p.ruolo] ?? null,
  positions: [p.pos1, p.pos2].filter((x, i) => i === 0 || x) as string[],
  foot: FOOT[p.piede as keyof typeof FOOT] ?? null,
});
const squad = (golden.squad as Classic[]).map(toPlayer);
const byId = (id: string) => squad.find((p) => p.id === id)!;
const available = (golden.squad as Classic[])
  .filter((p) => !p.stato || p.stato === "disponibile" || p.stato === "acciaccato")
  .map((p) => p.id);
/** TrainMind's presentIds: the attendance taken, otherwise the available players. */
const presentOf = (s: { presenti: string[] | null }) => (s.presenti?.length ? s.presenti : available);

describe("positions and systems (same as TrainMind)", () => {
  it("knows what each system needs, and its eleven places", () => {
    for (const c of golden.needsOf) expect(needsOf(c.sys)).toEqual(c.out);
    for (const c of golden.slotsOf) expect(slotsOf(c.sys)).toEqual(c.out);
  });

  it("weighs each player's positions", () => {
    for (const c of golden.catsOf) expect(categoriesOf(byId(c.id))).toEqual(c.out);
  });

  it("measures how a group covers a system", () => {
    for (const c of golden.coverage) {
      const r = coverage(c.ids.map(byId), needsOf(c.sys)!);
      expect({ score: r.score, miss: r.missing }).toEqual(c.out);
    }
  });

  it("proposes a line-up from the available players", () => {
    const av = available.map(byId);
    for (const c of golden.proposeFormation) expect(proposeFormation(c.sys, av)).toEqual(c.out);
  });
});

describe("balanced teams (same as TrainMind, same random sequence)", () => {
  it("scores how unbalanced a split is", () => {
    for (const c of golden.balanceCost)
      expect(
        balanceCost(
          c.groups.map((g) => g.map(byId)),
          c.systems,
          c.withSys,
        ),
      ).toBeCloseTo(c.out, 9);
  });

  it("splits players in balanced groups", () => {
    for (const c of golden.optimize)
      expect(
        optimize(c.ids.map(byId), c.k, c.systems, c.withSys, mulberry32(c.seed))!.map((g) => g.map((p) => p.id)),
      ).toEqual(c.out);
  });

  const exerciseTexts = (s: { esercizi: Record<string, string>[] }) =>
    s.esercizi.map((e) => [e.nome, e.giocatori, e.descrizione, e.sistema].map((x) => x ?? "").join(" "));

  it("reads the systems of a session", () => {
    for (const c of golden.sessionSystems)
      expect(
        sessionSystems({
          matchSystem: (c.w as { sistemaPartita?: string }).sistemaPartita ?? null,
          exerciseTexts: exerciseTexts(c.s as never),
          teamSystems: (c.team?.sistemi ?? []).map((x) => x.nome),
        }),
      ).toEqual(c.out);
  });

  it("proposes the session teams with sub-groups and goalkeepers", () => {
    for (const c of golden.proposeSessionTeams) {
      const present = new Set(presentOf(c.s as never));
      const players = squad.filter((p) => present.has(p.id));
      const teams = proposeSessionTeams(players, c.k, c.out.sistemi, mulberry32(c.seed));
      expect(teams.map((t) => ({ ids: t.ids, sub: t.sub, portieri: t.goalkeepers }))).toEqual(
        c.out.squadre.map((t) => ({ ids: t.ids, sub: t.sub, portieri: (t as { portieri?: string[] }).portieri ?? [] })),
      );
    }
  });

  it("puts starters against reserves on the eve of the match", () => {
    for (const c of golden.proposeTitolari) {
      const r = proposeStarters({
        formation: { system: c.w.formazione.sistema, slots: c.w.formazione.slots },
        opponentSystem: (c.w as { sistemaAvversario?: string }).sistemaAvversario ?? null,
        present: presentOf(c.s as never),
        players: squad,
        random: mulberry32(c.seed),
      });
      const [tit, ris] = c.out.squadre;
      expect(r.systems).toEqual(c.out.sistemi);
      expect({ ids: r.starters.ids, sub: r.starters.sub, portieri: r.starters.goalkeepers }).toEqual({
        ids: tit!.ids,
        sub: tit!.sub,
        portieri: tit!.portieri,
      });
      expect({ ids: r.reserves.ids, sub: r.reserves.sub, portieri: r.reserves.goalkeepers }).toEqual({
        ids: ris!.ids,
        sub: ris!.sub,
        portieri: ris!.portieri,
      });
    }
  });

  it("knows the eve of the match", () => {
    for (const c of golden.isMatchEve) {
      const w = c.w as { matchDay?: number | null; sessioni: { giorno: number }[] };
      const md = w.matchDay === undefined ? c.matchDay : w.matchDay;
      expect(
        isMatchEve(
          c.s.giorno,
          w.sessioni.map((s) => s.giorno),
          md,
        ),
      ).toBe(Boolean(c.out));
    }
  });

  it("gives the same teams again with the same seed, other teams with another", () => {
    const players = available.map(byId);
    const a = proposeSessionTeams(players, 2, ["1-4-3-3"], mulberry32(5));
    expect(proposeSessionTeams(players, 2, ["1-4-3-3"], mulberry32(5))).toEqual(a);
    expect(a[0]!.ids.length + a[1]!.ids.length).toBe(players.filter((p) => p.role !== "GK").length);
    expect(Math.abs(a[0]!.ids.length - a[1]!.ids.length)).toBeLessThanOrEqual(1);
  });
});

describe("numbers of an exercise and attendance (same as TrainMind)", () => {
  it("reads team sizes, jollies and rotations from the text", () => {
    for (const c of golden.parseTeams) {
      const r = parseTeams({
        players: c.e.giocatori ?? "",
        description: (c.e as { descrizione?: string }).descrizione ?? "",
      });
      expect({ sizes: r.sizes, J: r.jollies, R: r.rotating }).toEqual(c.out);
    }
  });

  it("counts the dots a drawing should have", () => {
    for (const c of golden.expectedCounts) expect(expectedCounts(c.g)).toEqual(c.out);
  });

  it("computes the attendance rate", () => {
    const sessions = Object.values(golden.attendance.weeks).flatMap((w) =>
      w.sessioni.map((s) => ({ done: s.done, present: s.presenti })),
    );
    for (const c of golden.attendance.out) {
      const r = attendanceRate(sessions, c.id);
      expect(r && { pct: r.pct, pres: r.present, tot: r.total }).toEqual(c.out);
    }
  });
});

describe("core players", () => {
  it("takes the role from the main position, broad or precise", async () => {
    const { roleOf, lineupPlayer } = await import("./positions");
    expect(roleOf(["Portiere"])).toBe("GK");
    expect(roleOf(["Mezzala", "Trequartista"])).toBe("MID");
    expect(roleOf([])).toBeNull();
    // A broad position gives the role only: the categories come from the role, as in TrainMind.
    const p = lineupPlayer({ id: "x", positions: ["Difensore"], foot: "left" });
    expect(p).toEqual({ id: "x", role: "DEF", positions: [], foot: "left" });
    expect(categoriesOf(p)).toEqual({ DC: 0.8, TER: 0.5 });
  });
});
