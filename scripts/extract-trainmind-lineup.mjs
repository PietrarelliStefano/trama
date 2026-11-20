/**
 * Golden cases for packages/lineup: runs TrainMind classic's own team and line-up functions
 * (app/src/app.js) on an anonymous squad and writes their results to
 * packages/lineup/fixtures/classic-golden.json, which the tests compare with the new code.
 * Usage: node scripts/extract-trainmind-lineup.mjs <path to the TrainMind repo>
 *
 * app.js also builds the page: only the functions needed are cut out of it and run in an isolated
 * vm context, with stubs for the app state (S). Math.random is replaced by a seeded generator
 * (mulberry32), the same the tests give to the new code.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import vm from "node:vm";

const root = process.argv[2];
if (!root) {
  console.error("Uso: node scripts/extract-trainmind-lineup.mjs <cartella del repo TrainMind>");
  process.exit(1);
}
const app = readFileSync(join(root, "app/src/app.js"), "utf8");

/** Source of `function name(...) {...}`, braces matched. */
function fn(name) {
  const start = app.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`funzione ${name} non trovata in app.js`);
  let depth = 0;
  for (let i = app.indexOf("{", start); i < app.length; i++) {
    if (app[i] === "{") depth++;
    else if (app[i] === "}" && --depth === 0) return app.slice(start, i + 1);
  }
  throw new Error(`fine di ${name} non trovata`);
}
/** Source of a one-line `const name=...;` declaration. */
function constant(name) {
  const m = new RegExp(`^const ${name}=.*$`, "m").exec(app);
  if (!m) throw new Error(`costante ${name} non trovata in app.js`);
  return m[0];
}

const src = [
  ...["CAT_OF", "CAT_LBL", "isLeft", "SLOT_LBL", "_catCache"].map(constant),
  ...[
    "needsOf",
    "catsOf",
    "catsOf0",
    "coverage",
    "balanceCost",
    "optimize",
    "slotsOf",
    "proposeFormation",
    "parseTeams",
    "expectedCounts",
    "sessionSystems",
    "isMatchEve",
    "proposeTitolari",
    "proposeSessionTeams",
    "attendance",
  ].map(fn),
  // _catCache is declared on the same line as catsOf: keep one declaration.
]
  .join("\n")
  .replace(/^const _catCache=new Map\(\);function catsOf[^\n]*$/m, "const _catCache=new Map();");

const harness = `
let S = { players: [], weeks: {} };
let TEAM = { sistemi: [] };
const team = () => TEAM;
const matchDayOf = (w) => (w.matchDay === undefined ? TEAM.matchDay : w.matchDay);
const sistemi = () => TEAM.sistemi;
const availPlayers = () => S.players.filter((p) => !p.stato || p.stato === "disponibile" || p.stato === "acciaccato");
let ED = null;
const allPl = () => S.players.concat(ED && ED.s && Array.isArray(ED.s.ospiti) ? ED.s.ospiti : []);
const guestIds = (s) => (s && Array.isArray(s.ospiti) ? s.ospiti : []).map((g) => g.id);
function presentIds(s){return Array.isArray(s.presenti)&&s.presenti.length?s.presenti:S.players.filter(p=>!p.stato||p.stato==='disponibile'||p.stato==='acciaccato').map(p=>p.id).concat(guestIds(s))}
const todayIso = () => "2026-11-20";
const TEAM_NAMES = ["Rossi", "Blu", "Gialli"];
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const seed = (n) => { Math.random = mulberry32(n); };
`;
const ctx = vm.createContext({});
vm.runInContext(
  `${harness}\n${src}\n;globalThis.__T = { S: () => S, setS: (x) => { S = x; }, setTeam: (t) => { TEAM = t; }, seed,
  needsOf, catsOf0, coverage, balanceCost, optimize, slotsOf, proposeFormation, parseTeams, expectedCounts, sessionSystems,
  isMatchEve, proposeTitolari, proposeSessionTeams, attendance };`,
  ctx,
);
const T = ctx.__T;
const plain = (o) => JSON.parse(JSON.stringify(o));

