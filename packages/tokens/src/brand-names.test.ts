/**
 * docs/BRAND.md §1: visible texts use only the Trama names. Scans every Italian strings file (`it.ts`)
 * and the page titles of the apps for the old names (Mind, Mind XI, BoardMind, MatchMind, ClubMind).
 * TrainMind stays allowed: it is the name of the old app ("TrainMind classic") that users import from.
 * Code names (`@trama/*`, `boardmind`, package and folder names) are not visible texts and are not scanned.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "../../..");
const OLD_NAMES = /\bMind\b|\bMIND\b|\bBoardMind\b|\bMatchMind\b|\bClubMind\b/g;

function visibleTextFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) visibleTextFiles(path, out);
    else if (name === "it.ts" || name === "index.html") out.push(path);
  }
  return out;
}

describe("brand names", () => {
  const files = [...visibleTextFiles(join(root, "apps")), ...visibleTextFiles(join(root, "packages"))];

  it("finds the files to check", () => {
    expect(files.some((f) => f.endsWith("apps/boardmind/src/it.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("apps/boardmind/index.html"))).toBe(true);
  });

  it("uses no old suite or app name in visible texts", () => {
    const found: string[] = [];
    for (const file of files) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, i) => {
        if (line.match(OLD_NAMES)) found.push(`${relative(root, file)}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(found).toEqual([]);
  });
});
