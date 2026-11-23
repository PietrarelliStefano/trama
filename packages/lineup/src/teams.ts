/**
 * Balanced session teams, proposed line-up and starters against reserves (TrainMind classic app.js:
 * balanceCost, optimize, sessionSystems, proposeSessionTeams, proposeFormation, isMatchEve,
 * proposeTitolari). Same results as TrainMind on fixtures/classic-golden.json when given the same
 * random sequence: `random` replaces Math.random, so tests and previews are repeatable.
 */
import { categoriesOf, coverage, needsOf, needTotal, slotsOf, type LineupPlayer, type Slot } from "./positions";

export type Random = () => number;

const OUTFIELD_ROLES = ["DEF", "MID", "FWD"] as const;
const isLeft = (p: LineupPlayer) => p.foot === "left" || p.foot === "both";
const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs);

/**
 * How unbalanced a split is (lower is better): sizes (×50), roles (×6), left-footed players (a group
 * without one ×30 when there are enough, spread ×3), and with `withSystems` how badly each group
 * covers each system (places missing beyond those the group is too small for ×25, weak cover ×20).
 */
export function balanceCost(
  groups: readonly (readonly LineupPlayer[])[],
  systems: readonly string[],
  withSystems: boolean,
): number {
  let c = spread(groups.map((g) => g.length)) * 50;
  for (const r of OUTFIELD_ROLES) c += spread(groups.map((g) => g.filter((p) => p.role === r).length)) * 6;
  const lefts = groups.map((g) => g.filter(isLeft).length);
  const totalLeft = lefts.reduce((a, b) => a + b, 0);
  if (totalLeft >= groups.length) c += lefts.filter((x) => x === 0).length * 30;
  c += spread(lefts) * 3;
  if (withSystems)
    for (const sy of systems) {
      const need = needsOf(sy);
      if (!need) continue;
      const tot = needTotal(need);
      for (const g of groups) {
        const cv = coverage(g, need);
        const excess = Math.max(0, cv.missing.length - Math.max(0, tot - g.length));
        c += excess * 25 + (1 - cv.score) * 20;
      }
    }
  return c;
}

/**
 * Splits players into `k` balanced groups: 12 random starts (roles dealt in snake order), each
 * improved by swapping pairs while the cost drops; the best is kept. Null without players.
 */
export function optimize(
  players: readonly LineupPlayer[],
  k: number,
  systems: readonly string[],
  withSystems: boolean,
  random: Random,
): LineupPlayer[][] | null {
  let best: LineupPlayer[][] | null = null;
  let bestCost = 1e9;
  const order: Record<string, number> = { DEF: 0, MID: 1, FWD: 2 };
  for (let rep = 0; rep < 12; rep++) {
    const pool = players
      .slice()
      .sort(() => random() - 0.5)
      .sort((a, b) => (order[a.role ?? ""] ?? 3) - (order[b.role ?? ""] ?? 3));
    const g: LineupPlayer[][] = Array.from({ length: k }, () => []);
    pool.forEach((p, i) => {
      const r = Math.floor(i / k);
      const j = r % 2 ? k - 1 - (i % k) : i % k;
      g[j]!.push(p);
    });
    let cost = balanceCost(g, systems, withSystems);
    let improved = true;
    let it = 0;
    while (improved && it < 60) {
      improved = false;
      it++;
      for (let a = 0; a < k; a++)
        for (let b = a + 1; b < k; b++)
          for (let i = 0; i < g[a]!.length; i++)
            for (let j = 0; j < g[b]!.length; j++) {
              const pa = g[a]![i]!;
              const pb = g[b]![j]!;
              if (pa.role === pb.role && pa.foot === pb.foot && (pa.positions[0] ?? "") === (pb.positions[0] ?? ""))
                continue;
              g[a]![i] = pb;
              g[b]![j] = pa;
              const nc = balanceCost(g, systems, withSystems);
              if (nc < cost - 1e-9) {
                cost = nc;
                improved = true;
              } else {
                g[a]![i] = pa;
                g[b]![j] = pb;
              }
            }
    }
    if (cost < bestCost) {
      bestCost = cost;
      best = g.map((x) => x.slice());
    }
  }
  return best;
}