// ── an anonymous squad (no real names): 3 goalkeepers, 20 outfield players ──
const P = (id, ruolo, pos1, pos2, piede, stato) => ({
  id,
  nome: `Giocatore ${id}`,
  ruolo,
  pos1,
  pos2,
  piede,
  ...(stato ? { stato } : {}),
});
const squad = [
  P("g01", "POR", "", "", "destro"),
  P("g02", "POR", "", "", "destro"),
  P("g03", "POR", "", "", "sinistro", "infortunato"),
  P("d01", "DIF", "Difensore centrale", "", "destro"),
  P("d02", "DIF", "Difensore centrale", "Braccetto (difesa a 3)", "sinistro"),
  P("d03", "DIF", "Difensore centrale", "", "destro"),
  P("d04", "DIF", "Terzino destro", "Quinto (tutta fascia)", "destro"),
  P("d05", "DIF", "Terzino sinistro", "", "sinistro"),
  P("d06", "DIF", "Braccetto (difesa a 3)", "Difensore centrale", "ambidestro"),
  P("d07", "DIF", "", "", "destro", "squalificato"),
  P("c01", "CEN", "Mediano", "Regista", "destro"),
  P("c02", "CEN", "Regista", "", "destro"),
  P("c03", "CEN", "Mezzala", "Trequartista", "sinistro"),
  P("c04", "CEN", "Mezzala", "", "destro", "acciaccato"),
  P("c05", "CEN", "Mezz'ala/esterno", "Ala destra", "destro"),
  P("c06", "CEN", "Trequartista", "Seconda punta", "destro"),
  P("c07", "CEN", "", "", "ambidestro"),
  P("a01", "ATT", "Attaccante centrale", "", "destro"),
  P("a02", "ATT", "Attaccante centrale", "Seconda punta", "sinistro"),
  P("a03", "ATT", "Ala sinistra", "Ala", "sinistro"),
  P("a04", "ATT", "Ala destra", "", "destro"),
  P("a05", "ATT", "Seconda punta", "Trequartista", "destro", "assente"),
  P("a06", "ATT", "", "", "destro"),
];
T.setS({ players: plain(squad), weeks: {} });

const golden = { squad };
const systems = [
  "1-4-3-3",
  "4-4-2",
  "1-3-5-2",
  "1-4-2-3-1",
  "1-3-4-3",
  "1-5-3-2",
  "1-4-3-1-2",
  "1-3-4-1-2",
  "1-4-1-4-1",
  "1-4-4-1-1",
  "2-3-5",
  "1-4-4",
  "abc",
];
golden.needsOf = systems.map((s) => ({ sys: s, out: plain(T.needsOf(s)) }));
golden.slotsOf = systems.map((s) => ({ sys: s, out: plain(T.slotsOf(s)) }));
golden.catsOf = squad.map((p) => ({ id: p.id, out: plain(T.catsOf0(p)) }));
const outfield = squad.filter((p) => p.ruolo !== "POR");
golden.coverage = [
  ["1-4-3-3", outfield.slice(0, 10)],
  ["1-4-3-3", outfield.slice(0, 6)],
  ["1-3-5-2", outfield],
  ["1-4-2-3-1", outfield.filter((p) => p.ruolo !== "DIF")],
].map(([sys, players]) => ({ sys, ids: players.map((p) => p.id), out: plain(T.coverage(players, T.needsOf(sys))) }));
golden.proposeFormation = systems.slice(0, 9).map((sys) => ({ sys, out: plain(T.proposeFormation(sys)) }));

const byIds = (ids) => ids.map((id) => squad.find((p) => p.id === id));
golden.balanceCost = [
  {
    groups: [
      ["d01", "c01", "a01"],
      ["d02", "c02", "a02"],
    ],
    systems: [],
    withSys: false,
  },
  {
    groups: [
      ["d01", "d02", "d03"],
      ["a01", "a02"],
    ],
    systems: [],
    withSys: false,
  },
  {
    groups: [
      ["d01", "d04", "c01", "c03", "a01"],
      ["d02", "d05", "c02", "c05", "a03"],
    ],
    systems: ["1-4-3-3"],
    withSys: true,
  },
  {
    groups: [
      ["d01", "c01"],
      ["d02", "c02"],
      ["a01", "a03"],
    ],
    systems: ["1-3-5-2", "1-4-3-3"],
    withSys: true,
  },
].map((c) => ({ ...c, out: T.balanceCost(c.groups.map(byIds), c.systems, c.withSys) }));

golden.optimize = [
  { seed: 1, ids: outfield.map((p) => p.id), k: 2, systems: ["1-4-3-3"], withSys: true },
  { seed: 7, ids: outfield.map((p) => p.id), k: 3, systems: ["1-4-3-3", "1-3-5-2"], withSys: true },
  { seed: 42, ids: outfield.slice(0, 9).map((p) => p.id), k: 2, systems: [], withSys: false },
  { seed: 3, ids: ["d01", "c01", "a01"], k: 2, systems: [], withSys: false },
].map((c) => {
  T.seed(c.seed);
  return { ...c, out: plain(T.optimize(byIds(c.ids), c.k, c.systems, c.withSys)).map((g) => g.map((p) => p.id)) };
});

