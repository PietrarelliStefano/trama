/**
 * The site's public library from the app (docs/PIANO_SITO.md §5, S7): the admin publishes a copy of an own board
 * (`library_publish`, which strips photos and names in the database) or takes it out; anyone opens an exercise and
 * copies it into their boards. The rows are read with the account's client: `library_boards` is readable by everyone
 * (RLS, public columns only), writable by nobody.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { migrate, type BoardDoc } from "@trama/board-core";

/** Same list as the migration's check (`20261203141500_library_boards.sql`) and the site (a test compares them). */
export const LIBRARY_CATEGORIES = [
  "riscaldamento",
  "possesso",
  "costruzione",
  "finalizzazione",
  "transizioni",
  "difesa",
  "palle-inattive",
] as const;
export type LibraryCategory = (typeof LIBRARY_CATEGORIES)[number];

/** The slug of an exercise as the database accepts it (lowercase words joined by «-», at most 80 characters). */
export const LIBRARY_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const LIBRARY_LIMITS = { slug: 80, title: 120, summary: 300 } as const;

/**
 * The site's address (`VITE_SITE_URL`, e.g. https://tramafootball.com) once its Vercel project and domain are live
 * (docs/PIANO_SITO.md §7, «Restano a Stefano»); empty until then.
 */
export const SITE_URL = String(import.meta.env.VITE_SITE_URL ?? "").replace(/\/+$/, "");

/** Where an exercise lives on the site (shown after publishing; the canonical domain until the site has its own). */
export const libraryPageUrl = (slug: string) => `${SITE_URL || "https://tramafootball.com"}/libreria/${slug}`;

/** A title as a slug: accents dropped, lowercase, words joined by «-», cut on a word at 80 characters. */
export function slugify(title: string): string {
  const words = title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  let slug = "";
  for (const w of words) {
    const next = slug ? `${slug}-${w}` : w;
    if (next.length > LIBRARY_LIMITS.slug) break;
    slug = next;
  }
  return slug || "esercizio";
}

export interface PublishInput {
  board: string;
  slug: string;
  title: string;
  summary: string;
  category: LibraryCategory;
}

/** What is wrong with the form before asking the database (Italian messages), or null. */
export function publishProblem(input: Omit<PublishInput, "board">, messages: PublishMessages): string | null {
  if (!LIBRARY_SLUG.test(input.slug) || input.slug.length > LIBRARY_LIMITS.slug) return messages.slug;
  const title = input.title.trim();
  if (!title || title.length > LIBRARY_LIMITS.title) return messages.title;
  const summary = input.summary.trim();
  if (!summary || summary.length > LIBRARY_LIMITS.summary) return messages.summary;
  return null;
}
export interface PublishMessages {
  slug: string;
  title: string;
  summary: string;
}

const rpcError = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

/** Publishes (or republishes, same slug) a copy of the board; the database checks the admin and the owner. */
export async function publishBoard(db: SupabaseClient, input: PublishInput): Promise<void> {
  const { error } = await db.rpc("library_publish", {
    p_board: input.board,
    p_slug: input.slug,
    p_title: input.title.trim(),
    p_summary: input.summary.trim(),
    p_category: input.category,
  });
  rpcError(error);
}

export async function unpublishBoard(db: SupabaseClient, slug: string): Promise<void> {
  const { error } = await db.rpc("library_unpublish", { p_slug: slug });
  rpcError(error);
}

export interface LibraryExercise {
  slug: string;
  title: string;
  summary: string;
  category: LibraryCategory;
  doc: BoardDoc;
}

/** One published exercise, `null` when it is not (or no longer) in the library or cannot be read. */
export async function libraryExercise(db: SupabaseClient, slug: string): Promise<LibraryExercise | null> {
  if (!LIBRARY_SLUG.test(slug)) return null;
  const { data, error } = await db
    .from("library_boards")
    .select("slug, title, summary, category, doc")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const row = data as Omit<LibraryExercise, "doc"> & { doc: unknown };
  try {
    return { ...row, doc: migrate(row.doc) };
  } catch {
    return null;
  }
}

/** The document copied into the user's boards: the exercise's title, a new id from the store. */
export const libraryCopy = (exercise: LibraryExercise): BoardDoc => ({ ...exercise.doc, title: exercise.title });
