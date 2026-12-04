/** The site's pages, routes and on-request answers (docs/PIANO_SITO.md S1, S2). */
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it as test, vi } from "vitest";
import { DataError, LIBRARY_CATEGORIES, memoryData, supabaseData, supabaseEnv, type SiteData } from "./data";
import { DEMO_SHARED_SLUG, demoBoard, demoLibrary } from "./demo";
import { scriptJson } from "./html";
import { it } from "./it";
import { renderNotFound, renderStaticPage } from "./pages/static";
import { outputConfig, robotsTxt, SECURITY_HEADERS } from "./server/output";
import { LIST_CACHE, respond, SHARED_CACHE, sitemapXml } from "./server/respond";
import { absolute, APP_URL, fileOf, SITE_ACCESS, STATIC_PAGES, VIDEO_PRODUCTS, videoFiles } from "./site";

const assets = { css: "/assets/site.css", player: "/assets/player.js", video: "/assets/video.js" };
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
      expect(html.startsWith('<!doctype html><html lang="it" data-theme="dark">')).toBe(true);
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

  test("privacy and the beta's terms: linked from every footer, with their sections (PIANO_BETA_PUBBLICA block 1)", () => {
    for (const page of STATIC_PAGES) {
      const footer = renderStaticPage(page, assets).split("<footer")[1]!;
      expect(footer, page.path).toContain('href="/privacy"');
      expect(footer, page.path).toContain('href="/termini-beta"');
    }
    for (const kind of ["privacy", "betaTerms"] as const) {
      const html = renderStaticPage(
        STATIC_PAGES.find((p) => p.kind === kind)!,
        assets,
      );
      expect(html.match(/<h2>/g)!.length).toBeGreaterThanOrEqual(6);
      // Complete text: the controller is named and no placeholder in [square brackets] is left.
      expect(html).toContain("Stefano Pietrarelli");
      expect(html).not.toMatch(/\[[^\]]*(titolare|nome|fornitore)[^\]]*\]/i);
    }
    // Same date as TERMS_VERSION in apps/web/src/terms/terms.ts: a new text is accepted again by everyone.
    expect(it.betaTerms.updated).toContain("2026-12-05");
    for (const name of ["Vercel", "Supabase", "Resend", "Google", "Anthropic"]) {
      expect(JSON.stringify(it.privacy), name).toContain(name);
    }
  });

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
    expect(fileOf("/contatti")).toBe("contatti.html");
    const config = outputConfig(["contatti.html"]);
    expect(config.overrides).toEqual({ "contatti.html": { path: "contatti" } });
  });

  test("the 404 page is not indexed and links home", () => {
    const html = renderNotFound(assets);
    expect(html).toContain('<meta name="robots" content="noindex"/>');
    expect(links(html)).toContain("/");
  });

  test("the board script only where a board plays: the home's action, not the other fixed pages", () => {
    for (const page of STATIC_PAGES)
      expect(renderStaticPage(page, assets).includes(assets.player), page.path).toBe(page.kind === "home");
  });

  test("the home: three-line heading with one accent line, the action in loop, one big amber block per screen", () => {
    const html = renderStaticPage(STATIC_PAGES[0]!, assets);
    expect(html.match(/<span class="accent">/g)).toHaveLength(2);
    expect(html).toContain('data-loop=""');
    expect(html).toContain(`<p class="beta-note"><strong>${it.home.betaInvite.label}</strong>`);
    expect(html).toContain("<details>");
    expect(html.match(/class="button primary"/g)).toHaveLength(2);
  });

  test("beta on invitation: «Chiedi l'invito» towards /invito is the only main action, «Beta su invito» above the heading", () => {
    expect(SITE_ACCESS).toBe("invite");
    const home = renderStaticPage(STATIC_PAGES[0]!, assets);
    const hero = home.slice(home.indexOf('class="hero-text"'), home.indexOf("</p></div>"));
    expect(hero).toContain(`<p class="beta-note"><strong>Beta su invito</strong>`);
    // Who already has an invitation goes straight to the app.
    expect(hero).toContain(`<a class="muted" href="${APP_URL}">Hai un invito? Entra</a>`);
    expect(home).toContain("<summary>Come si entra?</summary>");
    for (const page of STATIC_PAGES) {
      const html = renderStaticPage(page, assets);
      const ctas = [...html.matchAll(/<a class="(?:button )?primary" href="([^"]+)">([^<]+)<\/a>/g)];
      expect(ctas.length, page.path).toBeGreaterThan(0);
      for (const [, href, text] of ctas) {
        expect(text, page.path).toBe("Chiedi l&#x27;invito");
        expect(href, page.path).toBe("/invito");
      }
      expect(html, page.path).not.toContain("Entra gratis");
    }
  });

  test("public beta: no prices, no buying, no paid plans on any page", () => {
    const pages = [...STATIC_PAGES.map((p) => renderStaticPage(p, assets)), renderNotFound(assets)];
    for (const html of pages) {
      const text = html.replace(/<[^>]+>/g, " ");
      expect(text).not.toMatch(/€|\beuro\b|prezz|acquist|abbonament|a pagamento|\bPro\b|\bpiani\b|Scegli Pro/i);
      expect(html).not.toContain('href="/piani"');
    }
  });

  test("public beta: /piani goes to the home with 308", () => {
    const route = outputConfig([]).routes.find((r) => "src" in r && r.src === "/piani/?");
    expect(route).toEqual({ src: "/piani/?", status: 308, headers: { Location: "/" } });
    expect(STATIC_PAGES.map((p) => p.path)).not.toContain("/piani");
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
    expect(reply.body).toContain(`<script type="module" src="${assets.player}" fetchpriority="low">`);
    const json = attr(String(reply.body), /<script type="application\/json" id="board-doc">([^<]+)<\/script>/);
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
    const source: SiteData = { ...memoryData({}), sharedBoard: vi.fn(async () => null) };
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
      ...memoryData({}),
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
    expect(reply.body).toBe(sitemapXml([]));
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

describe("library (/libreria)", () => {
  const rows = demoLibrary();
  const lib = memoryData({}, rows);

  test("the list: indexed, by category, each exercise with its link and thumbnail", async () => {
    const reply = await respond("/libreria", lib, assets);
    expect(reply.status).toBe(200);
    expect(reply.headers["Cache-Control"]).toBe(LIST_CACHE);
    expect(reply.body).toContain(`<link rel="canonical" href="${absolute("/libreria")}"/>`);
    expect(reply.body).not.toContain("noindex");
    expect(reply.body).toContain(`<h2 id="cat-possesso">${it.library.categories.possesso}</h2>`);
    for (const r of rows) {
      expect(reply.body).toContain(`href="/libreria/${r.slug}"`);
      expect(reply.body).toContain(`src="/libreria/${r.slug}.svg"`);
    }
    expect(reply.body).not.toContain(assets.player);
  });

  test("empty library: the page says so", async () => {
    expect((await respond("/libreria", memoryData({}), assets)).body).toContain(it.library.empty);
  });

  test("an exercise: indexed, title and summary in the head, board, link to the app, more of the same", async () => {
    const reply = await respond("/libreria/rondo-4-contro-2", lib, assets);
    expect(reply.status).toBe(200);
    expect(reply.headers["Cache-Control"]).toBe(LIST_CACHE);
    expect(reply.body).toContain(`<title>${it.library.itemTitle("Rondo 4 contro 2")}</title>`);
    expect(reply.body).toContain(`<meta name="description" content="${rows[0]!.summary}"/>`);
    expect(reply.body).toContain(`<link rel="canonical" href="${absolute("/libreria/rondo-4-contro-2")}"/>`);
    expect(reply.body).toContain('<meta property="og:type" content="article"/>');
    expect(reply.body).toContain("<svg");
    expect(reply.body).toContain(`<script type="module" src="${assets.player}" fetchpriority="low">`);
    expect(reply.body).toContain('href="https://tramafootball.app/#/esercizio/rondo-4-contro-2"');
    expect(reply.body).toContain(it.library.open);
    expect(reply.body).toContain('href="/libreria/rondo-4-contro-2-largo"');
    expect(reply.body).not.toContain('href="/libreria/rondo-4-contro-2"');
    const ld = JSON.parse(attr(String(reply.body), /<script type="application\/ld\+json">([^<]+)<\/script>/)!);
    expect(ld).toMatchObject({ "@type": "LearningResource", name: "Rondo 4 contro 2", isAccessibleForFree: true });
  });

  test("the thumbnail is the first frame as SVG", async () => {
    const reply = await respond("/libreria/rondo-4-contro-2.svg", lib, assets);
    expect(reply.status).toBe(200);
    expect(reply.headers["Content-Type"]).toBe("image/svg+xml");
    expect(String(reply.body).startsWith("<svg")).toBe(true);
  });

  test("taken out, unknown or not a slug: 404, and not even looked up when not a slug", async () => {
    const source = { ...lib, libraryItem: vi.fn(lib.libraryItem) };
    expect((await respond("/libreria/non-esiste", source, assets)).status).toBe(404);
    expect((await respond("/libreria/Non_Valido", source, assets)).status).toBe(404);
    expect((await respond("/libreria/non-esiste.svg", source, assets)).status).toBe(404);
    expect(source.libraryItem).toHaveBeenCalledTimes(2);
  });

  test("the database does not answer: 503, never cached", async () => {
    const down = {
      ...lib,
      library: async () => {
        throw new DataError("HTTP 500");
      },
    };
    for (const path of ["/libreria", "/sitemap.xml", "/libreria/rondo-4-contro-2"]) {
      const reply = await respond(path, down, assets);
      expect(reply.status, path).toBe(503);
      expect(reply.headers["Cache-Control"]).toBe("no-store");
    }
  });

  test("the sitemap lists the library and every published exercise with its date", async () => {
    const body = (await respond("/sitemap.xml", lib, assets)).body;
    expect(body).toContain(`<url><loc>${absolute("/libreria")}</loc></url>`);
    expect(body).toContain(
      `<url><loc>${absolute("/libreria/rondo-4-contro-2")}</loc><lastmod>2026-12-03</lastmod></url>`,
    );
  });

  test("REST: published rows by category, one row by slug, public columns only", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(rows.slice(0, 1))));
    const source = supabaseData({ url: "https://x.supabase.co", anonKey: "anon" }, fetchImpl as typeof fetch);
    await source.library();
    expect(await source.libraryItem("rondo-4-contro-2")).toEqual(rows[0]);
    expect(await source.libraryItem("../boards")).toBeNull();
    const urls = fetchImpl.mock.calls.map((c) => (c as unknown as [string])[0]);
    expect(urls).toEqual([
      "https://x.supabase.co/rest/v1/library_boards?select=slug,title,summary,category,doc,updated_at&order=category.asc,title.asc&limit=500",
      "https://x.supabase.co/rest/v1/library_boards?select=slug,title,summary,category,doc,updated_at&slug=eq.rondo-4-contro-2&limit=1",
    ]);
  });

  test("the categories are the database's", () => {
    const sql = readFileSync(
      join(import.meta.dirname, "../../../supabase/migrations/20261203141500_library_boards.sql"),
      "utf8",
    );
    for (const c of LIBRARY_CATEGORIES) expect(sql).toContain(`'${c}'`);
    expect(Object.keys(it.library.categories).sort()).toEqual([...LIBRARY_CATEGORIES].sort());
  });

  test("routes: the library goes to the function", () => {
    const sources = outputConfig([]).routes.flatMap((r) => ("dest" in r && r.dest === "/render?p=$1" ? [r.src] : []));
    const matches = (path: string) => sources.some((src) => new RegExp(`^${src}$`).test(path));
    expect(matches("/libreria")).toBe(true);
    expect(matches("/libreria/rondo-4-contro-2")).toBe(true);
    expect(matches("/libreria/rondo-4-contro-2.svg")).toBe(true);
    expect(matches("/b/abcdefghijklmnopqrstuv")).toBe(true);
    expect(matches("/piani")).toBe(false);
  });
});

