import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { tramaPwa } from "./pwa";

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
  plugins: [react(), tramaPwa()],
  preview: { headers: siteHeaders() },
  define: { "import.meta.env.VITE_APP_VERSION": JSON.stringify(version) },
  base: "./",
  build: {
    // The chunk graph, for the e2e check that the field mode has all it needs in the offline cache (C6).
    manifest: true,
    rollupOptions: {
      output: {
        // The video muxers in a chunk of their own, loaded with the video export only (C6: not in the offline cache).
        manualChunks: (id) => (/node_modules\/.*(webm-muxer|mp4-muxer)/.test(id) ? "muxer" : undefined),
      },
    },
  },
});
