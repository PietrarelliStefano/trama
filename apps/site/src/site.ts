/** Addresses and the fixed pages of the site: the one list used by the build, the sitemap and the tests. */
import { it } from "./it";

export const SITE_URL = "https://tramafootball.com";
export const APP_URL = "https://tramafootball.app";
/**
 * Who can enter (docs/BETA_INVITO.md): `invite` = «Chiedi l'invito» towards /invito and «Hai un invito? Entra» towards the app;
 * `open` = «Entra gratis» as in the public beta of 03/12. Change it together with `access_mode` in the database.
 */
export const SITE_ACCESS: "invite" | "open" = "invite";

/** The app's page that copies an exercise of the library into the user's boards (after the sign-in, S7). */
export const appCopyUrl = (slug: string) => `${APP_URL}/#/esercizio/${slug}`;

export type ProductKey = keyof typeof it.products;
export const PRODUCT_KEYS = ["board", "train", "squad", "match"] as const satisfies readonly ProductKey[];

/** The products of the free public beta (docs/PIANO_BETA_PUBBLICA.md): Trama Match is not part of it. */
export const BETA_PRODUCTS = ["board", "train", "squad"] as const satisfies readonly ProductKey[];
export const inBeta = (k: ProductKey) => (BETA_PRODUCTS as readonly string[]).includes(k);

/**
 * The products with a short video of the app (S6, recorded by scripts/record-videos.mjs into `public/media/`):
 * Trama Match is a Mac app in another repository, so it has none here.
 */
export const VIDEO_PRODUCTS = ["board", "train", "squad"] as const satisfies readonly ProductKey[];
export type VideoProduct = (typeof VIDEO_PRODUCTS)[number];
export const hasVideo = (k: ProductKey): k is VideoProduct => (VIDEO_PRODUCTS as readonly string[]).includes(k);
/** The files of a video: WebM first (smaller where it plays), MP4 for Safari, the poster shown before it loads. */
export const videoFiles = (k: VideoProduct) => ({
  webm: `/media/${k}.webm`,
  mp4: `/media/${k}.mp4`,
  poster: `/media/${k}.webp`,
});
/** Size of the encoded videos (scripts/record-videos.mjs). */
export const VIDEO_SIZE = { width: 960, height: 600 } as const;

export type StaticPage =
  | { kind: "home"; path: "/" }
  | { kind: "product"; path: string; product: ProductKey }
  | { kind: "invite"; path: "/invito" }
  | { kind: "contacts"; path: "/contatti" }
  | { kind: "privacy"; path: "/privacy" }
  | { kind: "terms"; path: "/termini" }
  | { kind: "betaTerms"; path: "/termini-beta" };

/** Every fixed page, in the order of the sitemap. */
export const STATIC_PAGES: readonly StaticPage[] = [
  { kind: "home", path: "/" },
  ...PRODUCT_KEYS.map((product) => ({ kind: "product" as const, path: it.products[product].path, product })),
  { kind: "invite", path: "/invito" },
  { kind: "contacts", path: "/contatti" },
  { kind: "privacy", path: "/privacy" },
  { kind: "terms", path: "/termini" },
  { kind: "betaTerms", path: "/termini-beta" },
];

/** The file a fixed page is written to: `/` → `index.html`, `/contatti` → `contatti.html` (served at `/contatti`). */
export const fileOf = (path: string): string => (path === "/" ? "index.html" : `${path.slice(1)}.html`);

/** Absolute address of a path of the site, for canonical links, Open Graph and the sitemap. */
export const absolute = (path: string): string => `${SITE_URL}${path === "/" ? "/" : path}`;

/** A shared board's slug, as `share_board` makes it (22 URL-safe characters). */
export const SHARED_SLUG = /^[A-Za-z0-9_-]{22}$/;
