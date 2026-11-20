/**
 * Roles, positions and what a system of play needs (TrainMind classic app.js: CAT_OF, needsOf,
 * catsOf, coverage, slotsOf). Same results as TrainMind on fixtures/classic-golden.json.
 */

/** Broad role of a player (TrainMind: POR, DIF, CEN, ATT). */
export type Role = "GK" | "DEF" | "MID" | "FWD";
export type Foot = "right" | "left" | "both";

/** Categories of position a system needs: centre-back, full-back, wing-back, holding, mezzala, number 10, winger, striker. */
export type Category = "DC" | "TER" | "QUI" | "MED" | "MEZ" | "TRQ" | "EST" | "PUN";
/** A place in a line-up: the goalkeeper or a category. */
export type Slot = "P" | Category;

export interface LineupPlayer {
  id: string;
  role: Role | null;
  /** Positions by preference: the first is the main one, the second an alternative (TrainMind's pos1, pos2). */
  positions: readonly string[];
  foot: Foot | null;
}

/**
 * Positions (as TrainMind names them, saved in the squad) → categories they can cover, the first
 * one fully and the others at 70 %.
 */
export const POSITION_CATEGORIES: Record<string, readonly Category[]> = {
  "Difensore centrale": ["DC"],
  "Braccetto (difesa a 3)": ["DC", "TER"],
  Terzino: ["TER", "QUI"],
  "Terzino destro": ["TER", "QUI"],
  "Terzino sinistro": ["TER", "QUI"],
  "Quinto (tutta fascia)": ["QUI", "TER", "EST"],
  Mediano: ["MED", "MEZ"],
  Regista: ["MED", "MEZ"],
  "Mezz'ala/esterno": ["MEZ", "QUI", "EST"],
  Mezzala: ["MEZ", "TRQ"],
  Trequartista: ["TRQ", "MEZ", "EST"],
  Ala: ["EST", "PUN"],
  "Ala destra": ["EST", "QUI"],
  "Ala sinistra": ["EST", "QUI"],
  "Seconda punta": ["PUN", "TRQ"],
  "Attaccante centrale": ["PUN"],
};

/** Without a position, the broad role gives the categories (weights 0.8 and 0.5). */
const ROLE_FALLBACK: Partial<Record<Role, readonly Category[]>> = {
  DEF: ["DC", "TER"],
  MID: ["MED", "MEZ"],
  FWD: ["PUN", "EST"],
};

export type Need = Partial<Record<Category, number>>;
export type Weights = Partial<Record<Category, number>>;

/**
 * How well a player covers each category (0–1): the main position fully (its other categories at
 * 0.7), the second position at 0.6; the best weight wins.
 */
export function categoriesOf(p: Pick<LineupPlayer, "role" | "positions">): Weights {
  const w: Weights = {};
  const put = (pos: string, f: number) =>
    (POSITION_CATEGORIES[pos] ?? []).forEach((c, i) => {
      const v = f * (i === 0 ? 1 : 0.7);
      if (!((w[c] ?? -1) >= v)) w[c] = v;
    });
  const [first, second] = p.positions;
  if (first) put(first, 1);
  if (second) put(second, 0.6);
  if (!first)
    (ROLE_FALLBACK[p.role as Role] ?? []).forEach((c, i) => {
      w[c] = Math.max(w[c] ?? 0, i ? 0.5 : 0.8);
    });
  return w;
}

/**
 * Categories a system needs (outfield only), e.g. 1-4-3-3 → 2 DC, 2 TER, 1 MED, 2 MEZ, 2 EST, 1 PUN.
 * Null unless the lines add up to ten.
 */
export function needsOf(system: string): Need | null {
  const n = String(system)
    .replace(/^1-/, "")
    .split("-")
    .map(Number)
    .filter((x) => x > 0);
  if (n.reduce((a, b) => a + b, 0) !== 10) return null;
  const need: Need = {};
  const add = (k: Category, v: number) => {
    if (v > 0) need[k] = (need[k] ?? 0) + v;
  };
  const def = n[0]!;
  const att = n[n.length - 1]!;
  const mid = n.slice(1, -1);
  if (def === 3) add("DC", 3);
  else if (def === 4) {
    add("DC", 2);
    add("TER", 2);
  } else if (def === 5) {
    add("DC", 3);
    add("QUI", 2);
  } else add("DC", def);
  if (att === 1) add("PUN", 1);
  else if (att === 2) add("PUN", 2);
  else {
    add("PUN", 1);
    add("EST", att - 1);
  }
  if (mid.length === 1) {
    const m = mid[0]!;
    if (def === 3 && m === 5) {
      add("QUI", 2);
      add("MED", 1);
      add("MEZ", 2);
    } else if (m === 3) {
      add("MED", 1);
      add("MEZ", 2);
    } else if (m === 4) {
      add("MED", 2);
      add("EST", 2);
    } else if (m === 5) {
      add("MED", 1);
      add("MEZ", 2);
      add("EST", 2);
    } else add("MEZ", m);
  } else {
    const [a, ...rest] = mid as [number, ...number[]];
    add("MED", Math.min(a, 2));
    add("MEZ", Math.max(0, a - 2));
    for (const m of rest) {
      if (m === 3) {
        add("EST", 2);
        add("TRQ", 1);
      } else if (m === 1) add("TRQ", 1);
      else if (m === 2) add("EST", 2);
      else add("MEZ", m);
    }
  }
  return need;
}

