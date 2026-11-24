/**
 * Addresses that open one piece of information directly (24/11: «Apri» in «Da fare» goes to the thing it talks
 * about, not to the page that contains it). Each page reads its own form back from the address.
 */
export type MatchStepSlug = "convocazione" | "distinta" | "piano" | "risultato";
export type SessionTabSlug = "modifica" | "dopo";

/** One match of Squad, on one of its four steps: `#/partite/partita/<id>/<step>`. */
export const matchHref = (eventId: string, step: MatchStepSlug) => `#/partite/partita/${eventId}/${step}`;

/** One session of Train in its week, optionally on «Modifica» or on «Dopo» (attendance and RPE). */
export const sessionHref = (monday: string, eventId: string, tab?: SessionTabSlug) =>
  `#/settimana/seduta/${monday}/${eventId}${tab ? `/${tab}` : ""}`;

/** The coach's review of the match of a week («Com'è andata la partita?»), opened on its dialog. */
export const reviewHref = (monday: string) => `#/settimana/dopo-partita/${monday}`;

export const MATCH_STEP_OF_SLUG = {
  convocazione: "callup",
  distinta: "lineup",
  piano: "plan",
  risultato: "result",
} as const satisfies Record<MatchStepSlug, string>;

export const SESSION_TAB_OF_SLUG = { modifica: "edit", dopo: "after" } as const satisfies Record<
  SessionTabSlug,
  string
>;

/** `#/partite/partita/<id>/<step>` read back: the match and its step (Squad's `Tab`). */
export function readMatchHref(
  hash: string,
): { eventId: string; step: (typeof MATCH_STEP_OF_SLUG)[MatchStepSlug] } | null {
  const m = /^#\/partite\/partita\/([\w-]+)(?:\/(convocazione|distinta|piano|risultato))?\/?$/.exec(hash);
  return m ? { eventId: m[1]!, step: MATCH_STEP_OF_SLUG[(m[2] as MatchStepSlug | undefined) ?? "convocazione"] } : null;
}

/** `#/settimana/seduta/<monday>/<id>[/<tab>]` read back. */
export function readSessionHref(
  hash: string,
): { monday: string; eventId: string; tab: (typeof SESSION_TAB_OF_SLUG)[SessionTabSlug] | null } | null {
  const m = /^#\/settimana\/seduta\/(\d{4}-\d{2}-\d{2})\/([\w-]+)(?:\/(modifica|dopo))?\/?$/.exec(hash);
  return m ? { monday: m[1]!, eventId: m[2]!, tab: m[3] ? SESSION_TAB_OF_SLUG[m[3] as SessionTabSlug] : null } : null;
}

/** `#/settimana/dopo-partita/<monday>` read back. */
export const readReviewHref = (hash: string): string | null =>
  /^#\/settimana\/dopo-partita\/(\d{4}-\d{2}-\d{2})\/?$/.exec(hash)?.[1] ?? null;
