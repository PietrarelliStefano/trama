/**
 * The match report (Trama Squad, 23/11): who played and how long, goals, assists and cards, from the line-up,
 * the minutes on the attendance and the match figures. Pure: the page and its print use it.
 */
import type { Attendance, LineupDoc, MatchPlayer, Player } from "@trama/core-data";

export interface ReportRow {
  player: Player;
  /** In the starting line-up. */
  started: boolean;
  minutes: number | null;
  goals: number;
  assists: number;
  yellow: number;
  red: boolean;
}

export interface MatchReport {
  rows: ReportRow[];
  /** Called up or on the bench but did not play. */
  unused: Player[];
  totals: { goals: number; assists: number; yellow: number; red: number; played: number };
}

/**
 * Starters first (in the order of the line-up), then who came on by minutes played, then the others in the
 * squad who have a figure; the called-up who did not play are listed apart.
 */
export function matchReport(input: {
  players: readonly Player[];
  lineup: LineupDoc | null;
  attendance: readonly Attendance[];
  figures: readonly MatchPlayer[];
  called: readonly string[];
}): MatchReport {
  const { players, lineup, attendance, figures } = input;
  const byId = new Map(players.map((p) => [p.id, p]));
  const starters = (lineup?.slots ?? []).filter((id) => id && byId.has(id));
  const minutesOf = (id: string) => attendance.find((a) => a.playerId === id)?.minutes ?? null;
  const figureOf = (id: string) => figures.find((f) => f.playerId === id);
  const played = new Set<string>(starters);
  for (const a of attendance) if ((a.minutes ?? 0) > 0) played.add(a.playerId);
  for (const f of figures) if (f.goals || f.assists || f.yellow || f.red) played.add(f.playerId);
  const row = (id: string): ReportRow | null => {
    const player = byId.get(id);
    if (!player) return null;
    const f = figureOf(id);
    return {
      player,
      started: starters.includes(id),
      minutes: minutesOf(id),
      goals: f?.goals ?? 0,
      assists: f?.assists ?? 0,
      yellow: f?.yellow ?? 0,
      red: f?.red ?? false,
    };
  };
  const subs = [...played]
    .filter((id) => !starters.includes(id))
    .sort((a, b) => (minutesOf(b) ?? 0) - (minutesOf(a) ?? 0));
  const rows = [...starters, ...subs].map(row).filter((r): r is ReportRow => !!r);
  const unused = [...new Set([...input.called, ...(lineup?.bench ?? [])])]
    .filter((id) => !played.has(id))
    .map((id) => byId.get(id))
    .filter((p): p is Player => !!p);
  return {
    rows,
    unused,
    totals: {
      goals: rows.reduce((t, r) => t + r.goals, 0),
      assists: rows.reduce((t, r) => t + r.assists, 0),
      yellow: rows.reduce((t, r) => t + r.yellow, 0),
      red: rows.filter((r) => r.red).length,
      played: rows.length,
    },
  };
}
