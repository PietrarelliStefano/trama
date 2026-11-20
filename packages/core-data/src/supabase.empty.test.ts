/**
 * Reads of things that may not exist yet (method, league table, assistant's chat, match plan) on the Supabase
 * client: an empty answer is «nothing yet», never an error (the in-memory core cannot show this).
 */
import { describe, expect, it } from "vitest";
import { CoreData } from "./supabase";

/** A query builder that answers every query with no row. */
function emptyClient() {
  const builder: Record<string, unknown> = {};
  for (const m of ["select", "eq", "in", "order", "gte", "lte"]) builder[m] = () => builder;
  builder.maybeSingle = async () => ({ data: null, error: null });
  return { from: () => builder } as never;
}

describe("Supabase core, nothing saved yet", () => {
  it("gives defaults or null instead of an error", async () => {
    const core = new CoreData(emptyClient());
    expect((await core.getTrainProfile("t")).finalGame).toBe(15);
    expect(await core.getStandings("t")).toBeNull();
    expect(await core.getChat("t")).toEqual([]);
    expect(await core.getMatchPlan("e")).toBeNull();
  });
});