/** "4-3-3" → "1-4-3-3"; null unless it is a system of ten outfield players. */
const asSystem = (x: string | null | undefined): string | null =>
  x && needsOf(x) ? (x.startsWith("1-") ? x : `1-${x}`) : null;

/**
 * Systems a session works on (at most 3): the match system of the week, then those written in the
 * exercises (name, players, description, system), otherwise the team's systems.
 */
export function sessionSystems(input: {
  matchSystem?: string | null;
  exerciseTexts: readonly string[];
  teamSystems?: readonly string[];
}): string[] {
  const set = new Set<string>();
  const add = (x: string | null | undefined) => {
    const s = asSystem(x);
    if (s) set.add(s);
  };
  add(input.matchSystem);
  for (const t of input.exerciseTexts)
    for (const m of t.match(/\b1?-?\d-\d-\d(?:-\d)?\b/g) ?? []) add(m.replace(/^-/, ""));
  if (!set.size) for (const s of input.teamSystems ?? []) add(s);
  return [...set].slice(0, 3);
}

export interface SplitTeam {
  /** Outfield players. */
  ids: string[];
  /** Two sub-groups for drills on two pitches. */
  sub: { A: string[]; B: string[] };
  goalkeepers: string[];
}

/**
 * The teams of a session: outfield players (in squad order) in `k` groups balanced for roles, foot
 * and the session's systems, each split again in A and B; goalkeepers dealt in turn.
 */
export function proposeSessionTeams(
  present: readonly LineupPlayer[],
  k: number,
  systems: readonly string[],
  random: Random,
): SplitTeam[] {
  const gks = present.filter((p) => p.role === "GK");
  const outfield = present.filter((p) => p.role !== "GK");
  const groups = optimize(outfield, k, systems, true, random) ?? [];
  const teams = groups.map((g) => {
    const sub = optimize(g, 2, systems, false, random) ?? [g, []];
    return {
      ids: g.map((p) => p.id),
      sub: { A: sub[0]!.map((p) => p.id), B: (sub[1] ?? []).map((p) => p.id) },
      goalkeepers: [] as string[],
    };
  });
  gks.forEach((p, i) => teams[i % teams.length]?.goalkeepers.push(p.id));
  return teams;
}

/** How a player arrives at the match: readiness of the day, trainings of the week, a limit (acciaccato, rientro). */
export interface PlayerCondition {
  readiness?: "red" | "yellow" | "green" | "grey" | null;
  /** Trainings of the week before the match: present, held. */
  trained?: readonly [number, number];
  limited?: boolean;
}

export type ConditionReason =
  | { kind: "readiness"; color: "red" | "yellow" }
  | { kind: "trained"; present: number; total: number }
  | { kind: "limited" };

/**
 * How much the condition counts in the choice (1 = fully fit): red readiness 0.25, yellow 0.75, a limit 0.7,
 * trainings 0.5 + 0.5 × share attended; multiplied, never below 0.05. With the reasons, for the coach.
 */
export function conditionFactor(c: PlayerCondition): { factor: number; reasons: ConditionReason[] } {
  let factor = 1;
  const reasons: ConditionReason[] = [];
  if (c.readiness === "red" || c.readiness === "yellow") {
    factor *= c.readiness === "red" ? 0.25 : 0.75;
    reasons.push({ kind: "readiness", color: c.readiness });
  }
  if (c.limited) {
    factor *= 0.7;
    reasons.push({ kind: "limited" });
  }
  const [present, total] = c.trained ?? [0, 0];
  if (total > 0 && present < total) {
    factor *= 0.5 + (0.5 * present) / total;
    reasons.push({ kind: "trained", present, total });
  }
  return { factor: Math.max(0.05, Math.round(factor * 100) / 100), reasons };
}

