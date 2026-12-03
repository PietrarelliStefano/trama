import "./zodConfig";
// Before anything rewrites the address: the `?da=` of the site (docs/PIANO_BETA_PUBBLICA.md, block 3).
import "./beta/origin";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "@trama/tokens/fonts.css";
import "@trama/tokens/tokens.css";
import "@trama/ui/ui.css";
import "./styles.css";
import { applyTheme } from "./theme";

// Dark unless the coach chose light (BRAND §5: light is available everywhere), from the suite's rail.
applyTheme();

// Installable app with its files kept for working without network (Train F6); only in the built app.
if (import.meta.env.PROD && "serviceWorker" in navigator)
  addEventListener("load", () => void navigator.serviceWorker.register("./sw.js").catch(() => undefined));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
