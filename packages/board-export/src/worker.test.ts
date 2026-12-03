import { createBoard } from "@trama/board-core";
import { describe, expect, it } from "vitest";
import { coversLatin, fontUrl, pageFontSources } from "./fonts";
import { exportVideoInWorker } from "./videoWorker";

const rule = (props: Record<string, string>) => ({
  type: 5,
  style: { getPropertyValue: (name: string) => props[name] ?? "" },
});

describe("fonts for the export worker", () => {
  it("reads the page's @font-face rules of the export families, with absolute URLs", () => {
    const sheets = [
      {
        href: "https://tramafootball.app/assets/index-abc.css",
        cssRules: [
          rule({
            "font-family": '"Inter"',
            src: 'url("./inter-latin-700-normal.woff2") format("woff2"), url(./inter.woff) format("woff")',
            "font-weight": "700",
            "font-style": "normal",
            "unicode-range": "U+0000-00FF, U+0131",
          }),
          rule({ "font-family": "'Barlow Condensed'", src: "url(/fonts/bc-800.woff2)", "font-weight": "800" }),
          rule({ "font-family": "Comic Sans", src: "url(x.woff2)" }),
          { type: 1 },
        ],
      },
      {
        href: null,
        get cssRules(): never {
          throw new DOMException("cross-origin", "SecurityError");
        },
      },
    ];
    expect(pageFontSources(sheets, "https://tramafootball.app/")).toEqual([
      {
        family: "Inter",
        url: "https://tramafootball.app/assets/inter-latin-700-normal.woff2",
        weight: "700",
        style: "normal",
        unicodeRange: "U+0000-00FF, U+0131",
      },
      {
        family: "Barlow Condensed",
        url: "https://tramafootball.app/fonts/bc-800.woff2",
        weight: "800",
        style: "normal",
      },
    ]);
    expect(pageFontSources(undefined, "")).toEqual([]);
  });

  it("loads only the faces with Latin letters", () => {
    expect(coversLatin(undefined)).toBe(true);
    expect(coversLatin("U+0000-00FF, U+0131, U+0152-0153")).toBe(true);
    expect(coversLatin("U+0100-02BA, U+02BD-02C5")).toBe(false);
    expect(coversLatin("U+0301, U+0400-045F, U+0490-0491")).toBe(false);
    expect(coversLatin("U+0102-0103, U+0110-0111, U+1EA0-1EF9")).toBe(false);
    expect(coversLatin("U+00??")).toBe(true);
  });

  it("finds the first url() of a src descriptor", () => {
    expect(fontUrl("local(Inter), url('a b.woff2')", "https://x.it/css/")).toBe("https://x.it/css/a%20b.woff2");
    expect(fontUrl("local(Inter)", "https://x.it/")).toBeNull();
  });
});

describe("exportVideoInWorker", () => {
  it("without workers runs on the page, with the same errors", async () => {
    // Node has neither Worker nor WebCodecs: the page path explains what is missing, in Italian.
    await expect(exportVideoInWorker(createBoard())).rejects.toMatchObject({ code: "EXPORT_UNSUPPORTED" });
  });

  it("an aborted signal stops before starting", async () => {
    const a = new AbortController();
    a.abort();
    await expect(exportVideoInWorker(createBoard(), { signal: a.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
  });
});