/**
 * A line-up for `system` from the available players: the first goalkeeper in goal, then each place
 * (scarcest category first) to the best player left. Ids by place (see `slotsOf`), "" if empty.
 * `factors` (from `conditionFactor`, 1 when missing) weigh each player's fit for a place by how they arrive.
 */
export function proposeFormation(
  system: string,
  available: readonly LineupPlayer[],
  factors?: ReadonlyMap<string, number>,
): string[] {
  const slots: Slot[] = slotsOf(system);
  const res: string[] = Array(slots.length).fill("");
  const used = new Set<string>();
  const weights = new Map(available.map((p) => [p.id, categoriesOf(p)]));
  const f = (id: string) => factors?.get(id) ?? 1;
  const gk = [...available].filter((p) => p.role === "GK").sort((a, b) => f(b.id) - f(a.id))[0];
  if (gk) {
    res[0] = gk.id;
    used.add(gk.id);
  }
  const able = (s: Slot) => available.filter((p) => (weights.get(p.id) as Record<string, number>)[s]).length;
  const order = slots
    .map((_, i) => i)
    .filter((i) => i > 0)
    .sort((a, b) => able(slots[a]!) - able(slots[b]!));
  for (const i of order) {
    let best: LineupPlayer | null = null;
    let bw = 0;
    for (const p of available) {
      if (used.has(p.id) || p.role === "GK") continue;
      const w = ((weights.get(p.id) as Record<string, number>)[slots[i]!] ?? 0) * f(p.id);
      if (w > bw) {
        bw = w;
        best = p;
      }
    }
    if (best) {
      res[i] = best.id;
      used.add(best.id);
    }
  }
  return res;
}

/** True if `day` is the last training day before the match (starters against reserves). */
export function isMatchEve(day: number, sessionDays: readonly number[], matchDay: number | null | undefined): boolean {
  if (matchDay === null || matchDay === undefined) return false;
  const before = sessionDays.filter((d) => d < matchDay);
  return before.length > 0 && day === Math.max(...before);
}

export interface StartersSplit {
  /** Systems of the starters and of the opponent the reserves imitate. */
  systems: string[];
  starters: SplitTeam;
  reserves: SplitTeam;
}

/**
 * Eve of the match: the present starters of the saved line-up against the present reserves, each
 * split in A and B (balanced by roles and foot only).
 */
export function proposeStarters(input: {
  formation: { system: string; slots: readonly string[] };
  opponentSystem?: string | null;
  present: readonly string[];
  players: readonly LineupPlayer[];
  random: Random;
}): StartersSplit {
  const { formation, present, players, random } = input;
  const byId = (id: string) => players.find((p) => p.id === id);
  const starters = formation.slots.filter(Boolean).filter((id) => present.includes(id));
  const out = (ids: string[]) => ids.filter((id) => byId(id) && byId(id)!.role !== "GK");
  const gk = (ids: string[]) => ids.filter((id) => byId(id) && byId(id)!.role === "GK");
  const reserves = present.filter((id) => !starters.includes(id));
  const split = (ids: string[]) => {
    const g = optimize(
      ids.map(byId).filter((p): p is LineupPlayer => !!p),
      2,
      [],
      false,
      random,
    ) ?? [[], []];
    return { A: g[0]!.map((p) => p.id), B: (g[1] ?? []).map((p) => p.id) };
  };
  const systems = [formation.system, input.opponentSystem].filter((x): x is string => !!x && !!needsOf(x));
  const startersOut = out(starters);
  const reservesOut = out(reserves);
  return {
    systems,
    starters: { ids: startersOut, sub: split(startersOut), goalkeepers: gk(starters) },
    reserves: { ids: reservesOut, sub: split(reservesOut), goalkeepers: gk(reserves) },
  };
}
