/**
 * Where the tester came from (docs/PIANO_BETA_PUBBLICA.md, block 3): `?da=` in the address the site's «Entra gratis» opens,
 * kept in this browser until the first sign-in, then given to the database once (`beta_origin`, which normalises it and saves
 * nothing for those who object to the measuring). Read before anything else rewrites the address (imported first in main.tsx).
 */
const KEY = "trama.da";
/** Longer than any valid value; the database cuts what is not on its list to 40 characters anyway. */
const MAX = 80;

/** The `da` of an address, cleaned of what cannot be a label (the database decides what it means). */
export function readDa(search: string): string | null {
  const raw = new URLSearchParams(search).get("da");
  const v = raw?.trim().slice(0, MAX);
  return v ? v : null;
}

/** The address without `da` (the rest of the query and the hash stay). */
export function withoutDa(href: string): string {
  const url = new URL(href);
  url.searchParams.delete("da");
  return url.pathname + url.search + url.hash;
}

/** Keeps the first `da` seen in this browser, and takes it off the address. */
export function captureOrigin(): void {
  if (typeof location === "undefined") return;
  const da = readDa(location.search);
  if (!da) return;
  try {
    if (!localStorage.getItem(KEY)) localStorage.setItem(KEY, da);
  } catch {
    // Storage blocked: with the link by email the value still travels in the user's metadata, for this visit only.
    memory = da;
  }
  history.replaceState(history.state, "", withoutDa(location.href));
}

let memory: string | null = null;

/** The value kept for the first sign-in, or null. */
export function pendingOrigin(): string | null {
  try {
    return localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

/** Given to the database: forget it. */
export function forgetOrigin(): void {
  memory = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing stored.
  }
}

captureOrigin();
