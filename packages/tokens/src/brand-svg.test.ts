/** Identity 3.0 (I9): the mark and the wordmarks take their colours from the tokens, and the favicons are the mark. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ui } from "./tokens";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const fills = (svg: string) => [...svg.matchAll(/fill="(#[0-9A-Fa-f]{6})"/g)].map((m) => m[1]!.toUpperCase());

describe("brand SVGs", () => {
  it("the mark: amber block on the graphite of the dark theme", () => {
    expect(fills(read("../icons/trama-mark.svg"))).toEqual([ui.dark.bg, ui.dark.accent, ui.dark.accentInk]);
  });

  it("the wordmarks: FOOTBALL on a raised graphite bar (dark) or an ink bar (light)", () => {
    expect(fills(read("../icons/trama-wordmark-dark.svg"))).toEqual([
      ui.dark.accent,
      ui.dark.accentInk,
      ui.dark.surface3,
      ui.dark.textMuted,
    ]);
    expect(fills(read("../icons/trama-wordmark-light.svg"))).toEqual([
      ui.light.accent,
      ui.light.accentInk,
      ui.light.text,
      ui.light.bg,
    ]);
  });

  it("the favicons of the app and of the site are the mark", () => {
    const mark = read("../icons/trama-mark.svg");
    expect(read("../../../apps/web/public/favicon.svg")).toBe(mark);
    expect(read("../../../apps/site/public/favicon.svg")).toBe(mark);
  });
});
