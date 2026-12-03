import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@trama/tokens/fonts.css";
import "@trama/tokens/tokens.css";
import "@trama/ui/ui.css";
// Candidate faces of choice b (OFL, bundled, never from a CDN).
import "@fontsource-variable/inter/opsz.css";
import "@fontsource-variable/schibsted-grotesk/index.css";
import "@fontsource-variable/archivo/wdth.css";
import "./identita.css";
import { Identita } from "./Identita";

document.documentElement.dataset.theme = "dark";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Identita />
  </StrictMode>,
);
