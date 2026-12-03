import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ui } from "./tokens";
import { wordmarkPaths } from "./wordmark";

const svg = readFileSync(new URL("../icons/trama-wordmark-dark.svg", import.meta.url), "utf8");

describe("wordmarkPaths", () => {
  it("is the block of the SVG wordmark, in the brand colours", () => {
    expect(svg).toContain(`<polygon points="${wordmarkPaths.plate}" fill="${ui.dark.accent}"/>`);
    expect(svg).toContain(
      `<path transform="translate(${wordmarkPaths.at.x},${wordmarkPaths.at.y})" d="${wordmarkPaths.letters}" fill="${ui.dark.accentInk}"/>`,
    );
  });
});
