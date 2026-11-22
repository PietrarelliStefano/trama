import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { tramaPwa } from "./pwa";

export default defineConfig({
  plugins: [react(), tramaPwa()],
  base: "./",
});
