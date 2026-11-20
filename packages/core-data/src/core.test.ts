/** core-data: checks, row mapping, error messages, calls to Supabase, availability (pure). */
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { statusOn, unavailableOn } from "./availability";
import { CoreData, coreError } from "./supabase";
import { playerFromRow, playerName, type Availability } from "./types";
import { availabilityInput, check, eventInput, playerInput, teamInput } from "./validate";

describe("checks before writing (same rules as the database)", () => {
  it("accepts a team and normalises empty fields", () => {
    expect(check(teamInput, { name: " Juniores U19 ", season: "2026/27", category: "", matchWeekday: 7 })).toEqual({
      name: "Juniores U19",
      season: "2026/27",
      category: null,
      matchWeekday: 7,
    });
  });

  it("explains in Italian which field is wrong", () => {
    expect(() => check(teamInput, { name: "U19", season: "2026" })).toThrow(
      "Stagione: scrivi la stagione come 2026/27",
    );
    expect(() => check(teamInput, { name: "", season: "2026/27" })).toThrow("Nome: obbligatorio");
    expect(() => check(playerInput, { lastName: "Uno", number: 100 })).toThrow("Numero di maglia: da 0 a 99");
    expect(() => check(playerInput, { lastName: "Uno", birthYear: 20080101 })).toThrow(
      "Anno di nascita: solo l'anno, per esempio 2008",
    );
    expect(() => check(eventInput, { kind: "training", startsAt: "domani" })).toThrow("Inizio: data e ora non valide");
  });

  it("keeps match data only on matches", () => {
    const e = check(eventInput, {
      kind: "training",
      startsAt: "2026-11-24T18:00:00+01:00",
      match: { opponent: "Avversaria" },
    });
    expect(e.match).toBeNull();
    expect(() => check(eventInput, { kind: "match", startsAt: "2026-11-29T15:00:00+01:00", source: "ical" })).toThrow();
  });

  it("refuses an availability that ends before it starts", () => {
    const base = { playerId: "00000000-0000-4000-8000-000000000001", status: "injured" as const };
    expect(() => check(availabilityInput, { ...base, fromDate: "2026-11-20", toDate: "2026-11-10" })).toThrow(
      "la data di fine viene prima",
    );
    expect(check(availabilityInput, { ...base, fromDate: "2026-11-20", note: "" }).note).toBeNull();
  });
});

describe("rows and names", () => {
  it("maps database rows to camelCase records", () => {
    const p = playerFromRow({ id: "p", team_id: "t", last_name: "Uno", first_name: null, positions: null, number: 9 });
    expect(p).toMatchObject({
      teamId: "t",
      lastName: "Uno",
      firstName: null,
      positions: [],
      number: 9,
      birthYear: null,
    });
    expect(playerName(p)).toBe("Uno");
    expect(playerName({ firstName: "Nome", lastName: "Uno" })).toBe("Nome Uno");
  });

  it("turns database errors into Italian messages", () => {
    expect(coreError({ message: 'new row violates row-level security policy for table "players"' }).message).toBe(
      "Non hai i permessi per questa operazione.",
    );
    expect(coreError({ message: "duplicate key", code: "23505" }).message).toContain("Esiste già");
    expect(coreError({ message: "serve almeno un proprietario", code: "23514" }).message).toBe(
      "serve almeno un proprietario",
    );
    expect(coreError({ message: "boom" }).message).toBe("Operazione non riuscita: boom");
  });
});

/** A Supabase client that records the calls of one query and answers `result`. */
function fakeDb(result: { data: unknown; error: unknown }) {
  const calls: Array<[string, ...unknown[]]> = [];
  const chain: Record<string, unknown> = {};
  const record =
    (name: string) =>
    (...args: unknown[]) => {
      calls.push([name, ...args]);
      return chain;
    };
  for (const m of [
    "from",
    "select",
    "insert",
    "update",
    "upsert",
    "delete",
    "eq",
    "in",
    "gte",
    "lt",
    "order",
    "single",
    "maybeSingle",
  ])
    chain[m] = record(m);
  chain.then = (resolve: (v: unknown) => unknown) => resolve(result);
  const db = { ...chain, rpc: (...args: unknown[]) => (calls.push(["rpc", ...args]), Promise.resolve(result)) };
  return { db: db as unknown as SupabaseClient, calls };
}

