/**
 * Where a visitor came from (docs/PIANO_BETA_PUBBLICA.md, block 3): the `?da=` of the link that brought them to the site (the
 * bio of Instagram, a reel, a video), passed on to the app by «Entra gratis» and the other links to it. Without one the
 * site says `sito`. The app keeps it until the first sign-in; the database decides what it means.
 */
import { APP_URL } from "./site";

/** Longer than any valid value (the database cuts what is not on its list). */
const MAX = 80;

/** The `da` of this visit: the address first, then what this tab kept; `sito` when neither has one. */
export function originOf(search: string, kept: string | null): string {
  const fromUrl = new URLSearchParams(search).get("da")?.trim().slice(0, MAX);
  return fromUrl || kept || "sito";
}

/** A link to the app with `?da=` before its hash (the app reads it from the query); other links unchanged. */
export function withDa(href: string, da: string): string {
  if (!href.startsWith(APP_URL)) return href;
  const url = new URL(href);
  url.searchParams.set("da", da);
  return url.toString();
}
