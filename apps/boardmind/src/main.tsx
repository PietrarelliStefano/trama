import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "@mind/tokens/fonts.css";
import "@mind/tokens/tokens.css";
import "./styles.css";

// The app follows the system theme (BRAND §5: light is available everywhere); the editor stays dark.
const light = matchMedia("(prefers-color-scheme: light)");
const applyTheme = () => (document.documentElement.dataset.theme = light.matches ? "light" : "dark");
applyTheme();
light.addEventListener("change", applyTheme);

// Installable app with its files kept for working without network (Train F6); only in the built app.
if (import.meta.env.PROD && "serviceWorker" in navigator)
  addEventListener("load", () => void navigator.serviceWorker.register("./sw.js").catch(() => undefined));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
