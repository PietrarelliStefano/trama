/**
 * Builds the site in Vercel's Build Output API layout (docs/PIANO_SITO.md §2, §6), in `.vercel/output/`:
 *   static/              the client (stylesheet, board player, fonts), the fixed pages, 404.html, robots.txt
 *   functions/render.func the pages written on request (`/b/<slug>`), one bundle with React and the packages inside
 *   config.json          routes: security headers, /accedi, clean addresses of the fixed pages, the function, 404
 * The fixed pages are rendered by the same server bundle the function uses.
 */
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "vite";

const root = join(import.meta.dirname, "..");
const out = join(root, ".vercel/output");
const staticDir = join(out, "static");
const funcDir = join(out, "functions/render.func");

// 1. Client: stylesheet and player, hashed, with the manifest.
// Zod's comments that Rollup cannot place: harmless, and they hide the real warnings.
const onwarn = (warning, warn) => warning.code !== "INVALID_ANNOTATION" && warn(warning);

await build({ root, configFile: join(root, "vite.config.ts"), logLevel: "warn", build: { rollupOptions: { onwarn } } });
const manifest = JSON.parse(readFileSync(join(staticDir, ".vite/manifest.json"), "utf8"));
const assets = {
  css: `/${manifest["src/client/site.css"].file}`,
  player: `/${manifest["src/client/player.ts"].file}`,
};
rmSync(join(staticDir, ".vite"), { recursive: true });
// The brand's files from @trama/tokens (one source, not copied into the repo).
mkdirSync(join(staticDir, "brand"), { recursive: true });
for (const name of [
  "trama-wordmark-dark.svg",
  "trama-wordmark-light.svg",
  "board-icon.svg",
  "train-icon.svg",
  "squad-icon.svg",
  "match-icon.svg",
])
  copyFileSync(join(root, "../../packages/tokens/icons", name), join(staticDir, "brand", name));

// 2. Server bundle: everything inside (no node_modules in the function).
await build({
  root,
  configFile: false,
  publicDir: false,
  logLevel: "warn",
  define: { __SITE_ASSETS__: JSON.stringify(assets) },
  ssr: { noExternal: true, target: "node" },
  build: {
    ssr: "src/server/entry.ts",
    outDir: funcDir,
    emptyOutDir: true,
    target: "node22",
    rollupOptions: { onwarn, output: { format: "es", entryFileNames: "index.mjs", inlineDynamicImports: true } },
  },
});
writeFileSync(
  join(funcDir, ".vc-config.json"),
  JSON.stringify(
    { runtime: "nodejs22.x", handler: "index.mjs", launcherType: "Nodejs", shouldAddHelpers: false },
    null,
    2,
  ),
);
writeFileSync(join(funcDir, "package.json"), JSON.stringify({ type: "module" }));

// 3. Fixed pages, from the server bundle.
const server = await import(pathToFileURL(join(funcDir, "index.mjs")).href);
const files = server.staticFiles();
for (const { file, body } of files) {
  mkdirSync(join(staticDir, file, ".."), { recursive: true });
  writeFileSync(join(staticDir, file), body);
}
writeFileSync(join(staticDir, "robots.txt"), server.robotsTxt());

// 4. Routes.
const pages = files.map((f) => f.file).filter((f) => f.endsWith(".html") && f !== "index.html" && f !== "404.html");
writeFileSync(join(out, "config.json"), JSON.stringify(server.outputConfig(pages), null, 2));
console.log(`Sito: ${files.length} pagine fisse, funzione render, in ${out}`);
