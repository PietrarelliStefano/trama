/**
 * Extracts from TrainMind classic what packages/method needs, and the results to match:
 * - packages/method/src/data/classic.json: base drills, session templates per MD day, default slots,
 *   MD day info, warm-ups (data the new code uses as is);
 * - packages/method/fixtures/classic-golden.json: inputs and the outputs of TrainMind's own
 *   functions (mdLabel, daysForSlots, fitDurations, ensureFinalGame, templateWeek, dailyLoads,
 *   monotony, weekNo), which the tests compare with the new code.
 * Usage: node scripts/extract-trainmind-method.mjs <path to the TrainMind repo>
 * TrainMind's sources are classic scripts with globals: they run in an isolated vm context.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import vm from "node:vm";

const root = process.argv[2];
if (!root) {
  console.error("Uso: node scripts/extract-trainmind-method.mjs <cartella del repo TrainMind>");
  process.exit(1);
}
const src = ["core.js", "board.js"].map((f) => readFileSync(join(root, "app/src", f), "utf8")).join("\n");
const ctx = vm.createContext({});
vm.runInContext(
  `${src}
;globalThis.__out = { BASE_DRILLS, TEMPLATES, DEFAULT_SLOTS, MD_INFO, ATT, attKey, attSchema, partitaFinale,
  mdLabel, normMd, daysForSlots, drillCopy, fitDurations, ensureFinalGame, templateSession, templateWeek,
  dailyLoads, monotony, weekNo, attivazione };`,
  ctx,
);
const T = ctx.__out;
const plain = (o) => JSON.parse(JSON.stringify(o));
const out = (rel, data) => {
  const path = join(import.meta.dirname, "..", rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(data, null, 1)}\n`);
  console.log(`scritto ${rel}`);
};

// ── data ────────────────────────────────────────────────────────────────
const mdKeys = ["MD+1", "MD+2", "MD+3", "MD-3", "MD-2", "MD-1", "MD"];
out("packages/method/src/data/classic.json", {
  source: "TrainMind classic, app/src/core.js e board.js",
  drills: plain(T.BASE_DRILLS),
  templates: plain(T.TEMPLATES),
  defaultSlots: plain(T.DEFAULT_SLOTS),
  mdInfo: plain(T.MD_INFO),
  warmups: plain(T.ATT),
  warmupByMd: Object.fromEntries(mdKeys.map((md) => [md, T.attKey(md)])),
  warmupSchema: plain(T.attSchema()),
  finalGame: plain(T.partitaFinale(15)),
});

// ── golden cases ────────────────────────────────────────────────────────
const golden = {};
golden.mdLabel = [];
for (const matchDay of [null, 0, 1, 2, 3, 4, 5, 6])
  for (let day = 0; day < 7; day++) golden.mdLabel.push({ day, matchDay, out: T.mdLabel(day, matchDay) });
golden.normMd = ["MD-6", "MD-5", "MD-4", "MD-3", "MD+1", "MD"].map((md) => ({ md, out: T.normMd(md) }));

golden.daysForSlots = [];
for (const n of [1, 2, 3, 4, 5, 6, 7])
  for (const matchDay of [0, 2, 5, 6]) golden.daysForSlots.push({ n, matchDay, out: T.daysForSlots(n, matchDay) });

const ex = (durations, names) =>
  durations.map((d, i) => ({
    nome: names?.[i] ?? `Esercizio ${i + 1}`,
    fase: i === 0 ? "iniziale" : "centrale",
    durata: d,
  }));
golden.fitDurations = [
  [[12, 20, 15], 60],
  [[12, 20, 15], 30],
  [[10, 10, 10, 10], 90],
  [[25, 25, 8], 0],
  [[5, 5], 7],
  [[30], 45],
  [[12, 20, 15, 25, 30], 75],
].map(([durations, target]) => ({ in: ex(durations), target, out: plain(T.fitDurations(ex(durations), target)) }));

golden.ensureFinalGame = [
  { es: ex([12, 20, 15]), min: 15, total: 0 },
  { es: ex([12, 20, 15]), min: 15, total: 90 },
  { es: ex([12, 20, 10], ["Rondo", "Possesso", "Partita 6c6"]), min: 15, total: 0 },
  { es: ex([12, 20, 10, 8], ["Rondo", "Possesso", "Partita 6c6", "Defaticamento e stretching"]), min: 15, total: 80 },
  { es: [{ nome: "Attivazione", fase: "attivazione", durata: 10 }, ...ex([20, 20])], min: 20, total: 70 },
  { es: ex([20]), min: 0, total: 60 },
  { es: [], min: 15, total: 60 },
].map((c) => {
  // The final game carries TrainMind's schema: the tests compare it apart (data.finalGame).
  const result = plain(T.ensureFinalGame(plain(c.es), c.min, c.total)).map(({ schema: _schema, ...e }) => e);
  return { ...c, out: result };
});

// Weeks: ids are random in TrainMind, replaced by their position.
const teams = [
  { name: "3 sedute, partita la domenica", team: { matchDay: 6, sedute: 3 } },
  { name: "4 sedute, durata 90, partita il sabato", team: { matchDay: 5, sedute: 4, durata: 90 } },
  { name: "giorni scelti", team: { matchDay: 6, giorni: [1, 3, 4], durata: 80, attivazione: 12, partitaFinale: 20 } },
  {
    name: "senza attivazione né partita finale",
    team: { matchDay: 6, sedute: 5, durata: 75, attivazione: 0, partitaFinale: 0 },
  },
  { name: "senza giorno partita", team: { matchDay: null, sedute: 3 } },
  { name: "partita il mercoledì, 6 sedute", team: { matchDay: 2, sedute: 6, durata: 70 } },
];
golden.templateWeek = teams.map(({ name, team }) => ({
  name,
  team,
  out: plain(T.templateWeek("2026-11-23", team)).map((s, i) => ({
    ...s,
    id: `s${i}`,
    esercizi: s.esercizi.map(({ schema, step, ...e }) => ({
      ...e,
      hasSchema: !!schema,
      steps: step ? step.length : 0,
    })),
  })),
}));
golden.templateWeekMatchOverride = {
  team: { matchDay: 6, sedute: 3 },
  matchDay: 2,
  out: plain(T.templateWeek("2026-11-23", { matchDay: 6, sedute: 3 }, 2)).map((s) => ({ giorno: s.giorno, md: s.md })),
};

const weeks = [
  {
    w: {
      sessioni: [
        { giorno: 1, rpe: 6, durata: 80, done: true, rpeReale: 7 },
        { giorno: 3, rpe: 8, durata: 90 },
      ],
    },
    team: { matchDay: 6 },
  },
  {
    w: {
      matchDay: 5,
      rpePartita: 8,
      sessioni: [
        { giorno: 0, rpe: 3, durata: 60, done: true, rpeReale: 3 },
        { giorno: 2, rpe: 7, durata: 80, done: true, rpeReale: 6 },
        { giorno: 3, rpe: 8, durata: 90, done: false, rpeReale: 9 },
      ],
    },
    team: { matchDay: 6 },
  },
  { w: { matchDay: null, sessioni: [{ giorno: 2, rpe: 5, durata: 65 }] }, team: { matchDay: 6 } },
  { w: { sessioni: [] }, team: { matchDay: null } },
  {
    w: {
      sessioni: [
        { giorno: 1, rpe: 6, durata: 40 },
        { giorno: 1, rpe: 4, durata: 30, done: true, rpeReale: 5 },
      ],
    },
    team: { matchDay: 6 },
  },
];
golden.dailyLoads = weeks.map(({ w, team }) => ({
  w,
  team,
  planned: plain(T.dailyLoads(w, team, false)),
  real: plain(T.dailyLoads(w, team, true)),
}));
golden.monotony = [
  [0, 0, 0, 0, 0, 0, 0],
  [300, 0, 500, 720, 0, 0, 855],
  [400, 400, 400, 400, 400, 400, 400],
  [180, 480, 0, 720, 260, 0, 760],
].map((arr) => ({ in: arr, out: T.monotony(arr) }));
golden.weekNo = ["2026-01-01", "2026-11-23", "2026-12-31", "2027-01-03", "2027-01-04", "2020-12-31"].map((d) => {
  const [y, m, day] = d.split("-").map(Number);
  return { date: d, out: T.weekNo(new Date(y, m - 1, day)) };
});

out("packages/method/fixtures/classic-golden.json", golden);
