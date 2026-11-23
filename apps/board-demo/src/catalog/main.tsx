import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@trama/tokens/fonts.css";
import "@trama/tokens/tokens.css";
import "@trama/ui/ui.css";
import "./catalog.css";
import { Catalog } from "./Catalog";

// ?tema=chiaro opens the light theme (the control screenshots take both).
document.documentElement.dataset.theme =
  new URLSearchParams(location.search).get("tema") === "chiaro" ? "light" : "dark";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Catalog />
  </StrictMode>,
);
