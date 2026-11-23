/**
 * `pnpm sync:match [path of the trama-match repo]` (`sync:matchmind` is the old name, still there) (default ../trama-match, else ../matchmind): writes `vendor/trama/` there with the
 * contracts as JSON Schema, the board format (`board/2`) with its limits, the brand tokens, plus a manifest with version and hashes. The files are generated:
 * a test in trama-match can check the hashes to see that nobody edited them by hand (docs/ARCHITETTURA.md A2).
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { boardDocSchemaV2, LIMITS } from "@trama/board-core";
import { z } from "zod";
import { CONTRACTS_VERSION, jsonSchemas } from "../src/index";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../..");
const target = resolve(
  process.argv[2] ??
    [join(root, "../trama-match"), join(root, "../matchmind")].find((p) => existsSync(join(p, ".git"))) ??
    join(root, "../trama-match"),
);
if (!existsSync(join(target, ".git"))) {
  console.error(`Il repo di Trama Match non è in ${target}: passa il percorso come argomento.`);
  process.exit(1);
}
const out = join(target, "vendor/trama");
mkdirSync(out, { recursive: true });

const files: Record<string, string> = {};
for (const [name, schema] of Object.entries(jsonSchemas())) files[name] = `${JSON.stringify(schema, null, 2)}\n`;
// «Da partita a lavagna» (MATCH_TRAIN_COLLEGAMENTO.md R6): Match writes boards, so it gets their format and the limits
// that JSON Schema cannot say (the cross-field rules stay in board-core's validateBoard, run when the board is opened).
files["board-2.schema.json"] =
  // Match writes `board/2` (no cameras); the suite opens it through the 2 → 3 migration.
  `${JSON.stringify(z.toJSONSchema(boardDocSchemaV2, { io: "input", unrepresentable: "any" }), null, 2)}\n`;
files["board-limits.json"] = `${JSON.stringify(LIMITS, null, 2)}\n`;
files["tokens.css"] = readFileSync(join(root, "packages/tokens/tokens.css"), "utf8");
files["tokens.ts"] = readFileSync(join(root, "packages/tokens/src/tokens.ts"), "utf8");

const hashes: Record<string, string> = {};
for (const [name, text] of Object.entries(files)) {
  writeFileSync(join(out, name), text);
  hashes[name] = createHash("sha256").update(text).digest("hex");
}
writeFileSync(
  join(out, "MANIFEST.json"),
  `${JSON.stringify({ generatedBy: "pnpm sync:match (repo trama)", contracts: CONTRACTS_VERSION, files: hashes }, null, 2)}\n`,
);
writeFileSync(
  join(out, "README.md"),
  "# vendor/trama\n\nFile generati dal repo `trama` (la suite) con `pnpm sync:match`: contratti del collegamento con la suite (JSON Schema) e token del marchio.\nNon modificarli a mano: `MANIFEST.json` contiene gli hash SHA-256 di ogni file.\n",
);
console.log(`vendor/trama aggiornato in ${target}: ${Object.keys(files).join(", ")}`);
