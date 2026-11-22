import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "@trama/tokens/fonts.css";
import "@trama/tokens/tokens.css";
import "./styles.css";

// Follow the theme chosen by the page that hosts the demo, else the system's.
if (!document.documentElement.dataset.theme) {
  const light = matchMedia("(prefers-color-scheme: light)");
  const apply = () => (document.documentElement.dataset.theme = light.matches ? "light" : "dark");
  apply();
  light.addEventListener("change", apply);
}
import "./testHooks";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
