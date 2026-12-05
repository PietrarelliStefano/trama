/**
 * Vercel's «Ignored Build Step» (scripts/vercel-ignore.mjs): each project's list of paths covers every workspace package it is
 * built from, also through other packages, so a change there is never left undeployed; the script skips only when nothing changed.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it as test } from "vitest";

const ROOT = join(import.meta.dirname, "../../..");
const paths: Record<string, string[]> = JSON.parse(readFileSync(join(ROOT, "scripts/vercel-paths.json"), "utf8"));
const manifest = (dir: string) => JSON.parse(readFileSync(join(ROOT, dir, "package.json"), "utf8"));

const byName = new Map<string, string>();
for (const group of ["packages", "apps"])
  for (const d of readdirSync(join(ROOT, group)))
    if (existsSync(join(ROOT, group, d, "package.json"))) byName.set(manifest(`${group}/${d}`).name, `${group}/${d}`);

function workspaceDeps(dir: string, seen = new Set<string>()): Set<string> {
  const m = manifest(dir);
  for (const name of Object.keys({ ...m.dependencies, ...m.devDependencies })) {
    const d = byName.get(name);
    if (d && !seen.has(d)) {
      seen.add(d);
      workspaceDeps(d, seen);
    }
  }
  return seen;
}

const run = (project: string, previous: string) =>
  spawnSync("node", [join(ROOT, "scripts/vercel-ignore.mjs"), project], {
    cwd: ROOT,
    env: { ...process.env, VERCEL_GIT_PREVIOUS_SHA: previous },
  }).status;

describe("deploy only what changed", () => {
  for (const [project, app] of [
    ["web", "apps/web"],
    ["site", "apps/site"],
  ] as const) {
    test(`${project}: the app, every package it uses and the workspace files`, () => {
      const list = paths[project]!;
      expect(list).toContain(app);
      for (const dep of workspaceDeps(app)) expect(list, dep).toContain(dep);
      for (const file of ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "scripts/vercel-ignore.mjs"])
        expect(list).toContain(file);
      for (const p of list) expect(existsSync(join(ROOT, p)), p).toBe(true);
    });
  }

  test("vercel.json of both projects runs the script", () => {
    expect(JSON.parse(readFileSync(join(ROOT, "apps/web/vercel.json"), "utf8")).ignoreCommand).toBe(
      "node ../../scripts/vercel-ignore.mjs web",
    );
    expect(JSON.parse(readFileSync(join(ROOT, "apps/site/vercel.json"), "utf8")).ignoreCommand).toBe(
      "node ../../scripts/vercel-ignore.mjs site",
    );
  });

  test("nothing changed since the last deploy: skipped (0); unknown commit or project: built (1)", () => {
    expect(run("site", "HEAD")).toBe(0);
    expect(run("site", "0000000000000000000000000000000000000000")).toBe(1);
    expect(run("altro", "HEAD")).toBe(1);
  });
});
