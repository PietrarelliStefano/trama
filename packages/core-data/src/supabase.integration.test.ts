/**
 * The core against the real Supabase project (publishable key only, RLS for real). Needs the
 * migration 20261120120000_core.sql applied and a test account created by hand:
 *   SUPABASE_TEST_URL=https://<ref>.supabase.co SUPABASE_TEST_KEY=sb_publishable_... \
 *   SUPABASE_TEST_USER_A=email:password NODE_USE_ENV_PROXY=1 pnpm --filter @trama/core-data test
 * Skipped when the variables are missing (CI). Everything created is deleted at the end.
 */
import { createClient } from "@supabase/supabase-js";
import { afterAll, describe, expect, it } from "vitest";
import { CoreData } from "./supabase";

const url = process.env.SUPABASE_TEST_URL;
const key = process.env.SUPABASE_TEST_KEY;
const account = process.env.SUPABASE_TEST_USER_A;
const options = { auth: { persistSession: false, autoRefreshToken: false } };

describe.skipIf(!url || !key)("nucleo: un visitatore anonimo", () => {
  it("cannot read the core or create organisations", async () => {
    const anon = createClient(url!, key!, options);
    for (const table of ["orgs", "teams", "players", "events", "attendance"])
      expect((await anon.from(table).select("*")).data ?? []).toEqual([]);
    expect((await anon.rpc("create_org", { p_name: "x" })).error).not.toBeNull();
  });
});

describe.skipIf(!url || !key || !account)("nucleo sul progetto vero (account di prova)", () => {
  // Created inside the tests: the body of a skipped describe still runs when collecting.
  let client: ReturnType<typeof createClient> | null = null;
  let clubId = "";

  afterAll(async () => {
    if (client && clubId) await client.from("orgs").delete().eq("id", clubId);
  });

  it("creates a club, a team, players, a training session and its attendance", async () => {
    client = createClient(url!, key!, options);
    const core = new CoreData(client);
    const [email, ...rest] = account!.split(":");
    const signed = await client.auth.signInWithPassword({ email: email!, password: rest.join(":") });
    if (signed.error) throw signed.error;

    const personal = await core.ensurePersonalOrg();
    expect(await core.ensurePersonalOrg()).toBe(personal);

    clubId = await core.createClub("Società di prova (test)");
    const team = await core.createTeam(clubId, { name: "Juniores U19", season: "2026/27", matchWeekday: 7 });
    const one = await core.createPlayer(team.id, { lastName: "Giocatore Uno", number: 9, birthYear: 2008 });
    const two = await core.createPlayer(team.id, { lastName: "Giocatore Due", number: 4 });
    const session = await core.createEvent(team.id, {
      kind: "training",
      startsAt: "2026-11-24T18:00:00+01:00",
      durationMin: 90,
    });
    await core.setAttendance(session.id, [
      { playerId: one.id, status: "present", rpe: 6 },
      { playerId: two.id, status: "late", rpe: 5 },
    ]);
    expect((await core.listAttendance(session.id)).map((a) => a.rpe).sort()).toEqual([5, 6]);
    expect((await core.listPlayers(team.id)).map((p) => p.number)).toEqual([4, 9]);
    await expect(core.createPlayer(team.id, { lastName: "X", number: 120 })).rejects.toThrow("Numero di maglia");
  }, 30_000);
});