describe("videos of the app (S6)", () => {
  const home = renderStaticPage(
    STATIC_PAGES.find((p) => p.kind === "home")!,
    assets,
    2026,
  );

  test("the home has one per product with a video, loaded only on screen, with its files in public/media", () => {
    const videos = [...home.matchAll(/<video\b[^>]*>/g)].map((m) => m[0]);
    expect(videos).toHaveLength(VIDEO_PRODUCTS.length);
    for (const v of videos) {
      expect(v).toContain('preload="none"');
      expect(v).toContain("data-autoplay");
      expect(v).toContain("playsinline");
    }
    for (const k of VIDEO_PRODUCTS)
      for (const file of Object.values(videoFiles(k))) {
        expect(home).toContain(`"${file}"`);
        expect(statSync(join(import.meta.dirname, "../public", file)).size, file).toBeGreaterThan(5_000);
      }
    expect(home).toContain(`<script type="module" src="${assets.video}"`);
  });

  test("Trama Match has no video (another repository): its row keeps the points", () => {
    const match = /<article class="row product-match">([\s\S]*?)<\/article>/.exec(home)![1]!;
    expect(match).not.toContain("<video");
    expect(match).toContain('class="row-points"');
  });

  test("Trama Match is not in the beta: said on its row and page, no «Entra gratis» nor free offer in its page", () => {
    const match = /<article class="row product-match">([\s\S]*?)<\/article>/.exec(home)![1]!;
    expect(match).toContain(it.notInBeta);
    const page = renderStaticPage(
      STATIC_PAGES.find((p) => p.kind === "product" && p.product === "match")!,
      assets,
    );
    const main = page.slice(page.indexOf("<main"), page.indexOf("</main>"));
    expect(main).toContain(it.notInBeta);
    expect(main).not.toContain('class="button primary"');
    expect(page).not.toContain('"offers"');
    const board = renderStaticPage(
      STATIC_PAGES.find((p) => p.kind === "product" && p.product === "board")!,
      assets,
    );
    expect(board).not.toContain(it.notInBeta);
    expect(board).toContain('"offers"');
  });

  test("product pages: the video and its script where there is one, nothing on Trama Match", () => {
    for (const page of STATIC_PAGES) {
      if (page.kind !== "product") continue;
      const html = renderStaticPage(page, assets, 2026);
      const want = (VIDEO_PRODUCTS as readonly string[]).includes(page.product);
      expect(html.includes("<video"), page.path).toBe(want);
      expect(html.includes(assets.video), page.path).toBe(want);
    }
  });

  test("the fonts above the fold are preloaded when the build names them", () => {
    const html = renderStaticPage(STATIC_PAGES[0]!, { ...assets, fonts: ["/assets/archivo.woff2"] }, 2026);
    expect(html).toContain(
      '<link rel="preload" href="/assets/archivo.woff2" as="font" type="font/woff2" crossorigin="anonymous"/>',
    );
  });
});
