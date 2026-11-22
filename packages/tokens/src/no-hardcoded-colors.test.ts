/**
 * docs/BRAND.md / STATO block A: no colour is written by hand outside @trama/tokens. Scans the
 * sources of every package and app (code and CSS, comments excluded).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "../../..");
const COLOR = /#[0-9A-Fa-f]{3}(?:[0-9A-Fa-f]{3})?\b|\brgba?\(\s*\d/g;

/** Where a literal colour is legitimate. */
const ALLOWED = [
  /^packages\/tokens\//,
  /\.test\.tsx?$/,
  /\/fixtures(\/|\.ts$)/,
  /\/e2e\//,
  // TrainMind's own palette, reproduced on purpose by the conversion (§10, criterion 7).
  /^packages\/board-core\/src\/trainmind\.ts$/,
];

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sources(path, out);
    else if (/\.(tsx?|css)$/.test(name)) out.push(path);
  }
  return out;
}

/** Code without comments (line, block and JSDoc). */
const stripComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

describe("colours come from @trama/tokens", () => {
  it("no hex or rgb colour written by hand in packages and apps", () => {
    const files = [...sources(join(root, "packages")), ...sources(join(root, "apps"))]
      .map((f) => relative(root, f).replaceAll("\\", "/"))
      .filter((f) => f.includes("/src/") && !ALLOWED.some((re) => re.test(f)));
    expect(files.length).toBeGreaterThan(40);
    const found: string[] = [];
    for (const f of files) {
      const code = stripComments(readFileSync(join(root, f), "utf8"));
      for (const m of code.match(COLOR) ?? []) found.push(`${f}: ${m}`);
    }
    expect(found).toEqual([]);
  });
});
