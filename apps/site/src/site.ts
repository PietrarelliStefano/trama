/** Addresses and the fixed pages of the site: the one list used by the build, the sitemap and the tests. */
import { it } from "./it";

export const SITE_URL = "https://tramafootball.com";
export const APP_URL = "https://tramafootball.app";

export type ProductKey = keyof typeof it.products;
export const PRODUCT_KEYS = ["board", "train", "squad", "match"] as const satisfies readonly ProductKey[];

export type StaticPage =
  | { kind: "home"; path: "/" }
  | { kind: "product"; path: string; product: ProductKey }
  | { kind: "plans"; path: "/piani" }
  | { kind: "contacts"; path: "/contatti" }
  | { kind: "privacy"; path: "/privacy" }
  | { kind: "terms"; path: "/termini" };

/** Every fixed page, in the order of the sitemap. */
export const STATIC_PAGES: readonly StaticPage[] = [
  { kind: "home", path: "/" },
  ...PRODUCT_KEYS.map((product) => ({ kind: "product" as const, path: it.products[product].path, product })),
  { kind: "plans", path: "/piani" },
  { kind: "contacts", path: "/contatti" },
  { kind: "privacy", path: "/privacy" },
  { kind: "terms", path: "/termini" },
];

/** The file a fixed page is written to: `/` → `index.html`, `/piani` → `piani.html` (served at `/piani`). */
export const fileOf = (path: string): string => (path === "/" ? "index.html" : `${path.slice(1)}.html`);

/** Absolute address of a path of the site, for canonical links, Open Graph and the sitemap. */
export const absolute = (path: string): string => `${SITE_URL}${path === "/" ? "/" : path}`;

/** A shared board's slug, as `share_board` makes it (22 URL-safe characters). */
export const SHARED_SLUG = /^[A-Za-z0-9_-]{22}$/;
