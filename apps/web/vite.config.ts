import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { tramaPwa } from "./pwa";

// The short commit of the build, sent with the events and errors of the beta (docs/BETA_ADMIN.md §8).
const version = (process.env.VERCEL_GIT_COMMIT_SHA ?? "dev").slice(0, 7);

export default defineConfig({
  plugins: [react(), tramaPwa()],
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
