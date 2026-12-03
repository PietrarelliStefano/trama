/**
 * C6: the name of the offline cache comes from the whole list of files, and the heavy chunks loaded on request stay
 * out of the first download unless a kept chunk needs them.
 */
import { describe, expect, it } from "vitest";
import { cacheName, precacheList } from "./pwa";

const chunk = (fileName: string, modules: string[], imports: string[] = [], isEntry = false) => ({
  type: "chunk" as const,
  fileName,
  modules: Object.fromEntries(modules.map((m) => [m, {}])),
  imports,
  isEntry,
});
const asset = (fileName: string) => ({ type: "asset" as const, fileName });

describe("service worker", () => {
  it("two lists that differ anywhere give two names", () => {
    const a = ["index.html", "assets/a-1.js", "assets/b-1.js", "assets/z-1.js"];
    const b = ["index.html", "assets/a-1.js", "assets/b-2.js", "assets/z-1.js"];
    expect(cacheName(a)).not.toBe(cacheName(b));
    expect(cacheName(a)).toBe(cacheName([...a]));
    expect(cacheName(a)).toMatch(/^trama-[0-9a-f]{16}$/);
  });

  it("keeps what the app needs, leaves the heavy chunks loaded on request to their first use", () => {
    const bundle = {
      "assets/index-1.js": chunk("assets/index-1.js", ["/src/main.tsx"], [], true),
      "assets/TrainPage-1.js": chunk(
        "assets/TrainPage-1.js",
        ["/src/modules/train/TrainPage.tsx"],
        ["assets/hosts-1.js"],
      ),
      "assets/hosts-1.js": chunk("assets/hosts-1.js", ["/src/modules/board/hosts.tsx"]),
      "assets/pdf-1.js": chunk("assets/pdf-1.js", [
        "/src/modules/train/pdf.ts",
        "/node_modules/.pnpm/jspdf@4.2.1/node_modules/jspdf/dist/jspdf.es.min.js",
      ]),
      "assets/muxer-1.js": chunk("assets/muxer-1.js", [
        "/node_modules/.pnpm/webm-muxer@5.1.4/node_modules/webm-muxer/build/webm-muxer.mjs",
      ]),
      "assets/Inter_400Regular-1.ttf": asset("assets/Inter_400Regular-1.ttf"),
      "assets/video.worker-1.js": asset("assets/video.worker-1.js"),
      "assets/index-1.css": asset("assets/index-1.css"),
    };
    const files = precacheList(bundle as never);
    expect(files).toEqual(
      expect.arrayContaining(["./", "index.html", "assets/index-1.js", "assets/TrainPage-1.js", "assets/hosts-1.js"]),
    );
    expect(files).not.toContain("assets/pdf-1.js");
    expect(files).not.toContain("assets/muxer-1.js");
    expect(files).not.toContain("assets/Inter_400Regular-1.ttf");
    expect(files).not.toContain("assets/video.worker-1.js");
  });

  it("a heavy chunk that a kept page imports statically stays (that page must open without network)", () => {
    const bundle = {
      "assets/index-1.js": chunk("assets/index-1.js", ["/src/main.tsx"], [], true),
      "assets/TrainPage-1.js": chunk(
        "assets/TrainPage-1.js",
        ["/src/modules/train/TrainPage.tsx"],
        ["assets/pdf-1.js"],
      ),
      "assets/pdf-1.js": chunk("assets/pdf-1.js", ["/node_modules/jspdf/dist/jspdf.es.min.js"], ["assets/fonts-1.js"]),
      "assets/fonts-1.js": chunk("assets/fonts-1.js", ["/src/modules/train/pdfFonts.ts"]),
    };
    expect(precacheList(bundle as never)).toEqual(expect.arrayContaining(["assets/pdf-1.js", "assets/fonts-1.js"]));
  });
});
