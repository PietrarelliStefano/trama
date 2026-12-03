/** The site's pages, routes and on-request answers (docs/PIANO_SITO.md S1, S2). */
import { describe, expect, it as test, vi } from "vitest";
import { DataError, memoryData, supabaseData, supabaseEnv, type SiteData } from "./data";
import { DEMO_SHARED_SLUG, demoBoard } from "./demo";
import { scriptJson } from "./html";
import { it } from "./it";
import { renderNotFound, renderStaticPage } from "./pages/static";
import { outputConfig, robotsTxt, SECURITY_HEADERS } from "./server/output";
import { respond, SHARED_CACHE, sitemapXml } from "./server/respond";
import { absolute, APP_URL, fileOf, STATIC_PAGES } from "./site";

const assets = { css: "/assets/site.css", player: "/assets/player.js" };
const doc = demoBoard();
const data = memoryData({ [DEMO_SHARED_SLUG]: { title: "Rondo <b>", doc } });

const attr = (html: string, re: RegExp) => re.exec(html)?.[1];
/** The links of the page body (the head has the canonical address and the assets). */
const links = (html: string) => [...html.slice(html.indexOf("<body")).matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);

/** Where an internal link may point: a fixed page or the library (S4). */
const KNOWN = new Set([...STATIC_PAGES.map((p) => p.path), "/libreria"]);

describe("fixed pages", () => {
  for (const page of STATIC_PAGES) {
    test(`${page.path}: head for search engines, one h1, links that exist`, () => {
      const html = renderStaticPage(page, assets, 2026);
      expect(html.startsWith('<!doctype html><html lang="it">')).toBe(true);
      expect(attr(html, /<title>([^<]+)<\/title>/)?.length).toBeGreaterThan(10);
      expect(attr(html, /<meta name="description" content="([^"]+)"/)?.length).toBeGreaterThan(40);
      expect(attr(html, /<link rel="canonical" href="([^"]+)"/)).toBe(absolute(page.path));
      expect(attr(html, /<meta property="og:url" content="([^"]+)"/)).toBe(absolute(page.path));
      expect(html).not.toContain("noindex");
      expect(html.match(/<h1[ >]/g)).toHaveLength(1);
      for (const href of links(html)) {
        const ok = KNOWN.has(href) || href === APP_URL || href.startsWith("#") || href.startsWith("mailto:");
        expect(ok, `${page.path} → ${href}`).toBe(true);
      }
    });
  }

  test("titles and descriptions are all different", () => {
    const heads = STATIC_PAGES.map((p) => renderStaticPage(p, assets));
    const titles = heads.map((h) => attr(h, /<title>([^<]+)</));
    const descriptions = heads.map((h) => attr(h, /name="description" content="([^"]+)"/));
    expect(new Set(titles).size).toBe(STATIC_PAGES.length);
    expect(new Set(descriptions).size).toBe(STATIC_PAGES.length);
  });

  test("the home describes the suite to search engines (JSON-LD)", () => {
    const html = renderStaticPage(STATIC_PAGES[0]!, assets);
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map((m) =>
      JSON.parse(m[1]!),
    );
    expect(blocks.map((b) => b["@type"])).toEqual(["Organization", "SoftwareApplication"]);
  });

  test("files: the home is index.html, the others are served without .html", () => {
    expect(STATIC_PAGES.map((p) => fileOf(p.path))).toContain("index.html");
    expect(fileOf("/piani")).toBe("piani.html");
    const config = outputConfig(["piani.html"]);
    expect(config.overrides).toEqual({ "piani.html": { path: "piani" } });
  });

  test("the 404 page is not indexed and links home", () => {
    const html = renderNotFound(assets);
    expect(html).toContain('<meta name="robots" content="noindex"/>');
    expect(links(html)).toContain("/");
  });

  test("no page loads a script except the shared board", () => {
    for (const page of STATIC_PAGES) expect(renderStaticPage(page, assets)).not.toContain(assets.player);
  });
});

