/**
 * Every `.ts` file under `api/` outside the `_` folders becomes a Vercel function, tests included, and the Hobby plan
 * stops the deploy above 12 functions per deployment (03/12/2026: two files of the clips cron made 14, and every
 * deploy of the app failed). Tests live here, in `_tests/`, and the functions stay under the limit.
 */
import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

const API = new URL("../", import.meta.url);

/** The files Vercel deploys as functions: `.ts`/`.js` under `api/`, skipping folders and files that start with `_`. */
function deployed(dir: URL, prefix = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith("_") || entry.name.startsWith(".")) return [];
    if (entry.isDirectory()) return deployed(new URL(`${entry.name}/`, dir), `${prefix}${entry.name}/`);
    return /\.(ts|js|mjs|cjs)$/.test(entry.name) && !entry.name.endsWith(".d.ts") ? [`${prefix}${entry.name}`] : [];
  });
}

/** Functions per deployment on Vercel's Hobby plan. */
const HOBBY_MAX_FUNCTIONS = 12;

describe("Vercel functions", () => {
  it("are only the endpoints, never tests, and stay within the Hobby plan's limit", () => {
    const files = deployed(API);
    expect(files.filter((f) => /\.test\.|\.spec\./.test(f))).toEqual([]);
    expect(files.length).toBeLessThanOrEqual(HOBBY_MAX_FUNCTIONS);
    expect(files).toContain("ai.ts");
  });
});
