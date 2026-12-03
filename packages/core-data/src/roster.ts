/**
 * Roster from a CSV file or from cells pasted from a spreadsheet (docs/PIANO_FUNZIONALITA.md F2, TRAINMIND_SCORPORO.md
 * §5.1): separator and columns recognised, a mapping the coach can change, then the players to create. Pure: the
 * app shows the summary and writes the players one by one; nothing here touches the database.
 */
import { ALL_POSITIONS, roleOf } from "@trama/lineup";
import type { Foot, Player } from "./types";
import { playerInput, type PlayerInput } from "./validate";
import { it } from "./it";

/** What a column holds; `null` = ignored. */
export type RosterField = "lastName" | "firstName" | "number" | "role" | "foot" | "birthYear";

export const ROSTER_FIELDS: readonly RosterField[] = ["lastName", "firstName", "number", "role", "foot", "birthYear"];

export interface RosterTable {
  separator: "\t" | ";" | ",";
  /** First row read as column names (it matched at least one known name). */
  header: string[] | null;
  /** Data rows, without empty ones; every row as long as the longest. */
  rows: string[][];
  /** Line of the file of each row (for the messages). */
  lines: number[];
}

const SEPARATORS = ["\t", ";", ","] as const;

interface Line {
  cells: string[];
  /** Line of the file where the row starts (1 = first). */
  line: number;
}

/** Rows of cells with the line they start on; quotes may hold separators and line breaks. Empty rows dropped. */
function splitLines(text: string, sep: string): Line[] {
  const out: Line[] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  const s = text.replace(/^\uFEFF/, "");
  const end = () => {
    row.push(cell);
    out.push({ cells: row.map((x) => x.trim()), line: start });
    row = [];
    cell = "";
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else {
        if (c === "\n") line++;
        cell += c;
      }
    } else if (c === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      end();
      line++;
      start = line;
    } else cell += c;
  }
  if (cell !== "" || row.length) end();
  return out.filter((r) => r.cells.some((x) => x !== ""));
}

/** Splits CSV text into rows of cells (`"a;b"` and `""` for a quote, as Excel writes them), without empty rows. */
export function splitCsv(text: string, sep: string): string[][] {
  return splitLines(text, sep).map((r) => r.cells);
}

/**
 * The separator that splits the first rows into the same number of cells (more than one): tab first (cells
 * pasted from Excel or Numbers), then semicolon (Excel in Italian), then comma.
 */