/** Total outfield places of a need. */
export const needTotal = (need: Need) => Object.values(need).reduce((a, b) => a + (b ?? 0), 0);

/** The eleven places of a system, goalkeeper first (an unknown system counts as 1-4-3-3). */
export function slotsOf(system: string): Slot[] {
  const need = needsOf(system) ?? needsOf("1-4-3-3")!;
  const order: Category[] = ["DC", "TER", "QUI", "MED", "MEZ", "TRQ", "EST", "PUN"];
  const out: Slot[] = ["P"];
  for (const c of order) for (let i = 0; i < (need[c] ?? 0); i++) out.push(c);
  return out;
}

/**
 * How well a group covers a system: places filled from the scarcest category, each by the best
 * player left (at least 0.4). `score` = mean weight over the places, `missing` = places left empty.
 */
export function coverage(players: readonly LineupPlayer[], need: Need): { score: number; missing: Category[] } {
  const used = new Set<string>();
  let got = 0;
  let total = 0;
  const missing: Category[] = [];
  const weights = new Map(players.map((p) => [p.id, categoriesOf(p)]));
  const slots: Category[] = [];
  for (const [c, n] of Object.entries(need) as Array<[Category, number]>) for (let i = 0; i < n; i++) slots.push(c);
  const able = (c: Category) => players.filter((p) => weights.get(p.id)![c]).length;
  slots.sort((a, b) => able(a) - able(b));
  for (const c of slots) {
    total++;
    let best: LineupPlayer | null = null;
    let bw = 0;
    for (const p of players) {
      if (used.has(p.id)) continue;
      const w = weights.get(p.id)![c] ?? 0;
      if (w > bw) {
        bw = w;
        best = p;
      }
    }
    if (best && bw >= 0.4) {
      used.add(best.id);
      got += bw;
    } else missing.push(c);
  }
  return { score: total ? got / total : 1, missing };
}

/** Broad positions, for players without a precise one (same words as TrainMind's roles). */
export const GENERIC_POSITIONS: Record<string, Role> = {
  Portiere: "GK",
  Difensore: "DEF",
  Centrocampista: "MID",
  Attaccante: "FWD",
};

/** Broad role of each precise position (TrainMind keeps both; the core keeps only the positions). */
const POSITION_ROLE: Record<string, Role> = {
  "Difensore centrale": "DEF",
  "Braccetto (difesa a 3)": "DEF",
  Terzino: "DEF",
  "Terzino destro": "DEF",
  "Terzino sinistro": "DEF",
  "Quinto (tutta fascia)": "DEF",
  Mediano: "MID",
  Regista: "MID",
  "Mezz'ala/esterno": "MID",
  Mezzala: "MID",
  Trequartista: "MID",
  Ala: "FWD",
  "Ala destra": "FWD",
  "Ala sinistra": "FWD",
  "Seconda punta": "FWD",
  "Attaccante centrale": "FWD",
};

/** Every position a player can be given, broad ones first. */
export const ALL_POSITIONS: readonly string[] = [...Object.keys(GENERIC_POSITIONS), ...Object.keys(POSITION_ROLE)];

/** Role from the main position (broad or precise); null if unknown. */
export function roleOf(positions: readonly string[]): Role | null {
  const first = positions[0];
  if (!first) return null;
  return GENERIC_POSITIONS[first] ?? POSITION_ROLE[first] ?? null;
}

/**
 * A core player as the line-up functions see them: role from the main position; broad positions
 * are left out so that the role gives the categories (as TrainMind does without a position).
 */
export function lineupPlayer(p: { id: string; positions: readonly string[]; foot: Foot | null }): LineupPlayer {
  return {
    id: p.id,
    role: roleOf(p.positions),
    positions: p.positions.filter((x) => !(x in GENERIC_POSITIONS)),
    foot: p.foot,
  };
}
