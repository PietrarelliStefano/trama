/**
 * C8: the pages break at three widths only (`breakpoints` of the tokens): every `@media` on a width in the sources of
 * the apps and packages uses one of them (`max-width` at the value, `min-width` one pixel more).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { breakpoints } from "./tokens";

const root = join(import.meta.dirname, "../../..");

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name === "e2e") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sources(path, out);
    else if (/\.(tsx?|css)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(path);
  }
  return out;
}

describe("breakpoints", () => {
  it("every @media on a width uses phone, tablet or desk", () => {
    const max = new Set<number>(Object.values(breakpoints));
    const min = new Set([...max].map((v) => v + 1));
    const wrong: string[] = [];
    for (const file of [...sources(join(root, "apps")), ...sources(join(root, "packages"))]) {
      const text = readFileSync(file, "utf8");
      for (const media of text.match(/@media[^{]*\{/g) ?? [])
        for (const m of media.matchAll(/(max|min)-width:\s*(\d+)px/g)) {
          const v = Number(m[2]);
          if (!(m[1] === "max" ? max : min).has(v)) wrong.push(`${relative(root, file)}: ${m[0]}`);
        }
    }
    expect(wrong).toEqual([]);
  });

  it("three, growing", () => {
    expect(breakpoints.phone).toBeLessThan(breakpoints.tablet);
    expect(breakpoints.tablet).toBeLessThan(breakpoints.desk);
  });
});
