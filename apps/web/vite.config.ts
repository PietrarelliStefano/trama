import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { tramaPwa } from "./pwa";

// The short commit of the build, sent with the events and errors of the beta (docs/BETA_ADMIN.md §8).
const version = (process.env.VERCEL_GIT_COMMIT_SHA ?? "dev").slice(0, 7);

export default defineConfig({
  plugins: [react(), tramaPwa()],
  define: { "import.meta.env.VITE_APP_VERSION": JSON.stringify(version) },
  base: "./",
});
