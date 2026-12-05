#!/usr/bin/env node
/**
 * Vercel's «Ignored Build Step» for the two projects (app and site): a deploy only when the commit changes what that project
 * is built from (scripts/vercel-paths.json), so a push that touches only the site does not spend a deploy of the app, and the
 * other way round. The free plan has a daily limit of deploys (04/12: reached, `docs/STATO.md`).
 *   node ../../scripts/vercel-ignore.mjs web    (Root Directory apps/web)
 *   node ../../scripts/vercel-ignore.mjs site   (Root Directory apps/site)
 * Exit 0 = nothing to build (Vercel skips), 1 = build. Compared with the last successful deploy of the branch
 * (`VERCEL_GIT_PREVIOUS_SHA`), else with the previous commit; when git cannot tell (a shallow clone without that commit), it
 * builds: a deploy too many is better than one missing.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const project = process.argv[2];
const paths = JSON.parse(readFileSync(join(import.meta.dirname, "vercel-paths.json"), "utf8"))[project];
if (!paths) {
  console.log(`progetto sconosciuto: ${project}; build`);
  process.exit(1);
}
const root = spawnSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).stdout.trim();
const base = process.env.VERCEL_GIT_PREVIOUS_SHA || "HEAD^";
const diff = spawnSync("git", ["diff", "--quiet", base, "HEAD", "--", ...paths], { cwd: root || undefined });
if (diff.status === 0) {
  console.log(`${project}: nessun cambiamento da ${base.slice(0, 12)} nei file del progetto, deploy saltato`);
  process.exit(0);
}
console.log(
  diff.status === 1
    ? `${project}: file del progetto cambiati da ${base.slice(0, 12)}, build`
    : `${project}: confronto con ${base.slice(0, 12)} non possibile, build`,
);
process.exit(1);
