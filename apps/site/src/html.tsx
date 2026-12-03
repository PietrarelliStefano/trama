/** The HTML document of every page: head for search engines and chats, header, footer (docs/PIANO_SITO.md §3). */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { it } from "./it";
import { OG_HEIGHT, OG_WIDTH } from "./og";
import { absolute, APP_URL, PRODUCT_KEYS } from "./site";

/** The built files a page links to (Vite manifest): one stylesheet, the board player when a page shows a board. */
export interface Assets {
  css: string;
  player: string;
  /** Starts the app's videos when they come on screen (S6). */
  video: string;
  /** Passes the visit's `?da=` to the links towards the app (public beta, block 3); on every page. */
  origin?: string;
  /** Fonts every page uses at once (Archivo for titles, Inter 400 for text), preloaded so they do not wait for the CSS. */
  fonts?: readonly string[];
}

/** Files copied at build time from @trama/tokens (scripts/build.mjs) and the theme script of `public/`. */
export const BRAND_FILES = {
  wordmarkDark: "/brand/trama-wordmark-dark.svg",
  wordmarkLight: "/brand/trama-wordmark-light.svg",
  theme: "/theme.js",
} as const;

export interface Head {
  title: string;
  description: string;
  /** Path of the page on the site; absent = no canonical link (pages that are not indexed). */
  path?: string;
  /** `noindex`: shared boards and error pages. */
  noindex?: boolean;
  /** JSON-LD objects (schema.org). */
  jsonLd?: readonly object[];
  /** Open Graph type, `website` by default. */
  ogType?: "website" | "article";
  /** Open Graph picture (1200 × 630 PNG); absent = the site's picture written by the build. */
  image?: { path: string; alt: string };
}

/** The site's Open Graph picture, written by the build (scripts/build.mjs) from the home's payoff and showcase board. */
export const SITE_OG_IMAGE = "/og.png";

/** JSON for a `<script>` block: `<` escaped so a title cannot close the tag. */
export const scriptJson = (value: unknown): string => JSON.stringify(value).replace(/</g, "\\u003c");

function SiteHeader() {
  return (
    <header className="site-header">
      <a className="brand" href="/" aria-label={it.brand}>
        <img className="on-dark" src={BRAND_FILES.wordmarkDark} alt="" width={94} height={40} />
        <img className="on-light" src={BRAND_FILES.wordmarkLight} alt="" width={94} height={40} />
      </a>
      <nav aria-label={it.nav.label}>
        <ul>
          {PRODUCT_KEYS.map((k) => (
            <li key={k} className="nav-product">
              <a href={it.products[k].path}>{it.products[k].name}</a>
            </li>
          ))}
          <li>
            <a href="/libreria">{it.nav.library}</a>
          </li>
          <li>
            <a href="/piani">{it.nav.plans}</a>
          </li>
          <li>
            <button
              type="button"
              className="theme-toggle"
              data-theme-toggle
              aria-label={it.nav.theme}
              title={it.nav.theme}
            >
              <span aria-hidden="true" />
            </button>
          </li>
          <li>
            <a className="primary" href={APP_URL}>
              {it.nav.signIn}
            </a>
          </li>
        </ul>
      </nav>
    </header>
  );
}

function SiteFooter({ year }: { year: number }) {
  return (
    <footer className="site-footer" aria-label={it.footer.label}>
      <ul>
        {PRODUCT_KEYS.map((k) => (
          <li key={k}>
            <a href={it.products[k].path}>{it.products[k].name}</a>
          </li>
        ))}
        <li>
          <a href="/piani">{it.nav.plans}</a>
        </li>
        <li>
          <a href="/libreria">{it.nav.library}</a>
        </li>
        <li>
          <a href="/contatti">{it.footer.contacts}</a>
        </li>
        <li>
          <a href="/privacy">{it.footer.privacy}</a>
        </li>
        <li>
          <a href="/termini-beta">{it.footer.betaTerms}</a>
        </li>
        <li>
          <a href="/termini">{it.footer.terms}</a>
        </li>
      </ul>
      <p>
        {it.footer.rights(year)}
        {it.footer.company && ` · ${it.footer.company}`}
      </p>
    </footer>
  );
}

/** A whole page as an HTML string. `scripts` are the module scripts the page needs (the player). */
export function renderDocument(
  head: Head,
  body: ReactNode,
  assets: Assets,
  options: { scripts?: readonly string[]; year?: number } = {},
): string {
  const year = options.year ?? new Date().getFullYear();
  const url = head.path === undefined ? undefined : absolute(head.path);
  const image = head.image ?? { path: SITE_OG_IMAGE, alt: it.og.siteAlt };
  const page = renderToStaticMarkup(
    <html lang="it" data-theme="dark">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <script src={BRAND_FILES.theme} />
        <title>{head.title}</title>
        <meta name="description" content={head.description} />
        {head.noindex && <meta name="robots" content="noindex" />}
        {url && <link rel="canonical" href={url} />}
        <meta property="og:site_name" content={it.brand} />
        <meta property="og:locale" content="it_IT" />
        <meta property="og:type" content={head.ogType ?? "website"} />
        <meta property="og:title" content={head.title} />
        <meta property="og:description" content={head.description} />
        {url && <meta property="og:url" content={url} />}
        <meta property="og:image" content={absolute(image.path)} />
        <meta property="og:image:type" content="image/png" />
        <meta property="og:image:width" content={String(OG_WIDTH)} />
        <meta property="og:image:height" content={String(OG_HEIGHT)} />
        <meta property="og:image:alt" content={image.alt} />
        <meta name="twitter:card" content="summary_large_image" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        {assets.fonts?.map((href) => (
          <link key={href} rel="preload" href={href} as="font" type="font/woff2" crossOrigin="anonymous" />
        ))}
        <link rel="stylesheet" href={assets.css} />
        {assets.origin && <script type="module" src={assets.origin} />}
        {options.scripts?.map((src) => (
          // Low priority: the board and the videos come after the text, the stylesheet and the fonts (S6, Lighthouse).
          <script key={src} type="module" src={src} {...{ fetchpriority: "low" }} />
        ))}
        {head.jsonLd?.map((data, i) => (
          <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: scriptJson(data) }} />
        ))}
      </head>
      <body>
        <a className="skip" href="#contenuto">
          {it.skip}
        </a>
        <SiteHeader />
        <main id="contenuto">{body}</main>
        <SiteFooter year={year} />
      </body>
    </html>,
  );
  return `<!doctype html>${page}`;
}
