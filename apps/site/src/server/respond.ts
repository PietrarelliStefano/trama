/**
 * The pages written on request (docs/PIANO_SITO.md S-c): shared boards with a 60 s CDN cache (§9.2 of the board
 * design). Pure apart from the data source: the Vercel function and the local preview call it, and so do the tests.
 */
import type { SiteData } from "../data";
import type { Assets } from "../html";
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

/** The sitemap: the fixed pages (docs/PIANO_SITO.md §3). */
export function sitemapXml(): string {
  const urls = STATIC_PAGES.map((p) => `<url><loc>${xmlEscape(absolute(p.path))}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>\n`;
}

export async function respond(path: string, data: SiteData, assets: Assets): Promise<Reply> {
  if (path === "/sitemap.xml")
    return {
      status: 200,
      headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": LIST_CACHE },
      body: sitemapXml(),
    };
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
  return {
    status: 404,
    headers: { "Content-Type": HTML, "Cache-Control": NO_STORE },
    body: renderNotFound(assets),
  };
}
