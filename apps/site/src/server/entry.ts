/**
 * The server bundle (built by scripts/build.mjs with Vite, React and the packages inside): the Vercel function
 * that answers `/b/<slug>` (Build Output API, `render.func`) and the fixed pages the build writes to `static/`.
 */
import { existsSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { emptyData, memoryData, supabaseData, supabaseEnv, type SiteData } from "../data";
import { DEMO_SHARED_SLUG, demoBoard, demoLibrary } from "../demo";
import type { Assets } from "../html";
import { renderNotFound, renderStaticPage } from "../pages/static";
import { fileOf, STATIC_PAGES } from "../site";
import { ogRenderer, OG_FONTS, ogSvg, type OgCard } from "../og";
import { boardView } from "../board";
import { it } from "../it";
import { showcaseBoard } from "../showcase";
import { respond, type OgDraw } from "./respond";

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

/**
 * The Open Graph renderer with the files the build puts next to the function (`resvg.wasm`, `fonts/`); `undefined`
 * when they are missing, and the PNG addresses answer 404 instead of failing.
 */
export function ogFromDir(dir: string): OgDraw | undefined {
  if (!existsSync(join(dir, "resvg.wasm"))) return undefined;
  return ogRenderer(() => ({
    wasm: readFileSync(join(dir, "resvg.wasm")),
    fonts: OG_FONTS.map((f) => readFileSync(join(dir, "fonts", f))),
  }));
}

/** The site's own picture (`/og.png`): the home's payoff beside the showcase board. */
export function siteOgCard(): OgCard {
  return {
    eyebrow: it.brand,
    title: it.home.heading.join(" "),
    lines: it.home.heading,
    boardSvg: boardView(showcaseBoard(), it.home.heroLabel)!.svg,
  };
}
export { OG_FONTS, ogSvg };

const og = ogFromDir(dirname(fileURLToPath(import.meta.url)));

/** Supabase when configured, nothing otherwise (previews): the function never fails for a missing variable. */
function data(): SiteData {
  const env = supabaseEnv(process.env);
  return env ? supabaseData(env) : emptyData;
}

export async function handle(req: IncomingMessage, res: ServerResponse, source: SiteData = data()): Promise<void> {
  // Vercel's route passes the asked path as `p` (`/b/<slug>` → `/render?p=/b/<slug>`); the local preview does not.
  const url = new URL(req.url ?? "/", "http://localhost");
  const reply = await respond(url.searchParams.get("p") ?? url.pathname, source, __SITE_ASSETS__, og);
  res.writeHead(reply.status, reply.headers);
  res.end(req.method === "HEAD" ? undefined : reply.body);
}

export default function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  return handle(req, res);
}
