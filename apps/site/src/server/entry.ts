/**
 * The server bundle (built by scripts/build.mjs with Vite, React and the packages inside): the Vercel function
 * that answers `/b/<slug>` (Build Output API, `render.func`) and the fixed pages the build writes to `static/`.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { emptyData, memoryData, supabaseData, supabaseEnv, type SiteData } from "../data";
import { DEMO_SHARED_SLUG, demoBoard, demoLibrary } from "../demo";
import type { Assets } from "../html";
import { renderNotFound, renderStaticPage } from "../pages/static";
import { fileOf, STATIC_PAGES } from "../site";
import { respond } from "./respond";

export { respond } from "./respond";
export { outputConfig, robotsTxt } from "./output";

/** Files of the built client, put here by the build (`define`). */
declare const __SITE_ASSETS__: Assets;

/** Every fixed file of the site: the pages, the 404 page and robots.txt. */
export function staticFiles(assets: Assets = __SITE_ASSETS__): { file: string; body: string }[] {
  return [
    ...STATIC_PAGES.map((page) => ({ file: fileOf(page.path), body: renderStaticPage(page, assets) })),
    { file: "404.html", body: renderNotFound(assets) },
  ];
}

/** The demo data of the local preview (scripts/serve.mjs). */
export function demoData(): SiteData {
  const doc = demoBoard();
  return memoryData({ [DEMO_SHARED_SLUG]: { title: doc.title, doc } }, demoLibrary());
}

/** Supabase when configured, nothing otherwise (previews): the function never fails for a missing variable. */
function data(): SiteData {
  const env = supabaseEnv(process.env);
  return env ? supabaseData(env) : emptyData;
}

export async function handle(req: IncomingMessage, res: ServerResponse, source: SiteData = data()): Promise<void> {
  // Vercel's route passes the asked path as `p` (`/b/<slug>` → `/render?p=/b/<slug>`); the local preview does not.
  const url = new URL(req.url ?? "/", "http://localhost");
  const reply = await respond(url.searchParams.get("p") ?? url.pathname, source, __SITE_ASSETS__);
  res.writeHead(reply.status, reply.headers);
  res.end(req.method === "HEAD" ? undefined : reply.body);
}

export default function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  return handle(req, res);
}