describe("shared boards (/b/<slug>)", () => {
  test("a shared board: title, first frame as SVG, the document for the player, never indexed", async () => {
    const reply = await respond(`/b/${DEMO_SHARED_SLUG}`, data, assets);
    expect(reply.status).toBe(200);
    expect(reply.headers["X-Robots-Tag"]).toBe("noindex");
    expect(reply.headers["Cache-Control"]).toBe(SHARED_CACHE);
    expect(reply.body).toContain('<meta name="robots" content="noindex"/>');
    expect(reply.body).not.toContain('rel="canonical"');
    expect(reply.body).toContain("<h1>Rondo &lt;b&gt;</h1>");
    expect(reply.body).toContain("<svg");
    expect(reply.body).toContain(`<script type="module" src="${assets.player}">`);
    const json = attr(reply.body, /<script type="application\/json" id="board-doc">([^<]+)<\/script>/);
    expect(JSON.parse(json!)).toEqual(doc);
    expect(reply.body).toContain(it.board.phases(2));
  });

  test("unknown or private again: 404 with the same headers", async () => {
    const reply = await respond("/b/abcdefghijklmnopqrstuv", data, assets);
    expect(reply.status).toBe(404);
    expect(reply.headers["X-Robots-Tag"]).toBe("noindex");
    expect(reply.body).toContain(it.shared.missing);
  });

  test("a slug that cannot be a link is not even looked up", async () => {
    const source: SiteData = { sharedBoard: vi.fn(async () => null) };
    expect((await respond("/b/..%2F..%2Fetc", source, assets)).status).toBe(404);
    expect((await respond("/b/short", source, assets)).status).toBe(404);
    expect(source.sharedBoard).not.toHaveBeenCalled();
  });

  test("a document that cannot be read: 404, not an error page", async () => {
    const broken = memoryData({ [DEMO_SHARED_SLUG]: { title: "Rotta", doc: { schema: "board/99" } } });
    expect((await respond(`/b/${DEMO_SHARED_SLUG}`, broken, assets)).status).toBe(404);
  });

  test("the database does not answer: 503, never cached", async () => {
    const down: SiteData = {
      sharedBoard: async () => {
        throw new DataError("HTTP 500");
      },
    };
    const reply = await respond(`/b/${DEMO_SHARED_SLUG}`, down, assets);
    expect(reply.status).toBe(503);
    expect(reply.headers["Cache-Control"]).toBe("no-store");
  });
});

describe("Supabase, with the public key only", () => {
  test("reads the variables, without a trailing slash; none = no data source", () => {
    expect(supabaseEnv({ SUPABASE_URL: "https://x.supabase.co/", SUPABASE_ANON_KEY: "k" })).toEqual({
      url: "https://x.supabase.co",
      anonKey: "k",
    });
    expect(supabaseEnv({ SUPABASE_URL: "https://x.supabase.co" })).toBeNull();
  });

  test("get_shared_board through REST", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify([{ title: "T", doc }]), { status: 200 }));
    const source = supabaseData({ url: "https://x.supabase.co", anonKey: "anon" }, fetchImpl as typeof fetch);
    expect(await source.sharedBoard(DEMO_SHARED_SLUG)).toEqual({ title: "T", doc });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://x.supabase.co/rest/v1/rpc/get_shared_board");
    expect(init.headers).toMatchObject({ apikey: "anon", Authorization: "Bearer anon" });
    expect(JSON.parse(init.body as string)).toEqual({ slug: DEMO_SHARED_SLUG });
  });

  test("no row = null, an error = DataError", async () => {
    const empty = supabaseData({ url: "u", anonKey: "k" }, (async () => new Response("[]")) as typeof fetch);
    expect(await empty.sharedBoard(DEMO_SHARED_SLUG)).toBeNull();
    const failing = supabaseData(
      { url: "u", anonKey: "k" },
      (async () => new Response("", { status: 500 })) as typeof fetch,
    );
    await expect(failing.sharedBoard(DEMO_SHARED_SLUG)).rejects.toBeInstanceOf(DataError);
  });
});

describe("sitemap, robots, routes", () => {
  test("the sitemap lists every fixed page and no shared board", async () => {
    const reply = await respond("/sitemap.xml", data, assets);
    expect(reply.headers["Content-Type"]).toContain("application/xml");
    expect(reply.body).toBe(sitemapXml());
    for (const page of STATIC_PAGES) expect(reply.body).toContain(`<loc>${absolute(page.path)}</loc>`);
    expect(reply.body).not.toContain("/b/");
  });

  test("robots.txt keeps shared boards out and points to the sitemap", () => {
    expect(robotsTxt()).toContain("Disallow: /b/\n");
    expect(robotsTxt()).toContain(`Sitemap: ${absolute("/sitemap.xml")}`);
  });

  test("routes: security headers first, /accedi to the app, function routes after the files, 404 last", () => {
    const { routes } = outputConfig([]);
    expect(routes[0]).toEqual({ src: "/(.*)", headers: SECURITY_HEADERS, continue: true });
    expect(routes).toContainEqual({ src: "/accedi/?", status: 302, headers: { Location: APP_URL } });
    const fs = routes.findIndex((r) => "handle" in r);
    const shared = routes.findIndex((r) => "dest" in r && r.dest === "/render?p=$1");
    expect(shared).toBeGreaterThan(fs);
    expect(routes.at(-1)).toEqual({ src: "/.*", status: 404, dest: "/404.html" });
    expect(SECURITY_HEADERS["Content-Security-Policy"]).toContain("script-src 'self'");
  });

  test("unknown paths answered by the function are 404", async () => {
    expect((await respond("/render", data, assets)).status).toBe(404);
  });
});

test("JSON inside a script cannot close it", () => {
  expect(scriptJson({ t: "</script><script>alert(1)</script>" })).not.toContain("</script>");
});
