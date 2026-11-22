/** Writes tokens.css from the constants (pnpm --filter @trama/tokens build:css). */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tokensCss } from "../src/css";

writeFileSync(join(import.meta.dirname, "../tokens.css"), tokensCss());
console.log("tokens.css aggiornato");
