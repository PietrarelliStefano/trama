/**
 * C2 on the Supabase client: saves filter on the version read, zero rows touched is a `ConflictError` (or «not
 * allowed» when the row is still at that version: the policies refused it), a first save inserts. A small stand-in
 * for the database keeps rows and raises `version` like the triggers of 20261127100000_save_versions.sql.
 */
import { describe, expect, it } from "vitest";
import { EMPTY_WEEK_PLAN } from "@trama/method";
import { it as strings } from "./it";
import { CoreData } from "./supabase";
import { ConflictError, readMatchPlan } from "./types";

type Row = Record<string, unknown>;
const DOC: Record<string, string[]> = {
  sessions: ["md", "planned_rpe", "focus", "doc"],
  train_weeks: ["plan", "review"],
  match_plans: ["doc"],
};

/** Rows by table; `readOnly` makes every write touch nothing, as a policy that refuses. */
function fakeDb(readOnly = false) {
  const tables: Record<string, Row[]> = { sessions: [], train_weeks: [], match_plans: [] };
  const calls: { table: string; op: string; filters: Record<string, unknown> }[] = [];
  const from = (table: string) => {
    let op = "select";
    let values: Row = {};
    const filters: Record<string, unknown> = {};
    const match = (r: Row) => Object.entries(filters).every(([k, v]) => r[k] === v);
    const run = () => {
      calls.push({ table, op, filters: { ...filters } });
      const rows = tables[table]!;
      if (op === "insert") {
        const key = table === "train_weeks" ? ["team_id", "week_start"] : ["event_id"];
        if (rows.some((r) => key.every((k) => r[k] === values[k])))
          return { data: null, error: { code: "23505", message: "duplicate key" } };
        if (readOnly) return { data: null, error: { code: "42501", message: "row-level security" } };
        const row = { ...values, version: 1 };
        rows.push(row);
        return { data: [row], error: null };
      }
      if (op === "update") {
        if (readOnly) return { data: [], error: null };
        const hit = rows.filter(match);
        for (const r of hit) {
          const changed = DOC[table]!.some((k) => k in values && JSON.stringify(values[k]) !== JSON.stringify(r[k]));
          Object.assign(r, values, { version: (r.version as number) + (changed ? 1 : 0) });
        }
        return { data: hit.map((r) => ({ ...r })), error: null };
      }
      return { data: rows.filter(match).map((r) => ({ ...r })), error: null };
    };
    const builder = {
      select: () => builder,
      insert: (v: Row) => ((op = "insert"), (values = v), builder),
      update: (v: Row) => ((op = "update"), (values = v), builder),
      upsert: (v: Row) => ((op = "upsert"), (values = v), builder),
      eq: (k: string, v: unknown) => ((filters[k] = v), builder),
      single: async () => {
        const r = run();
        return { data: Array.isArray(r.data) ? (r.data[0] ?? null) : r.data, error: r.error };
      },
      maybeSingle: async () => {
        const r = run();
        return { data: Array.isArray(r.data) ? (r.data[0] ?? null) : null, error: r.error };
      },
      then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, ko),
    };
    return builder;
  };
  return { client: { from } as never, tables, calls };
}

const EVENT = "00000000-0000-4000-8000-000000000001";
const TEAM = "00000000-0000-4000-8000-000000000002";

describe("versions of the saves on Supabase", () => {
  it("session: insert first, then update on the version read; a stale one is a conflict", async () => {
    const db = fakeDb();
    const core = new CoreData(db.client);
    expect((await core.saveSession(EVENT, { md: "MD-3", focus: "Uscita" }, null)).version).toBe(1);
    await expect(core.saveSession(EVENT, { md: "MD-3" }, null)).rejects.toBeInstanceOf(ConflictError);
    expect((await core.saveSession(EVENT, { md: "MD-3", focus: "Uscita a 3" }, 1)).version).toBe(2);
    expect(db.calls.at(-1)).toMatchObject({ op: "update", filters: { event_id: EVENT, version: 1 } });
    await expect(core.saveSession(EVENT, { md: "MD-1", focus: "Sovrascritta" }, 1)).rejects.toThrow(
      strings.errors.conflict,
    );
    expect(db.tables.sessions![0]).toMatchObject({ focus: "Uscita a 3", version: 2 });
  });

  it("an update refused by the policies says so, it is not a conflict", async () => {
    const db = fakeDb();
    await new CoreData(db.client).saveSession(EVENT, { md: "MD-3" }, null);
    const viewer = new CoreData({ from: fakeDbOver(db.tables) } as never);
    await expect(viewer.saveSession(EVENT, { md: "MD-2" }, 1)).rejects.toThrow(strings.errors.forbidden);
  });

  it("week: only the part given is written, on the version read", async () => {
    const db = fakeDb();
    const core = new CoreData(db.client);
    const w = await core.saveTrainWeek(TEAM, "2026-11-23", { plan: { ...EMPTY_WEEK_PLAN, idea: "A" } }, null);
    expect(w.version).toBe(1);
    const r = await core.saveTrainWeek(TEAM, "2026-11-23", { review: null }, 1);
    expect(r.plan.idea).toBe("A");
    await core.saveTrainWeek(TEAM, "2026-11-23", { plan: { ...EMPTY_WEEK_PLAN, idea: "B" } }, 1);
    await expect(
      core.saveTrainWeek(TEAM, "2026-11-23", { plan: { ...EMPTY_WEEK_PLAN, idea: "C" } }, 1),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(db.tables.train_weeks![0]).toMatchObject({ version: 2 });
  });

  it("match plan: loaded and saved with its version", async () => {
    const db = fakeDb();
    const core = new CoreData(db.client);
    const plan = readMatchPlan(null, [{ title: "Pressione", text: "" }]);
    expect((await core.saveMatchPlan(EVENT, plan, null)).version).toBe(1);
    expect((await core.saveMatchPlan(EVENT, { ...plan, notes: "alta" }, 1)).version).toBe(2);
    await expect(core.saveMatchPlan(EVENT, { ...plan, notes: "bassa" }, 1)).rejects.toBeInstanceOf(ConflictError);
    expect(await core.loadMatchPlan(EVENT)).toMatchObject({ version: 2, plan: { notes: "alta" } });
  });
});

/** The same rows behind a policy that refuses every write (updates touch nothing). */
function fakeDbOver(tables: Record<string, Row[]>) {
  const db = fakeDb(true);
  Object.assign(db.tables, tables);
  return (db.client as unknown as { from: (t: string) => unknown }).from;
}
