/** The visit's `?da=`, passed from the site to the app (docs/PIANO_BETA_PUBBLICA.md, block 3). */
import { describe, expect, it } from "vitest";
import { renderStaticPage } from "./pages/static";
import { originOf, withDa } from "./origin";
import { APP_URL, STATIC_PAGES } from "./site";

describe("origin of the visit", () => {
  it("the address wins, then what the tab kept, then «sito»", () => {
    expect(originOf("?da=ig-bio", null)).toBe("ig-bio");
    expect(originOf("?da=ig-reel", "ig-bio")).toBe("ig-reel");
    expect(originOf("", "ig-bio")).toBe("ig-bio");
    expect(originOf("?da=", null)).toBe("sito");
    expect(originOf("", null)).toBe("sito");
  });

  it("only links to the app get it, before the hash", () => {
    expect(withDa(`${APP_URL}/`, "ig-bio")).toBe(`${APP_URL}/?da=ig-bio`);
    expect(withDa(`${APP_URL}/#/esercizio/rondo`, "yt")).toBe(`${APP_URL}/?da=yt#/esercizio/rondo`);
    expect(withDa("https://tramafootball.com/libreria", "yt")).toBe("https://tramafootball.com/libreria");
  });

  it("every page loads the script that passes it", () => {
    const assets = { css: "/c.css", player: "/p.js", video: "/v.js", origin: "/assets/origin.js" };
    for (const page of STATIC_PAGES)
      expect(renderStaticPage(page, assets), page.path).toContain('<script type="module" src="/assets/origin.js">');
  });
});
