/**
 * Every page the rail and ⌘K lead to (plan 2.0, T4), in one list so the two never disagree. Routes do not
 * change: `#/oggi`, `#/settimana/...`, `#/partite/...`, `#/squadra/...`, `#/` (docs/ARCHITETTURA.md §4.1).
 */
import { it } from "../it";

const n = it.nav;
const k = n.commands.keywords;

/** Who shows a page: the team's core (any active module), a product, or «Oggi». */
export type Owner = "team" | "today" | "train" | "squad" | "board";

export interface PageLink {
  id: string;
  label: string;
  href: string;
  owner: Owner;
  keywords: string;
  /** Also active for these addresses (the hash without the query). */
  match?: RegExp;
  /** Shown only with the product's right (not just known). */
  needsActive?: boolean;
}

export const TEAM_PAGES: readonly PageLink[] = [
  {
    id: "roster",
    label: n.squad.roster,
    href: "#/squadra",
    owner: "team",
    keywords: k.roster,
    match: /^#\/(squadra|squadra\/giocatore\/.*|settimana\/giocatori.*)$/,
  },
  { id: "calendar", label: n.squad.calendar, href: "#/squadra/calendario", owner: "team", keywords: k.calendar },
  { id: "staff", label: n.squad.staff, href: "#/squadra/staff", owner: "team", keywords: k.staff },
];

export const PRODUCT_PAGES: readonly PageLink[] = [
  { id: "today", label: n.today, href: "#/oggi", owner: "today", keywords: k.today },
  {
    id: "week",
    label: n.train.week,
    href: "#/settimana",
    owner: "train",
    keywords: k.week,
    match: /^#\/settimana(\/(campo|stampa)\/.*)?$/,
  },
  { id: "season", label: n.train.season, href: "#/settimana/stagione", owner: "train", keywords: k.season },
  {
    id: "method",
    label: n.train.method,
    href: "#/settimana/metodo",
    owner: "train",
    keywords: k.method,
    match: /^#\/settimana\/(metodo|modello)/,
  },
  { id: "library", label: n.train.library, href: "#/settimana/libreria", owner: "train", keywords: k.library },
  {
    id: "matches",
    label: n.squad.matches,
    href: "#/partite",
    owner: "squad",
    keywords: k.matches,
    match: /^#\/partite(\/(stampa|report)\/.*)?$/,
  },
  {
    id: "stats",
    label: n.squad.stats,
    href: "#/partite/statistiche",
    owner: "squad",
    keywords: k.stats,
  },
  {
    id: "standings",
    label: n.squad.standings,
    href: "#/partite/classifica",
    owner: "squad",
    keywords: k.standings,
    match: /^#\/partite\/(classifica|squalifiche)/,
  },
  { id: "boards", label: n.boards, href: "#/", owner: "board", keywords: k.boards, match: /^#\/(b\/.*)?$/ },
];

/** The page an address belongs to (for the selected tab). */
export function pageOf(hash: string, pages: readonly PageLink[]): PageLink | undefined {
  const path = (hash || "#/").replace(/\?.*$/, "");
  return pages.find((p) => (p.match ? p.match.test(path) : path === p.href || path.startsWith(`${p.href}/`)));
}
