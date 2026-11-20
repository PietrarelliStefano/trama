/** AI of Trama Train: never names towards the AI (contract check and anonymous context), drafts kept in range. */
import { describe, expect, it, vi } from "vitest";
import { findNames, readWeekDraft } from "../../../../api/_ai/contract";
import { core } from "../../../store";
import { aiContext } from "./context";

// The core in memory, without the browser's archive (no IndexedDB under Node).
vi.mock("../../../store", async () => {
  const { MemoryCoreData } = await import("@mind/core-data");
  return { core: new MemoryCoreData(), supabase: null };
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
