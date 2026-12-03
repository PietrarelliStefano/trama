/**
 * Builds the site in Vercel's Build Output API layout (docs/PIANO_SITO.md §2, §6), in `.vercel/output/`:
 *   static/              the client (stylesheet, board player, fonts), the fixed pages, 404.html, robots.txt
 *   functions/render.func the pages written on request (`/b/<slug>`), one bundle with React and the packages inside
 *   config.json          routes: security headers, /accedi, clean addresses of the fixed pages, the function, 404
 * The fixed pages are rendered by the same server bundle the function uses.
 */
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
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
  video: `/${manifest["src/client/video.ts"].file}`,
  origin: `/${manifest["src/client/origin.ts"].file}`,
};
// The two fonts above the fold (S6, Lighthouse): Archivo for the titles, Inter 400 for the text, read from the built CSS.
{
  const css = readFileSync(join(staticDir, assets.css), "utf8");
  assets.fonts = [/archivo-latin-wdth-normal-[\w-]+\.woff2/, /inter-latin-400-normal-[\w-]+\.woff2/].map((re) => {
    const name = re.exec(css)?.[0];
    if (!name) throw new Error(`carattere non trovato nel CSS: ${re}`);
    return `/assets/${name}`;
  });
}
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
const server = await import(pathToFileURL(join(funcDir, "index.mjs")).href);
// Open Graph pictures (S6): resvg as WebAssembly and the TTF fonts of @trama/tokens, next to the function.
const require = createRequire(import.meta.url);
copyFileSync(require.resolve("@resvg/resvg-wasm/index_bg.wasm"), join(funcDir, "resvg.wasm"));
mkdirSync(join(funcDir, "fonts"));
for (const name of server.OG_FONTS)
  copyFileSync(join(root, "../../packages/tokens/fonts/pdf", name), join(funcDir, "fonts", name));

// 3. Fixed pages, from the server bundle.
const files = server.staticFiles();
for (const { file, body } of files) {
  mkdirSync(join(staticDir, file, ".."), { recursive: true });
  writeFileSync(join(staticDir, file), body);
}
writeFileSync(join(staticDir, "robots.txt"), server.robotsTxt());
writeFileSync(join(staticDir, "og.png"), await server.ogFromDir(funcDir)(server.siteOgCard()));

// 4. Routes.
const pages = files.map((f) => f.file).filter((f) => f.endsWith(".html") && f !== "index.html" && f !== "404.html");
writeFileSync(join(out, "config.json"), JSON.stringify(server.outputConfig(pages), null, 2));
console.log(`Sito: ${files.length} pagine fisse, funzione render, in ${out}`);
