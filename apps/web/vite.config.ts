import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { tramaHtml, tramaPwa } from "./pwa";

// The short commit of the build, sent with the events and errors of the beta (docs/BETA_ADMIN.md §8).
const version = (process.env.VERCEL_GIT_COMMIT_SHA ?? "dev").slice(0, 7);

/**
 * The security headers of vercel.json (docs/PIANO_CRITICITA.md, C4) also on `vite preview`, so the browser tests run
 * under the same Content-Security-Policy as the site: vercel.json stays the only place they are written.
 */
function siteHeaders(): Record<string, string> {
  const config = JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url), "utf8")) as {
    headers?: { source: string; headers: { key: string; value: string }[] }[];
  };
  const all = config.headers?.find((h) => h.source === "/(.*)")?.headers ?? [];
  return Object.fromEntries(all.map((h) => [h.key, h.value]));
}

export default defineConfig({
  plugins: [react(), tramaHtml(), tramaPwa()],
  preview: { headers: siteHeaders() },
  define: { "import.meta.env.VITE_APP_VERSION": JSON.stringify(version) },
  base: "./",
  build: {
    // The chunk graph, for the e2e check that the field mode has all it needs in the offline cache (C6).
    manifest: true,
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          // The video muxers in a chunk of their own, loaded with the video export only (C6: not in the offline cache).
          if (/node_modules\/.*(webm-muxer|mp4-muxer)/.test(id)) return "muxer";
          // C8: the board's packages, React and Supabase out of the main chunk (cached apart, the main one stays
          // under 500 KB). The video export stays out: it is loaded on request.
          if (/\/packages\/board-[a-z]+\/src\//.test(id) && !/board-export\/src\/video\.ts$/.test(id)) return "board";
          if (/node_modules\/.*\/(react|react-dom|scheduler)\//.test(id)) return "react";
          if (/node_modules\/.*\/@supabase\//.test(id)) return "supabase";
          if (/node_modules\/.*\/(motion|framer-motion|motion-dom|motion-utils)\//.test(id)) return "motion";
          // zodConfig with Zod: `jitless` is set as soon as Zod loads, before any chunk uses it (C4: no eval).
          if (/node_modules\/.*\/(zod|lucide-react)\//.test(id) || /\/src\/zodConfig\.ts$/.test(id)) return "libs";
          return undefined;
        },
      },
    },
  },
});
