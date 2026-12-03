import { describe, expect, it } from "vitest";
import { canOwnAccount, isAdult, MemoryPlayers, minAge, type MyPlayer } from "./players";

describe("età dall'anno di nascita (come private.player_min_age)", () => {
  it("è l'età più bassa possibile nell'anno", () => {
    expect(minAge(2008, 2026)).toBe(17);
    expect(minAge(null, 2026)).toBeNull();
  });
  it("maggiorenne solo se lo è di sicuro; senza anno è minore", () => {
    expect(isAdult(2007, 2026)).toBe(true);
    expect(isAdult(2008, 2026)).toBe(false);
    expect(isAdult(null, 2026)).toBe(false);
  });
  it("account proprio da 14 anni certi", () => {
    expect(canOwnAccount(2011, 2026)).toBe(true);
    expect(canOwnAccount(2012, 2026)).toBe(false);
    expect(canOwnAccount(undefined, 2026)).toBe(false);
  });
});

describe("MemoryPlayers", () => {
  const base: MyPlayer = {
    playerId: "p1",
    firstName: "Primo",
    lastName: "Prova",
    number: 9,
    teamId: "t1",
    teamName: "Juniores",
    orgId: "o1",
    role: "guardian",
    adult: false,
    consents: [],
    policyVersion: "bozza-2026-12",
  };
  it("spento non mostra nulla, acceso sì", async () => {
    const m = new MemoryPlayers();
    m.link(base);
    expect(await m.myPlayers()).toEqual([]);
    expect(await m.orgFeatures("o1")).toEqual([]);
    m.on.add("o1");
    expect((await m.myPlayers()).map((p) => p.playerId)).toEqual(["p1"]);
    expect(await m.orgFeatures("o1")).toEqual(["players"]);
  });
  it("il genitore dà e revoca; la versione deve essere quella corrente; il minore non dà consensi", async () => {
    const m = new MemoryPlayers();
    m.on.add("o1");
    m.link(base);
    m.link({ ...base, playerId: "p2", role: "player" });
    await expect(m.grantConsent("p1", "wellness", "vecchia")).rejects.toThrow(/informativa/);
    await m.grantConsent("p1", "wellness", "bozza-2026-12");
    expect((await m.myPlayers())[0]!.consents.map((c) => c.grantedAs)).toEqual(["guardian"]);
    await m.revokeConsent("p1", "wellness");
    expect((await m.myPlayers())[0]!.consents).toEqual([]);
    await expect(m.grantConsent("p2", "video", "bozza-2026-12")).rejects.toThrow(/genitore/);
  });
});

describe("errori del database in italiano", () => {
  it("i messaggi delle funzioni passano anche con il codice «permessi»", async () => {
    const { SupabasePlayers } = await import("./players");
    const fake = {
      rpc: async () => ({
        data: null,
        error: { message: "serve il consenso al benessere (sezione Privacy)", code: "42501" },
      }),
    };
    const p = new SupabasePlayers(fake as never);
    await expect(p.submitWellness("p", "2026-12-03", { sleep: 1, stress: 1, fatigue: 1, soreness: 1 })).rejects.toThrow(
      /consenso al benessere/,
    );
  });
});
