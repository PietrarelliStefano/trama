/**
 * Numbers of an exercise read from its text (TrainMind classic app.js: parseTeams, expectedCounts):
 * «4c4 + 2 jolly su 2 campi» → teams of 4, 4, 4, 4 and 4 jollies. Used to split the session teams
 * and to check that a drawing has as many players as the text says. Same results as TrainMind.
 */

export interface TeamSizes {
  /** Players per team (2 = one game, 4 = two games side by side…). */
  sizes: number[];
  /** Jollies (free players). */
  jollies: number;
  /** Players waiting to rotate in. */
  rotating: number;
}

function parse(text: string): TeamSizes {
  const g = String(text || "").toLowerCase();
  const out: TeamSizes = { sizes: [], jollies: 0, rotating: 0 };
  const pp = [...g.matchAll(/(\d+)\s*(?:giocatori\s*)?(?:di movimento\s*)?\+\s*p\b/g)]
    .map((m) => +m[1]!)
    .filter((n) => n > 0 && n <= 11);
  let x: { 0: string; 1: string | number; 2: string | number; index: number } | null = null;
  const vs = g.match(/(\d+)\s*(?:\+\s*p\s*)?(?:c(?=\s*\d)|contro|vs)\s*(?:[a-zà]+\s+)?(?:p\s*\+\s*)?(\d+)/);
  if (vs) x = { 0: vs[0], 1: vs[1]!, 2: vs[2]!, index: vs.index! };
  if (pp.length >= 2 && !(x && x.index < g.indexOf(String(pp[0]))))
    x = { 0: "", 1: pp[0]!, 2: pp[1]!, index: g.length };
  if (x) {
    out.sizes = [+x[1], +x[2]];
    const rest = g.slice(x.index + x[0].length);
    const jm = rest.match(/^\s*\+\s*(\d+)(?!\s*p)/);
    if (jm) out.jollies = +jm[1]!;
  }
  const sq = g.match(/(\d+)\s*squadre\s*(?:fisse\s*)?da\s*(\d+)/);
  if (sq) {
    const n = Math.min(6, +sq[1]!);
    const m = +sq[2]!;
    if (x && /attesa|riposo|fuori/.test(g)) out.sizes = [...out.sizes, ...Array<number>(n).fill(m)];
    else out.sizes = Array<number>(n).fill(m);
  }
  const two = /(2|due)\s*(campi|griglie|quadrati)|in parallelo/.test(g);
  if (two && out.sizes.length === 2) {
    out.sizes = [...out.sizes, ...out.sizes];
    out.jollies *= 2;
  }
  const jj = g.match(/(\d+)\s*jolly/);
  if (jj) out.jollies = Math.max(out.jollies, +jj[1]!);
  const rr = g.match(/(\d+)\s*in rotazione/);
  if (rr) out.rotating = +rr[1]!;
  return out;
}

/** Team sizes from the «players» text of an exercise, or from its description when that says nothing. */
export function parseTeams(exercise: { players?: string; description?: string }): TeamSizes {
  const a = parse(exercise.players ?? "");
  return a.sizes.length ? a : parse(exercise.description ?? "");
}

/** How many dots a drawing should have: teams A and B, jollies J, goalkeepers P (only those the text states). */
export function expectedCounts(players: string): Partial<Record<"A" | "B" | "J" | "P", number>> {
  const g = String(players || "");
  const t = parseTeams({ players: g });
  const out: Partial<Record<"A" | "B" | "J" | "P", number>> = {};
  if (t.sizes.length === 2) {
    out.A = t.sizes[0]!;
    out.B = t.sizes[1]!;
  }
  const lg = g.toLowerCase();
  if (/jolly|\+\s*\d+(?!\s*p)/.test(lg) && out.A !== undefined) out.J = t.jollies;
  const pm = lg.match(/(\d+)\s*portier/);
  if (pm) out.P = +pm[1]!;
  else {
    const k = (lg.match(/\+\s*p\b|\bp\s*\+/g) ?? []).length;
    if (k) out.P = k;
    else if (/(un|1)\s*portiere/.test(lg)) out.P = 1;
  }
  return out;
}

/**
 * Attendance of a player over the sessions done whose attendance was taken (TrainMind's attendance):
 * percentage rounded, present, total; null when no attendance was taken yet.
 */
export function attendanceRate(
  sessions: readonly { done: boolean; present: readonly string[] | null }[],
  playerId: string,
): { pct: number; present: number; total: number } | null {
  let total = 0;
  let present = 0;
  for (const s of sessions)
    if (Array.isArray(s.present) && s.done) {
      total++;
      if (s.present.includes(playerId)) present++;
    }
  return total ? { pct: Math.round((present / total) * 100), present, total } : null;
}