const session = (presenti, esercizi = [], giorno = 3) => ({ giorno, presenti, esercizi, done: false });
const sessionCases = [
  {
    seed: 11,
    k: 2,
    s: session(null, [{ nome: "Partita 9c9", giocatori: "9c9 + portieri", descrizione: "con il 1-4-3-3" }]),
    w: { sistemaPartita: "1-3-5-2" },
  },
  {
    seed: 5,
    k: 3,
    s: session(
      ["g01", "g02", ...outfield.slice(0, 15).map((p) => p.id)],
      [{ nome: "Possesso 4-4-2 contro 3-5-2", giocatori: "8c8" }],
    ),
    w: {},
  },
  {
    seed: 9,
    k: 2,
    s: session(["g01", "d01", "d02", "c01", "c02", "a01", "a03", "c03"]),
    w: {},
    team: { sistemi: [{ nome: "1-4-4-2" }] },
  },
];
golden.sessionSystems = sessionCases.map((c) => {
  T.setTeam({ sistemi: c.team?.sistemi ?? [], matchDay: 6 });
  return { s: c.s, w: c.w, team: c.team ?? null, out: plain(T.sessionSystems(c.s, c.w)) };
});
golden.proposeSessionTeams = sessionCases.map((c) => {
  T.setTeam({ sistemi: c.team?.sistemi ?? [], matchDay: 6 });
  T.seed(c.seed);
  return {
    seed: c.seed,
    k: c.k,
    s: c.s,
    w: c.w,
    team: c.team ?? null,
    out: plain(T.proposeSessionTeams(c.s, c.w, c.k)),
  };
});

T.setTeam({ sistemi: [], matchDay: 6 });
const formation = plain(T.proposeFormation("1-4-3-3"));
golden.proposeTitolari = [
  {
    seed: 21,
    s: session(null, [], 5),
    w: { formazione: { sistema: "1-4-3-3", slots: formation }, sistemaAvversario: "1-4-4-2" },
  },
  {
    seed: 4,
    s: session(["g01", "g02", "d01", "d02", "d04", "c01", "c02", "a01", "a02", "a03", "c05", "c06"], [], 5),
    w: { formazione: { sistema: "1-4-3-3", slots: formation } },
  },
].map((c) => {
  T.seed(c.seed);
  return { ...c, out: plain(T.proposeTitolari(c.s, c.w)) };
});

golden.isMatchEve = [
  { s: { giorno: 5 }, w: { sessioni: [{ giorno: 1 }, { giorno: 3 }, { giorno: 5 }] }, matchDay: 6 },
  { s: { giorno: 3 }, w: { sessioni: [{ giorno: 1 }, { giorno: 3 }, { giorno: 5 }] }, matchDay: 6 },
  { s: { giorno: 1 }, w: { matchDay: 2, sessioni: [{ giorno: 1 }, { giorno: 4 }] }, matchDay: 6 },
  { s: { giorno: 1 }, w: { matchDay: null, sessioni: [{ giorno: 1 }] }, matchDay: 6 },
  { s: { giorno: 0 }, w: { matchDay: 0, sessioni: [{ giorno: 0 }] }, matchDay: 6 },
].map((c) => {
  T.setTeam({ sistemi: [], matchDay: c.matchDay });
  return { ...c, out: T.isMatchEve(c.s, c.w) };
});

const classicDrills = JSON.parse(
  readFileSync(join(import.meta.dirname, "../packages/method/src/data/classic.json"), "utf8"),
).drills;
const texts = [
  ...classicDrills.map((d) => ({ giocatori: d.giocatori, descrizione: d.descrizione })),
  { giocatori: "4c4 + 2 jolly su 2 campi" },
  { giocatori: "3 squadre da 6, una in attesa", descrizione: "" },
  { giocatori: "6 contro 6 + 3", descrizione: "" },
  { giocatori: "8 + p contro 6", descrizione: "" },
  { giocatori: "Tutti", descrizione: "Partita 7 giocatori di movimento + P contro 7 giocatori di movimento + P" },
  { giocatori: "5c5 + 2 in rotazione", descrizione: "" },
  { giocatori: "2 portieri, 10c10", descrizione: "" },
];
golden.parseTeams = texts.map((e) => ({ e, out: plain(T.parseTeams(e)) }));
golden.expectedCounts = texts.map((e) => ({ g: e.giocatori ?? "", out: plain(T.expectedCounts(e.giocatori ?? "")) }));

T.setS({
  players: plain(squad),
  weeks: {
    "2026-11-16": {
      sessioni: [
        { done: true, presenti: ["d01", "c01"] },
        { done: true, presenti: ["d01"] },
        { done: false, presenti: ["c01"] },
      ],
    },
    "2026-11-23": {
      sessioni: [
        { done: true, presenti: ["d01", "a01"] },
        { done: true, presenti: null },
      ],
    },
  },
});
golden.attendance = {
  weeks: plain(T.S().weeks),
  out: ["d01", "c01", "a01", "zz"].map((id) => ({ id, out: plain(T.attendance(id)) })),
};

const path = join(import.meta.dirname, "../packages/lineup/fixtures/classic-golden.json");
mkdirSync(dirname(path), { recursive: true });
writeFileSync(path, `${JSON.stringify(golden, null, 1)}\n`);
console.log("scritto packages/lineup/fixtures/classic-golden.json");
