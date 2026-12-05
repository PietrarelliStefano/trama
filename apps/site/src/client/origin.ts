/**
 * Passes the visit's `?da=` to every link towards the app (docs/PIANO_BETA_PUBBLICA.md, block 3) and to the request for an
 * invitation (the form's hidden `da`, docs/BETA_INVITO.md §10), kept for the visit in this tab so that moving between the
 * site's pages does not lose it. No cookie, nothing sent anywhere: the link and the form carry it.
 */
import { originOf, withDa } from "../origin";

const KEY = "trama-site-da";
let kept: string | null = null;
try {
  kept = sessionStorage.getItem(KEY);
} catch {
  // Storage blocked: only this page's address counts.
}
const da = originOf(location.search, kept);
try {
  if (da !== "sito") sessionStorage.setItem(KEY, da);
} catch {
  // Not kept.
}
for (const a of document.querySelectorAll<HTMLAnchorElement>("a[href]")) {
  const next = withDa(a.href, da);
  if (next !== a.href) a.href = next;
}
for (const input of document.querySelectorAll<HTMLInputElement>("input[data-origin]")) {
  if (!input.value) input.value = da;
}
