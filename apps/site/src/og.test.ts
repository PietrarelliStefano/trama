/** Open Graph pictures (docs/PIANO_SITO.md S6): the card, the wrapping of titles, the PNG and the routes. */
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it as test } from "vitest";
import { boardView } from "./board";
import { DEMO_SHARED_SLUG, demoBoard, demoLibrary } from "./demo";
import { memoryData } from "./data";
import { it } from "./it";
import { OG_FONTS, OG_HEIGHT, OG_WIDTH, ogRenderer, ogSvg, wrap } from "./og";
import { LIST_CACHE, respond, SHARED_CACHE, type OgDraw } from "./server/respond";
import { renderStaticPage } from "./pages/static";
import { STATIC_PAGES } from "./site";

const require = createRequire(import.meta.url);
const fontPath = (f: string) => require.resolve(`@trama/tokens/fonts/pdf/${f}`);
const assets = { css: "/assets/site.css", player: "/assets/player.js", video: "/assets/video.js" };

describe("card", () => {
  test("titles wrap on words, at most four lines, the last one cut with an ellipsis", () => {
    expect(wrap("Rondo 4 contro 2", 18)).toEqual(["Rondo 4 contro 2"]);
    expect(wrap("Uscita dal basso con il portiere e i due centrali", 18)).toEqual([
      "Uscita dal basso",
      "con il portiere e",
      "i due centrali",
    ]);
    const long = wrap("una due tre quattro cinque sei sette otto nove dieci undici dodici", 10, 4);
    expect(long).toHaveLength(4);
    expect(long[3]!.endsWith("…")).toBe(true);
    expect(wrap("Supercalifragilistichespiralidoso", 10)).toEqual(["Supercalifragilistichespiralidoso"]);
  });

  test("1200 × 630, text escaped, the board placed inside", () => {
    const view = boardView(demoBoard(), "x")!;
    const svg = ogSvg({ eyebrow: "Lavagna <condivisa>", title: "Rondo & co", boardSvg: view.svg });
    expect(svg).toContain(`width="${OG_WIDTH}" height="${OG_HEIGHT}"`);
    expect(svg).toContain("Lavagna &lt;condivisa&gt;");
    expect(svg).toContain("Rondo &amp; co");
    expect(svg).toContain(it.domain);
    expect(svg.match(/<svg\b/g)!.length).toBe(3); // the card, the wordmark, the board
    expect(svg).not.toContain('role="img"');
  });

  test("the fonts it needs are in @trama/tokens", () => {
    for (const f of OG_FONTS) expect(existsSync(fontPath(f)), f).toBe(true);
  });

  test("resvg draws a PNG of the right size", async () => {
    const draw = ogRenderer(() => ({
      wasm: readFileSync(require.resolve("@resvg/resvg-wasm/index_bg.wasm")),
      fonts: OG_FONTS.map((f) => readFileSync(fontPath(f))),
    }));
    const view = boardView(demoBoard(), "x")!;
    const png = await draw({ eyebrow: "Possesso palla", title: "Rondo 4 contro 2", boardSvg: view.svg });
    const head = Buffer.from(png);
    expect(head.subarray(1, 4).toString()).toBe("PNG");
    expect(head.readUInt32BE(16)).toBe(OG_WIDTH);
    expect(head.readUInt32BE(20)).toBe(OG_HEIGHT);
    // A second picture reuses the module (initWasm fails if called twice).
    expect((await draw({ eyebrow: "x", title: "y" })).length).toBeGreaterThan(1000);
  }, 20_000);
});

describe("routes", () => {
  const cards: Parameters<OgDraw>[0][] = [];
  const og: OgDraw = async (card) => {
    cards.push(card);
    return new Uint8Array([137, 80, 78, 71]);
  };
  const lib = memoryData({ [DEMO_SHARED_SLUG]: { title: "Rondo", doc: demoBoard() } }, demoLibrary());

  test("an exercise: PNG with its category and title, cached like the library", async () => {
    const reply = await respond("/libreria/rondo-4-contro-2.png", lib, assets, og);
    expect(reply.status).toBe(200);
    expect(reply.headers).toMatchObject({ "Content-Type": "image/png", "Cache-Control": LIST_CACHE });
    expect(cards.at(-1)).toMatchObject({ title: "Rondo 4 contro 2", eyebrow: it.library.categories.possesso });
    expect(cards.at(-1)!.boardSvg).toContain("<svg");
  });

  test("a shared board: PNG, never indexed, cached like the page", async () => {
    const reply = await respond(`/b/${DEMO_SHARED_SLUG}.png`, lib, assets, og);
    expect(reply.status).toBe(200);
    expect(reply.headers).toMatchObject({ "Cache-Control": SHARED_CACHE, "X-Robots-Tag": "noindex" });
    expect(cards.at(-1)).toMatchObject({ title: "Rondo", eyebrow: it.og.sharedEyebrow });
  });

  test("unknown board or exercise, or no renderer: 404", async () => {
    expect((await respond("/b/abcdefghijklmnopqrstuv.png", lib, assets, og)).status).toBe(404);
    expect((await respond("/libreria/non-esiste.png", lib, assets, og)).status).toBe(404);
    expect((await respond("/libreria/rondo-4-contro-2.png", lib, assets)).status).toBe(404);
  });

  test("pages name their picture: the site's, the exercise's, the shared board's", async () => {
    const home = renderStaticPage(STATIC_PAGES[0]!, assets);
    expect(home).toContain('<meta property="og:image" content="https://tramafootball.com/og.png"/>');
    expect(home).toContain('<meta name="twitter:card" content="summary_large_image"/>');
    const item = (await respond("/libreria/rondo-4-contro-2", lib, assets)).body;
    expect(item).toContain("https://tramafootball.com/libreria/rondo-4-contro-2.png");
    const shared = (await respond(`/b/${DEMO_SHARED_SLUG}`, lib, assets)).body;
    expect(shared).toContain(`https://tramafootball.com/b/${DEMO_SHARED_SLUG}.png`);
  });
});
