/**
 * C2 in the app: the week's fields saved on what was read (a conflict only when another device changed one of the
 * same fields), and the choice of the coach on a conflict («Ricarica», «Tieni la mia», or nothing).
 */
import { ConflictError } from "@trama/core-data";
import { EMPTY_WEEK_PLAN } from "@trama/method";
import { describe, expect, it, vi } from "vitest";
import { saveOrAsk } from "./conflicts";
import { it as strings } from "./it";
import { core } from "./store";
import { patchWeek, patchWeekPlan } from "./modules/train/week";

vi.mock("./store", async () => {
  const { MemoryCoreData } = await import("@trama/core-data");
  return { core: new MemoryCoreData("u", undefined, [{ module: "train", tier: "pro" }]) };
});

async function team() {
  const org = await core.ensurePersonalOrg();
  return core.createTeam(org, { name: "U17 Conflitti", season: "2026/27" });
}

describe("fields of the week on what was read", () => {
  it("another device changed other fields: no conflict, theirs stay", async () => {
    const t = await team();
    const read = await patchWeekPlan(t.id, "2026-11-23", { idea: "Uscita a 3", goal: "Ampiezza" });
    await patchWeekPlan(t.id, "2026-11-23", { notes: "da un altro dispositivo" }, read.plan);
    const mine = await patchWeekPlan(t.id, "2026-11-23", { goal: "Profondità" }, read.plan);
    expect(mine.plan).toMatchObject({ idea: "Uscita a 3", goal: "Profondità", notes: "da un altro dispositivo" });
  });

  it("another device changed the same field to something else: conflict, nothing overwritten", async () => {
    const t = await team();
    const read = await patchWeekPlan(t.id, "2026-11-30", { goal: "Ampiezza" });
    await patchWeekPlan(t.id, "2026-11-30", { goal: "Pressione alta" }, read.plan);
    await expect(patchWeekPlan(t.id, "2026-11-30", { goal: "Profondità" }, read.plan)).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect((await core.listTrainWeeks(t.id, "2026-11-30", "2026-11-30"))[0]!.plan.goal).toBe("Pressione alta");
    // The same value on both: nothing to choose.
    await expect(patchWeekPlan(t.id, "2026-11-30", { goal: "Pressione alta" }, read.plan)).resolves.toBeTruthy();
  });

  it("the review: written elsewhere after the dialog opened is a conflict", async () => {
    const t = await team();
    const review = {
      goalsFor: 1,
      goalsAgainst: 0,
      rpe: 7,
      groupState: "",
      idea: null,
      ideaNote: "",
      phases: {},
      worked: "pressione",
      failed: "",
      goals: "",
      notes: "",
      date: "2026-11-29",
      ai: null,
    };
    await patchWeek(t.id, "2026-12-07", { review }, { review: null });
    await expect(
      patchWeek(t.id, "2026-12-07", { review: { ...review, worked: "uscita" } }, { review: null }),
    ).rejects.toBeInstanceOf(ConflictError);
    const w = await patchWeek(t.id, "2026-12-07", { review: { ...review, worked: "uscita" } }, { review });
    expect(w.review?.worked).toBe("uscita");
    expect(w.plan).toEqual(EMPTY_WEEK_PLAN);
  });
});

describe("the coach's choice on a conflict", () => {
  const conflict = () => Promise.reject(new ConflictError("altro dispositivo"));

  it("«Tieni la mia» saves on top, «Ricarica» takes what is stored", async () => {
    const keep = vi.fn(async () => "mia");
    expect(await saveOrAsk(conflict, { ask: async () => "keep", message: "m", keep, reload: vi.fn() })).toEqual({
      kind: "saved",
      value: "mia",
    });
    const reload = vi.fn();
    expect(await saveOrAsk(conflict, { ask: async () => "reload", message: "m", keep, reload })).toEqual({
      kind: "reloaded",
    });
    expect(reload).toHaveBeenCalledOnce();
  });

  it("closed without choosing: nothing saved, an Italian message; other errors pass as they are", async () => {
    const keep = vi.fn();
    await expect(saveOrAsk(conflict, { ask: async () => null, message: "m", keep, reload: vi.fn() })).rejects.toThrow(
      strings.conflicts.left,
    );
    expect(keep).not.toHaveBeenCalled();
    const ask = vi.fn();
    await expect(
      saveOrAsk(() => Promise.reject(new Error("rete")), { ask, message: "m", keep, reload: vi.fn() }),
    ).rejects.toThrow("rete");
    expect(ask).not.toHaveBeenCalled();
  });
});
