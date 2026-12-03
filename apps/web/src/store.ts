/**
 * Where boards live (§9): in the account when signed in to Supabase, otherwise in this browser.
 * Without VITE_SUPABASE_URL / VITE_SUPABASE_KEY the app is local only.
 */
import { browserStore, SupabaseBoardStore, type BoardStore } from "@trama/board-store";
import {
  CoreData,
  MemoryCoreData,
  MemoryPlayers,
  SupabasePlayers,
  type CoreApi,
  type PlayersApi,
} from "@trama/core-data";
import type { Grant } from "@trama/plans";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { instrumentBoards, instrumentCore } from "./telemetry/instrument";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;

/** The Supabase client, or null when the app runs without an account backend. */
export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        // PKCE: Google sends back `?code=` in the query string, which leaves the hash routes alone.
        auth: { persistSession: true, detectSessionInUrl: true, flowType: "pkce" },
      })
    : null;

/** The archive of this browser (always available, also to import into the account). */
export const localStore: BoardStore = browserStore();

/** In the account; saves counted for the beta (docs/BETA_ADMIN.md §5). */
export const cloudStore = (client: SupabaseClient): BoardStore => instrumentBoards(new SupabaseBoardStore(client));

/** Where shared links are read (also without an account): the database, or this browser without one. */
export const sharedStore: BoardStore = supabase ? new SupabaseBoardStore(supabase) : localStore;

/**
 * The suite's core (teams, squad, calendar): on Supabase with an account, in memory without one
 * (development and browser tests only: in production the app opens only after signing in).
 */
export const core: CoreApi = instrumentCore(
  supabase ? new CoreData(supabase) : new MemoryCoreData(undefined, undefined, devGrants()),
);

// Browser tests only, without an account backend (never in production, which always has one): the e2e saves «from
// another device» through this to check the conflict dialog (docs/PIANO_CRITICITA.md, C2).
if (!supabase && typeof window !== "undefined") (window as unknown as { tramaTestCore?: CoreApi }).tramaTestCore = core;

/**
 * Without an account only (development, browser tests): rights to pretend, from localStorage
 * `trama.memory.grants` (e.g. [{"module":"board","tier":"free"},{"module":"train","tier":"pro"}]).
 * Never read with an account: there the database decides.
 */
function devGrants(): Grant[] | undefined {
  try {
    const raw = localStorage.getItem("trama.memory.grants");
    return raw ? (JSON.parse(raw) as Grant[]) : undefined;
  } catch {
    return undefined;
  }
}

/** Accounts of players and guardians (docs/PIANO_GIOCATORI.md): behind the switch of the organisation, in the database. */
export const players: PlayersApi = supabase ? new SupabasePlayers(supabase) : new MemoryPlayers();
