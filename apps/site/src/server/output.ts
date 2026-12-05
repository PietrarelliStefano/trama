/** Vercel's routing of the site (Build Output API v3, `config.json`) and robots.txt (docs/PIANO_SITO.md §3). */
import { absolute, APP_URL } from "../site";

/** Same rules as the app's vercel.json (docs/PIANO_CRITICITA.md C4), narrowed to what the site loads. */
export const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
};

/** Paths answered by the function (`render.func`), as route sources. */
export const FUNCTION_ROUTES = [
  "/b/[^/]+",
  "/sitemap\\.xml",
  "/libreria",
  "/libreria/[a-z0-9-]+(?:\\.svg|\\.png)?",
] as const;

/** `pages`: the fixed pages other than the home and 404 (`contatti.html`…), served without `.html`. */
export function outputConfig(pages: readonly string[]) {
  return {
    version: 3,
    routes: [
      { src: "/(.*)", headers: SECURITY_HEADERS, continue: true },
      { src: "/assets/(.*)", headers: { "Cache-Control": "public, max-age=31536000, immutable" }, continue: true },
      { src: "/accedi/?", status: 302, headers: { Location: APP_URL } },
      // The request for an invitation (docs/BETA_INVITO.md §10): the form's POST goes to the function, the GET is the page.
      { src: "/invito", methods: ["POST"], dest: "/render?p=/invito" },
      // No prices while the beta is free (docs/PIANO_BETA_PUBBLICA.md, block 5): the old plans page goes to the home.
      { src: "/piani/?", status: 308, headers: { Location: "/" } },
      // One address per page: no trailing slash, no `.html`.
      { src: "/(.+)/", status: 308, headers: { Location: "/$1" } },
      { src: "/(.+)\\.html", status: 308, headers: { Location: "/$1" } },
      { handle: "filesystem" },
      ...FUNCTION_ROUTES.map((src) => ({ src: `(${src})`, dest: "/render?p=$1" })),
      { src: "/.*", status: 404, dest: "/404.html" },
    ],
    overrides: Object.fromEntries(pages.map((file) => [file, { path: file.replace(/\.html$/, "") }])),
  };
}

export function robotsTxt(): string {
  return ["User-agent: *", "Disallow: /b/", "Disallow: /render", "", `Sitemap: ${absolute("/sitemap.xml")}`, ""].join(
    "\n",
  );
}