describe("CoreData", () => {
  it("creates the personal space through its RPC", async () => {
    const { db, calls } = fakeDb({ data: "org-1", error: null });
    expect(await new CoreData(db).ensurePersonalOrg()).toBe("org-1");
    expect(calls).toEqual([["rpc", "ensure_personal_org", { p_name: "Spazio personale" }]]);
  });

  it("validates before sending, and writes snake_case columns", async () => {
    const { db, calls } = fakeDb({
      data: { id: "p1", team_id: "t1", last_name: "Uno", number: 9, positions: ["ATT"], birth_year: 2008 },
      error: null,
    });
    const core = new CoreData(db);
    await expect(core.createPlayer("t1", { lastName: "" })).rejects.toThrow("Cognome: obbligatorio");
    expect(calls).toEqual([]);
    const p = await core.createPlayer("t1", { lastName: "Uno", number: 9, positions: ["ATT"], birthYear: 2008 });
    expect(p).toMatchObject({ id: "p1", lastName: "Uno", birthYear: 2008 });
    expect(calls[0]).toEqual(["from", "players"]);
    expect(calls[1]).toEqual([
      "insert",
      {
        team_id: "t1",
        first_name: null,
        last_name: "Uno",
        number: 9,
        positions: ["ATT"],
        foot: null,
        birth_year: 2008,
        user_id: null,
      },
    ]);
  });

  it("writes attendance as an upsert per event and player", async () => {
    const { db, calls } = fakeDb({ data: [], error: null });
    await new CoreData(db).setAttendance("e1", [
      { playerId: "00000000-0000-4000-8000-000000000001", status: "present", rpe: 6 },
    ]);
    expect(calls.find((c) => c[0] === "upsert")).toEqual([
      "upsert",
      [{ event_id: "e1", player_id: "00000000-0000-4000-8000-000000000001", status: "present", rpe: 6, minutes: null }],
      { onConflict: "event_id,player_id" },
    ]);
  });

  it("reports permission errors from the database", async () => {
    const { db } = fakeDb({ data: null, error: { message: "permission denied for table teams", code: "42501" } });
    await expect(new CoreData(db).listTeams()).rejects.toThrow("Non hai i permessi");
  });

  it("sorts the squad by shirt number, then surname", async () => {
    const { db } = fakeDb({
      data: [
        { id: "a", team_id: "t", last_name: "Zeta", number: null },
        { id: "b", team_id: "t", last_name: "Beta", number: 4 },
        { id: "c", team_id: "t", last_name: "Alfa", number: null },
      ],
      error: null,
    });
    expect((await new CoreData(db).listPlayers("t")).map((p) => p.lastName)).toEqual(["Beta", "Alfa", "Zeta"]);
  });
});

describe("availability on a day", () => {
  const rec = (r: Partial<Availability>): Availability => ({
    id: "x",
    playerId: "p",
    status: "injured",
    fromDate: "2026-11-01",
    toDate: null,
    matches: null,
    note: null,
    ...r,
  });

  it("covers the days from start to end, open records until closed", () => {
    expect(statusOn([rec({ toDate: "2026-11-10" })], "2026-11-05")).toBe("injured");
    expect(statusOn([rec({ toDate: "2026-11-10" })], "2026-11-11")).toBeNull();
    expect(statusOn([rec({})], "2027-01-01")).toBe("injured");
    expect(statusOn([rec({})], "2026-10-31")).toBeNull();
  });

  it("a suspension for n matches lasts until the n-th match of the team", () => {
    const s = rec({ status: "suspended", fromDate: "2026-11-02", matches: 2 });
    const matches = ["2026-11-01", "2026-11-08", "2026-11-15", "2026-11-22"];
    expect(statusOn([s], "2026-11-15", matches)).toBe("suspended");
    expect(statusOn([s], "2026-11-16", matches)).toBeNull();
    // Matches not yet in the calendar: still suspended.
    expect(statusOn([s], "2026-12-31", ["2026-11-08"])).toBe("suspended");
  });

  it("the newest record wins, and players are grouped", () => {
    const list = [
      rec({ status: "suspended", fromDate: "2026-11-01", toDate: "2026-11-30" }),
      rec({ status: "injured", fromDate: "2026-11-10" }),
      rec({ playerId: "q", status: "ill", fromDate: "2026-11-12", toDate: "2026-11-14" }),
    ];
    const out = unavailableOn(list, "2026-11-12");
    expect(out.get("p")).toBe("injured");
    expect(out.get("q")).toBe("ill");
    expect(unavailableOn(list, "2026-12-15").has("q")).toBe(false);
  });
});

describe("rights from the database", () => {
  it("reads my_entitlements for one organisation", async () => {
    const { db, calls } = fakeDb({
      data: [
        {
          org_id: "o",
          module: "board",
          tier: "free",
          status: "active",
          valid_until: null,
          seats: null,
          active: true,
          limits: { ai_monthly: 3 },
        },
      ],
      error: null,
    });
    const [e] = await new CoreData(db).myEntitlements("o");
    expect(calls).toEqual([["rpc", "my_entitlements", { p_org: "o" }]]);
    expect(e).toEqual({
      orgId: "o",
      module: "board",
      tier: "free",
      status: "active",
      validUntil: null,
      seats: null,
      active: true,
      limits: { ai_monthly: 3 },
    });
  });
});

describe("positions", () => {
  it("accepts every TrainMind position name, the longest included", async () => {
    const { ALL_POSITIONS } = await import("@mind/lineup").catch(() => ({
      ALL_POSITIONS: ["Braccetto (difesa a 3)", "Quinto (tutta fascia)"],
    }));
    for (const p of ALL_POSITIONS)
      expect(check(playerInput, { lastName: "Uno", positions: [p] }).positions).toEqual([p]);
    expect(() => check(playerInput, { lastName: "Uno", positions: ["x".repeat(41)] })).toThrow(
      "Ruoli: al massimo 40 caratteri",
    );
  });
});
