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
import { INVITE_PATH } from "../invite";
import { it } from "../it";
import { showcaseBoard } from "../showcase";
import { respond, type OgDraw } from "./respond";
import { clientHash, clientIp, INVITE_BODY_MAX, inviteReply } from "./invite";

export { respond } from "./respond";
export { clientHash, inviteReply } from "./invite";

/** The answer to the form's POST with the built client's files (the local preview and the e2e tests of the app). */
export const inviteAnswer = (body: string, hash: string | null, source: SiteData) =>
  inviteReply(body, hash, source, __SITE_ASSETS__);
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

/** The body of a POST, cut at `max` bytes. */
async function readBody(req: IncomingMessage, max: number): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > max) break;
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8").slice(0, max);
}

export async function handle(req: IncomingMessage, res: ServerResponse, source: SiteData = data()): Promise<void> {
  // Vercel's route passes the asked path as `p` (`/b/<slug>` → `/render?p=/b/<slug>`); the local preview does not.
  const url = new URL(req.url ?? "/", "http://localhost");
  const path = url.searchParams.get("p") ?? url.pathname;
  if (req.method === "POST" && path === INVITE_PATH) {
    // The request for an invitation (docs/BETA_INVITO.md §10): the fingerprint needs the site's pepper.
    const pepper = process.env.SITE_IP_PEPPER;
    const hash = pepper ? clientHash(clientIp(req.headers, req.socket.remoteAddress), pepper) : null;
    const reply = await inviteReply(await readBody(req, INVITE_BODY_MAX), hash, source, __SITE_ASSETS__);
    res.writeHead(reply.status, reply.headers);
    res.end(reply.body);
    return;
  }
  const reply = await respond(path, source, __SITE_ASSETS__, og);
  res.writeHead(reply.status, reply.headers);
  res.end(req.method === "HEAD" ? undefined : reply.body);
}

export default function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  return handle(req, res);
}
