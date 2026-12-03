import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const page = (name: string) => new URL(name, import.meta.url).pathname;

export default defineConfig({
  plugins: [react()],
  base: "./",
  build: {
    rollupOptions: {
      // The engine demo, the catalogue of @trama/ui (plan 2.0, T3) and the identity board (plan 3.0, I1).
      input: { main: page("index.html"), catalog: page("catalog.html"), identita: page("identita.html") },
    },
  },
});
