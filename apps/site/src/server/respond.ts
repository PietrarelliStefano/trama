/**
 * The pages written on request (docs/PIANO_SITO.md S-c): shared boards with a 60 s CDN cache (§9.2 of the board
 * design), the library and the sitemap with 5 minutes. Pure apart from the data source: the Vercel function and the local preview call it, and so do the tests.
 */
import { LIBRARY_SLUG, type LibraryRow, type SiteData } from "../data";
import type { Assets } from "../html";
import { libraryPath, libraryPreview, renderLibrary, renderLibraryItem } from "../pages/library";
import { renderSharedBoard, renderSharedMissing } from "../pages/shared";
import { renderNotFound, renderUnavailable } from "../pages/static";
import { absolute, SHARED_SLUG, STATIC_PAGES } from "../site";

export interface Reply {
  status: number;
  headers: Record<string, string>;
  body: string;
}

const HTML = "text/html; charset=utf-8";
/** CDN cache only (browsers revalidate): a board made private again stops being served within a minute. */
export const SHARED_CACHE = "public, max-age=0, s-maxage=60";
const NO_STORE = "no-store";

/** Sitemap and library: five minutes on the CDN, so a board taken out of the library disappears quickly. */
export const LIST_CACHE = "public, max-age=0, s-maxage=300";

const xmlEscape = (s: string) =>
  s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

const url = (path: string, lastmod?: string) =>
  `<url><loc>${xmlEscape(absolute(path))}</loc>${lastmod ? `<lastmod>${lastmod.slice(0, 10)}</lastmod>` : ""}</url>`;

/** The sitemap: the fixed pages, the library and its published exercises (docs/PIANO_SITO.md §3). */
export function sitemapXml(library: readonly LibraryRow[] = []): string {
  const urls = [
    ...STATIC_PAGES.map((p) => url(p.path)),
    url("/libreria"),
    ...library.map((r) => url(libraryPath(r.slug), r.updated_at)),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>\n`;
}

export async function respond(path: string, data: SiteData, assets: Assets): Promise<Reply> {
  try {
    return await answer(path, data, assets);
  } catch {
    return {
      status: 503,
      headers: { "Content-Type": HTML, "Cache-Control": NO_STORE },
      body: renderUnavailable(assets),
    };
  }
}

const notFound = (assets: Assets): Reply => ({
  status: 404,
  headers: { "Content-Type": HTML, "Cache-Control": NO_STORE },
  body: renderNotFound(assets),
});

async function answer(path: string, data: SiteData, assets: Assets): Promise<Reply> {
  if (path === "/sitemap.xml")
    return {
      status: 200,
      headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": LIST_CACHE },
      body: sitemapXml(await data.library()),
    };
  if (path === "/libreria" || path === "/libreria/")
    return {
      status: 200,
      headers: { "Content-Type": HTML, "Cache-Control": LIST_CACHE },
      body: renderLibrary(await data.library(), assets),
    };
  const item = /^\/libreria\/([^/]+?)(\.svg)?$/.exec(path);
  if (item) {
    const slug = item[1]!;
    const row = LIBRARY_SLUG.test(slug) ? await data.libraryItem(slug) : null;
    if (!row) return notFound(assets);
    if (item[2]) {
      const svg = libraryPreview(row);
      return svg
        ? { status: 200, headers: { "Content-Type": "image/svg+xml", "Cache-Control": LIST_CACHE }, body: svg }
        : notFound(assets);
    }
    const page = renderLibraryItem(row, await data.library(), assets);
    return page
      ? { status: 200, headers: { "Content-Type": HTML, "Cache-Control": LIST_CACHE }, body: page }
      : notFound(assets);
  }
  const shared = /^\/b\/([^/]+)\/?$/.exec(path);
  if (shared) {
    const slug = decodeURIComponent(shared[1]!);
    const headers = { "Content-Type": HTML, "X-Robots-Tag": "noindex", "Cache-Control": SHARED_CACHE };
    let row;
    try {
      row = SHARED_SLUG.test(slug) ? await data.sharedBoard(slug) : null;
    } catch {
      return { status: 503, headers: { ...headers, "Cache-Control": NO_STORE }, body: renderUnavailable(assets) };
    }
    const page = row && renderSharedBoard(row.title, row.doc, assets);
    return page ? { status: 200, headers, body: page } : { status: 404, headers, body: renderSharedMissing(assets) };
  }
  return notFound(assets);
}
