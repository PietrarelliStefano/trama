/**
 * Terms of the public beta (docs/PIANO_BETA_PUBBLICA.md, block 1): the version the app asks for and the two functions of
 * the database. When the text on the site (/termini-beta, /privacy) changes, raise TERMS_VERSION: everyone accepts again.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

/** The date of the draft on the site (apps/site/src/it.ts, betaTerms.updated). */
export const TERMS_VERSION = "2026-12-05";

/** Where the texts are: the site (VITE_SITE_URL in production, its own domain otherwise). */
export const termsLinks = (site: string) => {
  const base = (site || "https://tramafootball.com").replace(/\/+$/, "");
  return { terms: `${base}/termini-beta`, privacy: `${base}/privacy` };
};

export type MyTerms = { version: string; acceptedAt: string } | null;

/** True when the user has accepted the current version. */
export const accepted = (mine: MyTerms, current = TERMS_VERSION): boolean => mine?.version === current;

/**
 * Whether the gate opens: the current version accepted, or the admin (the service's owner and data controller, who writes
 * the terms and does not accept them as a tester).
 */
export const mayEnter = (mine: MyTerms, admin: boolean, current = TERMS_VERSION): boolean =>
  admin || accepted(mine, current);

export async function myTerms(db: SupabaseClient): Promise<MyTerms> {
  const { data, error } = await db.rpc("my_terms");
  if (error) throw new Error(error.message);
  return (data as MyTerms) ?? null;
}

export async function acceptTerms(db: SupabaseClient, version = TERMS_VERSION): Promise<void> {
  const { error } = await db.rpc("accept_terms", { p_version: version });
  if (error) throw new Error(error.message);
}
