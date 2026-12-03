import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { icon } from "./tokens";

// The suite's drawn icons (Identità I6): one grid, one stroke, only the colour of the text around them.
const dir = join(import.meta.dirname, "../icons/line");
const files = readdirSync(dir).filter((f) => f.endsWith(".svg"));
const head =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${icon.grid} ${icon.grid}" fill="none" ` +
  `stroke="currentColor" stroke-width="${icon.stroke}" stroke-linecap="round" stroke-linejoin="round">`;

describe("line icons", () => {
  it("has the five products and at least ten recurring icons", () => {
    const names = files.map((f) => f.replace(/\.svg$/, ""));
    for (const p of ["board", "train", "squad", "match", "scout"]) expect(names).toContain(`product-${p}`);
    expect(names.filter((n) => !n.startsWith("product-")).length).toBeGreaterThanOrEqual(10);
  });

  it.each(files)("%s: same grid and stroke, currentColor only", (f) => {
    const svg = readFileSync(join(dir, f), "utf8").trim();
    expect(svg.startsWith(head)).toBe(true);
    const body = svg.slice(head.length);
    expect(body).not.toMatch(/stroke-width|#[0-9a-f]{3,8}\b|rgb|opacity/i);
    for (const [, v] of body.matchAll(/(?:fill|stroke)="([^"]*)"/g)) expect(["none", "currentColor"]).toContain(v);
  });
});
