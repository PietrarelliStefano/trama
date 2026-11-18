/**
 * Extracts the board schemas of TrainMind's BASE_DRILLS into JSON fixtures:
 * - board-core: the schemas (conversion round trip);
 * - board-render: the SVG TrainMind draws for each of them today (`svgBoard`, criterion 7).
 * Usage: node scripts/extract-trainmind-drills.mjs <path to the TrainMind repo>
 * TrainMind's sources are classic scripts with globals: they run in an isolated vm context.
 * Drills without a hand-drawn schema get the one TrainMind shows for them (`autoSchema`).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import vm from "node:vm";

const root = process.argv[2];
if (!root) {
  console.error("Uso: node scripts/extract-trainmind-drills.mjs <cartella del repo TrainMind>");
  process.exit(1);
}
const src = ["core.js", "board.js"].map((f) => readFileSync(join(root, "app/src", f), "utf8")).join("\n");
const ctx = vm.createContext({});
vm.runInContext(
  `${src}\n;globalThis.__out = { BASE_DRILLS, autoSchema, normalizeSchema, attSchema, partitaFinale, svgBoard };`,
  ctx,
);
const { BASE_DRILLS, autoSchema, normalizeSchema, attSchema, partitaFinale, svgBoard } = ctx.__out;

const plain = (o) => JSON.parse(JSON.stringify(o));
const drills = [];
for (const d of BASE_DRILLS) {
  const auto = !d.schema;
  drills.push({ id: d.id, nome: d.nome, auto, schema: plain(normalizeSchema(d.schema ?? autoSchema(d))) });
  (d.step ?? []).forEach((st, k) => {
    if (st.schema)
      drills.push({
        id: `${d.id}-step${k + 1}`,
        nome: `${d.nome}: ${st.titolo}`,
        auto: false,
        schema: plain(normalizeSchema(st.schema)),
      });
  });
}
drills.push({ id: "attivazione", nome: "Attivazione", auto: false, schema: plain(normalizeSchema(attSchema())) });
drills.push({
  id: "partita-finale",
  nome: "Partita a tema finale",
  auto: true,
  schema: plain(normalizeSchema(partitaFinale(20).schema)),
});

const out = join(import.meta.dirname, "../packages/board-core/src/fixtures/trainmind-base-drills.json");
writeFileSync(out, JSON.stringify({ source: "TrainMind app/src (BASE_DRILLS)", drills }, null, 1) + "\n");
console.log(`${drills.length} schemi scritti in ${out}`);

const svgs = Object.fromEntries(drills.map((d) => [d.id, svgBoard(d.schema)]));
const svgOut = join(import.meta.dirname, "../packages/board-render/src/fixtures/trainmind-svg.json");
mkdirSync(dirname(svgOut), { recursive: true });
writeFileSync(svgOut, JSON.stringify({ source: "TrainMind app/src/board.js (svgBoard)", svgs }, null, 1) + "\n");
console.log(`${drills.length} SVG di TrainMind scritti in ${svgOut}`);