export function detectSeparator(text: string): RosterTable["separator"] {
  let best: RosterTable["separator"] = ",";
  let bestScore = 0;
  for (const sep of SEPARATORS) {
    const rows = splitCsv(text, sep).slice(0, 10);
    const width = Math.max(0, ...rows.map((r) => r.length));
    if (width < 2) continue;
    const agree = rows.filter((r) => r.length === width).length / rows.length;
    if (agree >= 0.8) return sep;
    if (agree * width > bestScore) {
      best = sep;
      bestScore = agree * width;
    }
  }
  return best;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Column names as coaches write them (lower case, no accents). */
const HEADER_NAMES: Record<RosterField, readonly string[]> = {
  lastName: [
    "cognome",
    "surname",
    "last name",
    "lastname",
    "family name",
    // The whole name in one column: kept in the surname, the field that cannot be empty.
    "giocatore",
    "nominativo",
    "nome e cognome",
    "cognome e nome",
    "atleta",
    "player",
  ],
  firstName: ["nome", "first name", "firstname", "name", "nome proprio"],
  number: ["numero", "n", "nr", "num", "n maglia", "numero maglia", "numero di maglia", "maglia", "number", "no"],
  role: ["ruolo", "ruoli", "posizione", "role", "position", "pos"],
  foot: ["piede", "piede preferito", "foot"],
  birthYear: [
    "anno",
    "anno di nascita",
    "anno nascita",
    "classe",
    "data di nascita",
    "data nascita",
    "nato",
    "nato il",
    "nascita",
    "birth year",
    "year",
    "date of birth",
    "dob",
  ],
};

function headerField(name: string): RosterField | null {
  const n = norm(name);
  for (const f of ROSTER_FIELDS) if (HEADER_NAMES[f].includes(n)) return f;
  return null;
}

/** Reads the text and finds the header row, if any. */
export function readRosterTable(text: string): RosterTable {
  const separator = detectSeparator(text);
  const all = splitLines(text, separator);
  const width = Math.max(0, ...all.map((r) => r.cells.length));
  const pad = (r: string[]) => [...r, ...Array<string>(width - r.length).fill("")];
  const first = all[0]?.cells;
  const isHeader = !!first && first.some((c) => headerField(c) !== null);
  const data = isHeader ? all.slice(1) : all;
  return {
    separator,
    header: isHeader ? pad(first) : null,
    rows: data.map((r) => pad(r.cells)),
    lines: data.map((r) => r.line),
  };
}

// ---- Cell values -------------------------------------------------------------------------------------------------

/** Shirt number: «10», «#10», «10.0»; null if not a number from 0 to 99. */
export function numberOf(v: string): number | null {
  const m = /^#?\s*(\d{1,2})(?:[.,]0+)?$/.exec(v.trim());
  return m ? Number(m[1]) : null;
}

/**
 * Year of birth: «2008», a full date («12/03/2008», «2008-03-12», «12.03.08») reduced to the year (minors: only
 * the year is kept, CLAUDE.md). Two digits: 20xx up to this year, 19xx after. Null if there is no year.
 */
export function birthYearOf(v: string, now = new Date()): number | null {
  const s = v.trim();
  if (!s) return null;
  const four = /(?:^|\D)((?:19|20)\d{2})(?:\D|$)/.exec(s);
  if (four) return Number(four[1]);
  const short = /^(?:\d{1,2}[/.-]){2}(\d{2})$/.exec(s) ?? /^'?(\d{2})$/.exec(s);
  if (!short) return null;
  const yy = Number(short[1]);
  const cur = now.getFullYear() % 100;
  return yy <= cur ? 2000 + yy : 1900 + yy;
}

const FEET: Record<string, Foot> = {
  destro: "right",
  dx: "right",
  d: "right",
  dex: "right",
  right: "right",
  r: "right",
  sinistro: "left",
  sx: "left",
  s: "left",
  sin: "left",
  mancino: "left",
  left: "left",
  l: "left",
  ambidestro: "both",
  ambi: "both",
  amb: "both",
  entrambi: "both",
  both: "both",
  "dx sx": "both",
  "d s": "both",
};

/** Preferred foot from Italian or English words and the usual abbreviations; null if not recognised. */
export function footOf(v: string): Foot | null {
  return FEET[norm(v)] ?? null;
}

/** Abbreviations of the positions as they appear in rosters and line-up sheets. */
const ROLE_WORDS: Record<string, string> = {
  p: "Portiere",
  por: "Portiere",
  pt: "Portiere",
  gk: "Portiere",
  portiere: "Portiere",
  d: "Difensore",
  dif: "Difensore",
  def: "Difensore",
  difensore: "Difensore",
  dc: "Difensore centrale",
  cb: "Difensore centrale",
  centrale: "Difensore centrale",
  "difensore centrale": "Difensore centrale",
  td: "Terzino destro",
  ts: "Terzino sinistro",
  terzino: "Terzino",
  braccetto: "Braccetto (difesa a 3)",
  quinto: "Quinto (tutta fascia)",
  c: "Centrocampista",
  cc: "Centrocampista",
  cen: "Centrocampista",
  cent: "Centrocampista",
  mid: "Centrocampista",
  centrocampista: "Centrocampista",
  med: "Mediano",
  m: "Mediano",
  mediano: "Mediano",
  cdc: "Mediano",
  reg: "Regista",
  regista: "Regista",
  mez: "Mezzala",
  mezzala: "Mezzala",
  "mezz ala": "Mezzala",
  tq: "Trequartista",
  trq: "Trequartista",
  coc: "Trequartista",
  trequartista: "Trequartista",
  a: "Attaccante",
  att: "Attaccante",
  fw: "Attaccante",
  attaccante: "Attaccante",
  ad: "Ala destra",
  as: "Ala sinistra",
  ala: "Ala",
  sp: "Seconda punta",
  "seconda punta": "Seconda punta",
  pc: "Attaccante centrale",
  punta: "Attaccante centrale",
  "prima punta": "Attaccante centrale",
  "punta centrale": "Attaccante centrale",
  cf: "Attaccante centrale",
  st: "Attaccante centrale",
};

const POSITION_BY_NORM = new Map(ALL_POSITIONS.map((p) => [norm(p), p]));

/**
 * Positions from a role cell: «DC», «Difensore centrale», «TD/AD» (more than one, the first is the main one).
 * Only positions the line-up functions know (`roleOf` gives a role); unknown words are returned apart.
 */
export function positionsOf(v: string): { positions: string[]; unknown: string[] } {
  const positions: string[] = [];
  const unknown: string[] = [];
  for (const part of v.split(/[/,|+]| - /)) {
    const n = norm(part);
    if (!n) continue;
    const p = POSITION_BY_NORM.get(n) ?? ROLE_WORDS[n];
    if (p && roleOf([p]) && !positions.includes(p)) positions.push(p);
    else if (!p) unknown.push(part.trim());
  }
  return { positions, unknown };
}

// ---- Columns -----------------------------------------------------------------------------------------------------

const share = (cells: string[], ok: (v: string) => boolean) => {
  const filled = cells.filter((c) => c !== "");
  return filled.length ? filled.filter(ok).length / filled.length : 0;
};

/**
 * One field per column (or null), from the header if there is one, otherwise from the values: numbers up to 99,
 * years or dates, feet, roles; the first two remaining text columns are surname and name (the usual order of a
 * roster). A field is given to one column only.
 */
export function guessColumns(table: RosterTable): (RosterField | null)[] {
  const width = table.header?.length ?? table.rows[0]?.length ?? 0;
  const out: (RosterField | null)[] = Array<RosterField | null>(width).fill(null);
  const used = new Set<RosterField>();
  const give = (i: number, f: RosterField) => {
    if (out[i] === null && !used.has(f)) {
      out[i] = f;
      used.add(f);
    }
  };
  if (table.header) {
    table.header.forEach((h, i) => {
      const f = headerField(h);
      if (f) give(i, f);
    });
    // «Nome» alone with a separate surname column is the first name; without one it is the whole name, read as
    // the surname (the field that cannot be empty).
    const nameCol = out.indexOf("firstName");
    if (nameCol >= 0 && !used.has("lastName")) {
      out[nameCol] = "lastName";
      used.delete("firstName");
      used.add("lastName");
    }
    return out;
  }
  const col = (i: number) => table.rows.slice(0, 50).map((r) => r[i] ?? "");
  const tests: [RosterField, (v: string) => boolean][] = [
    ["birthYear", (v) => /\d{4}|\d[/.-]\d/.test(v) && birthYearOf(v) !== null],
    ["number", (v) => numberOf(v) !== null],
    ["foot", (v) => footOf(v) !== null],
    ["role", (v) => positionsOf(v).positions.length > 0],
  ];
  for (const [f, ok] of tests) {
    for (let i = 0; i < width; i++) if (out[i] === null && share(col(i), ok) >= 0.8) give(i, f);
  }
  for (let i = 0; i < width; i++) {
    if (out[i] !== null || share(col(i), (v) => /\p{L}/u.test(v)) < 0.8) continue;
    give(i, used.has("lastName") ? "firstName" : "lastName");
  }
  return out;
}

// ---- Players -----------------------------------------------------------------------------------------------------

export interface RosterRow {
  /** Line of the file (1 = first line, header included), as the coach sees it in a text editor. */
  line: number;
  input: PlayerInput;
  /** Values left out (unknown role, number out of range…), in Italian. */
  notes: string[];
}

export interface RosterPlan {
  create: RosterRow[];
  /** Same surname, name and year as a player already in the roster or earlier in the file: never written. */
  duplicates: { line: number; name: string }[];
  /** Rows that cannot become a player (no surname, value refused by the checks). */
  errors: { line: number; message: string }[];
}

const key = (last: string, first: string | null, year: number | null) =>
  `${norm(last)}|${norm(first ?? "")}|${year ?? ""}`;

/** The players to create from the rows and the chosen columns; the existing roster is never changed. */
export function planRosterImport(
  table: RosterTable,
  columns: readonly (RosterField | null)[],
  existing: readonly Pick<Player, "lastName" | "firstName" | "birthYear">[],
  now = new Date(),
): RosterPlan {
  const t = it.roster;
  const plan: RosterPlan = { create: [], duplicates: [], errors: [] };
  const seen = new Set(existing.map((p) => key(p.lastName, p.firstName, p.birthYear)));
  const at = (row: string[], f: RosterField) => {
    const i = columns.indexOf(f);
    return i >= 0 ? (row[i] ?? "").trim() : "";
  };
  table.rows.forEach((row, idx) => {
    const line = table.lines[idx] ?? idx + 1;
    const notes: string[] = [];
    const lastName = at(row, "lastName");
    const firstName = at(row, "firstName") || null;
    if (!lastName) {
      plan.errors.push({ line, message: t.noLastName });
      return;
    }
    const numText = at(row, "number");
    const number = numText ? numberOf(numText) : null;
    if (numText && number === null) notes.push(t.badNumber(numText));
    const yearText = at(row, "birthYear");
    const birthYear = yearText ? birthYearOf(yearText, now) : null;
    if (yearText && birthYear === null) notes.push(t.badYear(yearText));
    const footText = at(row, "foot");
    const foot = footText ? footOf(footText) : null;
    if (footText && foot === null) notes.push(t.badFoot(footText));
    const { positions, unknown } = positionsOf(at(row, "role"));
    if (unknown.length) notes.push(t.badRole(unknown.join(", ")));
    const input: PlayerInput = { lastName, firstName, number, positions, foot, birthYear };
    const r = playerInput.safeParse(input);
    if (!r.success) {
      plan.errors.push({ line, message: r.error.issues[0]?.message ?? t.noLastName });
      return;
    }
    const k = key(r.data.lastName, r.data.firstName, r.data.birthYear);
    if (seen.has(k)) {
      plan.duplicates.push({ line, name: [r.data.lastName, r.data.firstName].filter(Boolean).join(" ") });
      return;
    }
    seen.add(k);
    plan.create.push({ line, input, notes });
  });
  return plan;
}
