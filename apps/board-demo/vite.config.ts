import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const page = (name: string) => new URL(name, import.meta.url).pathname;

export default defineConfig({
  plugins: [react()],
  base: "./",
  build: {
    rollupOptions: {
      // The engine demo and the catalogue of @trama/ui (plan 2.0, T3).
      input: { main: page("index.html"), catalog: page("catalog.html") },
    },
  },
});
