import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createBoard } from "@trama/board-core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it as test, vi } from "vitest";
import { it } from "../../it";
import {
  LIBRARY_CATEGORIES,
  libraryCopy,
  libraryExercise,
  libraryPageUrl,
  publishBoard,
  publishProblem,
  slugify,
  unpublishBoard,
} from "./library";
import { sharedBoardUrl } from "./ShareBoard";

const root = join(import.meta.dirname, "../../../../..");

describe("public library from the app (S7)", () => {
  test("the categories are the migration's and the site's, each with its Italian name", () => {
    const sql = readFileSync(join(root, "supabase/migrations/20261203141500_library_boards.sql"), "utf8");
    const check = /category\s+text not null check \(category in\s*\(([^)]+)\)/.exec(sql)![1]!;
    expect([...check.matchAll(/'([^']+)'/g)].map((m) => m[1])).toEqual([...LIBRARY_CATEGORIES]);
    const site = readFileSync(join(root, "apps/site/src/data.ts"), "utf8");
    for (const c of LIBRARY_CATEGORIES) {
      expect(site).toContain(`"${c}"`);
      expect(it.publicLibrary.categories[c].length).toBeGreaterThan(3);
    }
  });

  test("slugs from titles: accents dropped, words joined, cut on a word", () => {
    expect(slugify("Rondò 4 contro 2 + jolly!")).toBe("rondo-4-contro-2-jolly");
    expect(slugify("  Uscita dal basso — 3ª fase ")).toBe("uscita-dal-basso-3-fase");
    expect(slugify("!!!")).toBe("esercizio");
    const long = slugify("parola ".repeat(30));
    expect(long.length).toBeLessThanOrEqual(80);
    expect(long.endsWith("-")).toBe(false);
  });

  test("the form's obvious mistakes, in Italian, before the database", () => {
    const m = it.publicLibrary.errors;
    const ok = { slug: "rondo", title: "Rondo", summary: "Un rondo.", category: "possesso" as const };
    expect(publishProblem(ok, m)).toBeNull();
    expect(publishProblem({ ...ok, slug: "Rondo_1" }, m)).toBe(m.slug);
    expect(publishProblem({ ...ok, title: "  " }, m)).toBe(m.title);
    expect(publishProblem({ ...ok, summary: "x".repeat(301) }, m)).toBe(m.summary);
  });

  test("publish and take out call the admin's functions with trimmed text", async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    const db = { rpc } as unknown as SupabaseClient;
    await publishBoard(db, {
      board: "b1",
      slug: "rondo",
      title: " Rondo ",
      summary: " Un rondo. ",
      category: "possesso",
    });
    expect(rpc).toHaveBeenCalledWith("library_publish", {
      p_board: "b1",
      p_slug: "rondo",
      p_title: "Rondo",
      p_summary: "Un rondo.",
      p_category: "possesso",
    });
    await unpublishBoard(db, "rondo");
    expect(rpc).toHaveBeenLastCalledWith("library_unpublish", { p_slug: "rondo" });
    rpc.mockResolvedValueOnce({ error: { message: "solo l'amministratore" } });
    await expect(unpublishBoard(db, "rondo")).rejects.toThrow("solo l'amministratore");
  });

  test("an exercise is read by slug, migrated, and copied under its title", async () => {
    const doc = createBoard({ id: "x", title: "Vecchio titolo" });
    const row = { slug: "rondo", title: "Rondo 4 contro 2", summary: "Un rondo.", category: "possesso", doc };
    const maybeSingle = vi.fn().mockResolvedValue({ data: row, error: null });
    const eq = vi.fn(() => ({ maybeSingle }));
    const select = vi.fn(() => ({ eq }));
    const db = { from: vi.fn(() => ({ select })) } as unknown as SupabaseClient;
    const found = await libraryExercise(db, "rondo");
    expect(eq).toHaveBeenCalledWith("slug", "rondo");
    expect(libraryCopy(found!).title).toBe("Rondo 4 contro 2");
    expect(await libraryExercise(db, "Non Valido")).toBeNull();
    maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    expect(await libraryExercise(db, "ritirato")).toBeNull();
    maybeSingle.mockResolvedValueOnce({ data: { ...row, doc: { schema: "board/99" } }, error: null });
    expect(await libraryExercise(db, "rotto")).toBeNull();
  });

  test("shared links go to the site only for boards in the account, once the site's address is set", () => {
    vi.stubGlobal("location", { origin: "https://tramafootball.app", pathname: "/" });
    expect(sharedBoardUrl("abc", true, "https://tramafootball.com")).toBe("https://tramafootball.com/b/abc");
    expect(sharedBoardUrl("abc", false, "https://tramafootball.com")).toMatch(/#\/lavagna\/abc$/);
    expect(sharedBoardUrl("abc", true, "")).toMatch(/#\/lavagna\/abc$/);
    expect(libraryPageUrl("rondo")).toMatch(/\/libreria\/rondo$/);
    vi.unstubAllGlobals();
  });
});
