import { defineConfig } from "vite";

/**
 * The browser side of the site (docs/PIANO_SITO.md S-d): the stylesheet and the board player, with a manifest the
 * build reads to link them from the pages. The pages themselves are written by scripts/build.mjs.
 */
export default defineConfig({
  publicDir: "public",
  build: {
    outDir: ".vercel/output/static",
    emptyOutDir: true,
    manifest: true,
    rollupOptions: {
      input: {
        site: "src/client/site.css",
        player: "src/client/player.ts",
        video: "src/client/video.ts",
        origin: "src/client/origin.ts",
      },
    },
  },
});
