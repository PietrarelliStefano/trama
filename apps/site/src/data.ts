/**
 * What the site reads from Supabase, always with the public key (docs/PIANO_SITO.md S-f): shared boards through
 * `get_shared_board` (granted to `anon`), the library from `library_boards` (RLS: published rows only, public
 * columns only). Plain REST with `fetch`, injectable in the tests; no Supabase client.
 */
export interface SharedBoardRow {
  title: string;
  doc: unknown;
}

/** The library's categories, as the database allows them (migration 20261203141500_library_boards). */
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

export interface LibraryRow {
  slug: string;
  title: string;
  summary: string;
  category: LibraryCategory;
  doc: unknown;
  updated_at: string;
}

export interface SiteData {
  /** A board shared with a link; `null` when the slug is unknown or the board is private again. */
  sharedBoard(slug: string): Promise<SharedBoardRow | null>;
  /** The published exercises, by category and title. */
  library(): Promise<LibraryRow[]>;
  /** One published exercise; `null` when unknown or taken out. */
  libraryItem(slug: string): Promise<LibraryRow | null>;
}

/** An exercise's slug, as the database checks it. */
export const LIBRARY_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export interface SupabaseEnv {
  url: string;
  anonKey: string;
}

/** The project from the environment (`SUPABASE_URL`, `SUPABASE_ANON_KEY`); `null` when absent (CI, previews). */
export function supabaseEnv(env: Record<string, string | undefined>): SupabaseEnv | null {
  const url = env.SUPABASE_URL?.replace(/\/+$/, "");
  const anonKey = env.SUPABASE_ANON_KEY;
  return url && anonKey ? { url, anonKey } : null;
}

export class DataError extends Error {}

export function supabaseData(env: SupabaseEnv, fetchImpl: typeof fetch = fetch): SiteData {
  const headers = { apikey: env.anonKey, Authorization: `Bearer ${env.anonKey}`, "Content-Type": "application/json" };
  const columns = "slug,title,summary,category,doc,updated_at";
  const rows = async (query: string): Promise<LibraryRow[]> => {
    const res = await fetchImpl(`${env.url}/rest/v1/library_boards?select=${columns}&${query}`, { headers });
    if (!res.ok) throw new DataError(`library_boards: HTTP ${res.status}`);
    return (await res.json()) as LibraryRow[];
  };
  return {
    library: () => rows("order=category.asc,title.asc&limit=500"),
    async libraryItem(slug) {
      if (!LIBRARY_SLUG.test(slug)) return null;
      return (await rows(`slug=eq.${slug}&limit=1`))[0] ?? null;
    },
    async sharedBoard(slug) {
      const res = await fetchImpl(`${env.url}/rest/v1/rpc/get_shared_board`, {
        method: "POST",
        headers,
        body: JSON.stringify({ slug }),
      });
      if (!res.ok) throw new DataError(`get_shared_board: HTTP ${res.status}`);
      const rows = (await res.json()) as SharedBoardRow[];
      return rows[0] ?? null;
    },
  };
}

/** No project configured: nothing is shared. */
export const emptyData: SiteData = {
  sharedBoard: async () => null,
  library: async () => [],
  libraryItem: async () => null,
};

/** Data kept in memory, for the tests and the local preview (`pnpm --filter trama-site serve`). */
export function memoryData(shared: Record<string, SharedBoardRow>, library: readonly LibraryRow[] = []): SiteData {
  const sorted = [...library].sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title));
  return {
    sharedBoard: async (slug) => shared[slug] ?? null,
    library: async () => sorted,
    libraryItem: async (slug) => sorted.find((r) => r.slug === slug) ?? null,
  };
}
