/**
 * What the site reads from Supabase, always with the public key (docs/PIANO_SITO.md S-f): shared boards through
 * `get_shared_board` (granted to `anon`). Plain REST with `fetch`, injectable in the tests; no Supabase client.
 */
export interface SharedBoardRow {
  title: string;
  doc: unknown;
}

export interface SiteData {
  /** A board shared with a link; `null` when the slug is unknown or the board is private again. */
  sharedBoard(slug: string): Promise<SharedBoardRow | null>;
}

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
  return {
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
};

/** Data kept in memory, for the tests and the local preview (`pnpm --filter trama-site serve`). */
export function memoryData(shared: Record<string, SharedBoardRow>): SiteData {
  return {
    sharedBoard: async (slug) => shared[slug] ?? null,
  };
}
