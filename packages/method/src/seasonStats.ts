/**
 * Season statistics of a team (docs/SQUAD_BASE.md §4.3, F3): one row per player of the squad and the team's
 * results, over a period and optionally one competition. The database's `season_stats` gives the same numbers
 * (`supabase/tests/zz_season_stats.sql` and `seasonStats.test.ts` share the fixture and the expected values).
 *
 * Rules, the same on both sides:
 * - matches: events of kind match with the local date inside the period (and the competition, when given);
 * - called up: a call-up with any answer but «no»; played: minutes > 0; starts: in the line-up's slots;
 * - goals, assists, yellow cards (sum) and red cards (count) from the match figures;
 * - trainings: only those with attendance taken, from the player's first attendance (a player who arrives in
 *   the middle of the season is not absent from what came before); present = present or late;
 * - team: only matches with both goals; 3 points a win, 1 a draw; guests of a match are not in the squad, so
 *   they are never counted.
 */

export interface SeasonStatsInput {
  /** "YYYY-MM-DD", inclusive. */
  from: string;
  to: string;
  /** Only the matches of this competition (trimmed, exact); null = all. */
  competition: string | null;
  players: readonly { id: string }[];
  events: readonly {
    id: string;
    kind: string;
    /** Local date "YYYY-MM-DD". */
    date: string;
    competition: string | null;
    goalsFor: number | null;
    goalsAgainst: number | null;
  }[];
  attendance: readonly { eventId: string; playerId: string; status: string; minutes: number | null }[];
  callups: readonly { eventId: string; playerId: string; response: string }[];
  lineups: readonly { eventId: string; slots: readonly string[] }[];
  figures: readonly {
    eventId: string;
    playerId: string;
    goals: number;
    assists: number;
    yellow: number;
    red: boolean;
  }[];
}

export interface PlayerSeason {
  playerId: string;
  called: number;
  played: number;
  starts: number;
  minutes: number;
  goals: number;
  assists: number;
  yellow: number;
  red: number;
  trainings: number;
  present: number;
  /** Percentage of the trainings attended, rounded; null without trainings. */
  pct: number | null;
}

export interface TeamResult {
  eventId: string;
  date: string;
  goalsFor: number;
  goalsAgainst: number;
  /** Points of the season after this match. */
  total: number;
}

export interface TeamSeason {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  /** Matches of the period without a result. */
  noResult: number;
  results: TeamResult[];
}

export interface SeasonStats {
  players: PlayerSeason[];
  team: TeamSeason;
}

const clean = (s: string | null | undefined) => {
  const t = (s ?? "").trim();
  return t ? t : null;
};

export function seasonStats(i: SeasonStatsInput): SeasonStats {
  const inRange = (d: string) => d >= i.from && d <= i.to;
  const wanted = clean(i.competition);
  const matches = i.events
    .filter((e) => e.kind === "match" && inRange(e.date) && (wanted === null || clean(e.competition) === wanted))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const matchIds = new Set(matches.map((m) => m.id));
  const dateOf = new Map(i.events.map((e) => [e.id, e.date]));
  const taken = new Set(i.attendance.map((a) => a.eventId));
  const trainings = i.events.filter((e) => e.kind === "training" && inRange(e.date) && taken.has(e.id));

  const players = i.players.map((p): PlayerSeason => {
    const att = i.attendance.filter((a) => a.playerId === p.id);
    const inMatch = att.filter((a) => matchIds.has(a.eventId) && (a.minutes ?? 0) > 0);
    const figures = i.figures.filter((f) => f.playerId === p.id && matchIds.has(f.eventId));
    const first = att.reduce<string | null>((min, a) => {
      const d = dateOf.get(a.eventId);
      return d !== undefined && (min === null || d < min) ? d : min;
    }, null);
    const own = first === null ? [] : trainings.filter((t) => t.date >= first);
    const present = own.filter((t) =>
      att.some((a) => a.eventId === t.id && (a.status === "present" || a.status === "late")),
    ).length;
    return {
      playerId: p.id,
      called: i.callups.filter((c) => c.playerId === p.id && c.response !== "no" && matchIds.has(c.eventId)).length,
      played: inMatch.length,
      starts: i.lineups.filter((l) => matchIds.has(l.eventId) && l.slots.includes(p.id)).length,
      minutes: inMatch.reduce((s, a) => s + (a.minutes ?? 0), 0),
      goals: figures.reduce((s, f) => s + f.goals, 0),
      assists: figures.reduce((s, f) => s + f.assists, 0),
      yellow: figures.reduce((s, f) => s + f.yellow, 0),
      red: figures.filter((f) => f.red).length,
      trainings: own.length,
      present,
      pct: own.length ? Math.round((present * 100) / own.length) : null,
    };
  });

  const team: TeamSeason = {
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    points: 0,
    noResult: 0,
    results: [],
  };
  for (const m of matches) {
    if (m.goalsFor === null || m.goalsAgainst === null) {
      team.noResult++;
      continue;
    }
    team.played++;
    team.goalsFor += m.goalsFor;
    team.goalsAgainst += m.goalsAgainst;
    if (m.goalsFor > m.goalsAgainst) {
      team.won++;
      team.points += 3;
    } else if (m.goalsFor === m.goalsAgainst) {
      team.drawn++;
      team.points += 1;
    } else team.lost++;
    team.results.push({
      eventId: m.id,
      date: m.date,
      goalsFor: m.goalsFor,
      goalsAgainst: m.goalsAgainst,
      total: team.points,
    });
  }
  return { players, team };
}

/** The competitions of the matches, as written (trimmed), in alphabetical order. */
export function competitionsOf(events: readonly { kind: string; competition: string | null }[]): string[] {
  const set = new Set<string>();
  for (const e of events) {
    const c = e.kind === "match" ? clean(e.competition) : null;
    if (c) set.add(c);
  }
  return [...set].sort((a, b) => a.localeCompare(b, "it"));
}
