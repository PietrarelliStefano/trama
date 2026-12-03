/**
 * Season statistics (F3, docs/SQUAD_BASE.md §4.3): per player call-ups, appearances, starts, minutes, goals,
 * assists, cards and trainings; who is one yellow away or suspended; the team's points, goals and trend.
 * The numbers come from `core.seasonStats` (the database's `season_stats`); sortable, by competition, printable.
 */
import type { CalendarEvent, Player, Team } from "@trama/core-data";
import { dayOf, playerName, statusOn } from "@trama/core-data";
import { cautioned } from "@trama/lineup";
import { competitionsOf, seasonDates, type PlayerSeason, type SeasonStats } from "@trama/method";
import {
  Bars,
  Button,
  Chip,
  DataTable,
  Field,
  ListRow,
  Notice,
  RowList,
  Section,
  Select,
  Stat,
  StatGrid,
  StatusDot,
  type Column,
} from "@trama/ui";
import { useEffect, useMemo, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";
import { today } from "../../team/dates";

const t = it.modules.squad.stats;

type Sort = keyof typeof t.sorts;
const SORTS = Object.keys(t.sorts) as Sort[];

const dm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);

/** The season of the team («2026/27» → 1/7/2026–30/6/2027), else the one that contains today. */
export function seasonPeriod(team: Pick<Team, "season">, now: string): { from: string; to: string; name: string } {
  const own = seasonDates(team.season);
  if (own) return { from: own.startsOn, to: own.endsOn, name: team.season };
  const y = Number(now.slice(0, 4)) - (now.slice(5) < "07-01" ? 1 : 0);
  return { from: `${y}-07-01`, to: `${y + 1}-06-30`, name: `${y}/${String(y + 1).slice(2)}` };
}

interface Loaded {
  players: Player[];
  events: CalendarEvent[];
  watch: Map<string, string>;
}

export function SeasonStatsPage({ team }: { team: Team }) {
  const now = today();
  const period = seasonPeriod(team, now);
  const to = period.to;
  const [base, setBase] = useState<Loaded | null>(null);
  const [stats, setStats] = useState<SeasonStats | null>(null);
  const [competition, setCompetition] = useState("");
  const [sort, setSort] = useState<Sort>("minutes");
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const [players, events, rule] = await Promise.all([
          core.listPlayers(team.id),
          core.listEvents(team.id),
          core.getDisciplineRule(team.id),
        ]);
        const matches = events.filter((e) => e.kind === "match" && dayOf(e.startsAt) >= period.from);
        const [figures, availability] = await Promise.all([
          core.listMatchPlayers(matches.map((m) => m.id)),
          core.listAvailability(players.map((p) => p.id)),
        ]);
        const dateOf = new Map(matches.map((m) => [m.id, dayOf(m.startsAt)]));
        const watch = new Map<string, string>();
        for (const c of cautioned(
          figures
            .filter((f) => (dateOf.get(f.eventId) ?? "") <= to)
            .map((f) => ({ date: dateOf.get(f.eventId)!, playerId: f.playerId, yellow: f.yellow, red: f.red })),
          rule,
        ))
          watch.set(c.playerId, t.cautioned(c.yellows));
        // Suspended: a suspension not yet served, also one that starts with the next match.
        const matchDays = events.filter((e) => e.kind === "match").map((e) => dayOf(e.startsAt));
        for (const a of availability)
          if (a.status === "suspended" && statusOn([a], a.fromDate > now ? a.fromDate : now, matchDays) === "suspended")
            watch.set(a.playerId, t.suspended);
        if (live) setBase({ players, events, watch });
      } catch (e) {
        if (live) setError((e as Error).message);
      }
    })();
    return () => {
      live = false;
    };
  }, [team.id, period.from, to, now]);

  useEffect(() => {
    let live = true;
    setStats(null);
    core.seasonStats(team.id, period.from, to, competition || null).then(
      (s) => live && setStats(s),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [team.id, period.from, to, competition]);

  const competitions = useMemo(
    () =>
      competitionsOf(
        (base?.events ?? [])
          .filter((e) => dayOf(e.startsAt) >= period.from && dayOf(e.startsAt) <= to)
          .map((e) => ({ kind: e.kind, competition: e.match?.competition ?? null })),
      ),
    [base, period.from, to],
  );

  const byId = new Map((base?.players ?? []).map((p) => [p.id, p]));
  const rows = (stats?.players ?? []).filter((r) => byId.has(r.playerId));
  const name = (r: PlayerSeason) => byId.get(r.playerId)!;
  const sorted = [...rows].sort((a, b) => {
    const byName = name(a).lastName.localeCompare(name(b).lastName, "it");
    if (sort === "name") return byName;
    const k = sort === "pct" ? (r: PlayerSeason) => r.pct ?? -1 : (r: PlayerSeason) => r[sort];
    return k(b) - k(a) || byName;
  });
  const sum = (k: "minutes" | "goals" | "assists" | "yellow" | "red") => rows.reduce((s, r) => s + r[k], 0);

  const columns: Column<PlayerSeason>[] = [
    { key: "number", header: t.cols.number, numeric: true, cell: (r) => name(r).number ?? "" },
    {
      key: "player",
      header: t.cols.player,
      primary: true,
      cell: (r) => (
        <span className="stack tight">
          <b>{playerName(name(r))}</b>
          {base?.watch.get(r.playerId) && <small className="muted">{base.watch.get(r.playerId)}</small>}
        </span>
      ),
    },
    { key: "called", header: t.cols.called, numeric: true, cell: (r) => r.called },
    { key: "played", header: t.cols.played, numeric: true, cell: (r) => r.played },
    { key: "starts", header: t.cols.starts, numeric: true, cell: (r) => r.starts },
    { key: "minutes", header: t.cols.minutes, numeric: true, summary: true, cell: (r) => r.minutes },
    { key: "goals", header: t.cols.goals, numeric: true, cell: (r) => r.goals },
    { key: "assists", header: t.cols.assists, numeric: true, cell: (r) => r.assists },
    { key: "yellow", header: t.cols.yellow, numeric: true, cell: (r) => r.yellow },
    { key: "red", header: t.cols.red, numeric: true, cell: (r) => r.red },
    { key: "pct", header: t.cols.pct, numeric: true, cell: (r) => t.pct(r.pct, r.present, r.trainings) },
  ];

  const team_ = stats?.team;
  // Matches already played without a result (the RPC counts the future ones too).
  const pending = (base?.events ?? []).filter(
    (e) =>
      e.kind === "match" &&
      dayOf(e.startsAt) >= period.from &&
      dayOf(e.startsAt) <= (now < to ? now : to) &&
      (!competition || (e.match?.competition ?? "").trim() === competition) &&
      (e.match?.goalsFor === undefined || e.match?.goalsAgainst === undefined),
  ).length;
  const last = (team_?.results ?? []).slice(-5);
  const watched = [...(base?.watch ?? [])].filter(([id]) => byId.has(id));

  return (
    <div className="stack">
      <p className="muted">{t.period(period.name, dm(period.from), dm(to))}</p>
      <div className="row no-print">
        <Field label={t.competition}>
          <Select value={competition} onChange={(e) => setCompetition(e.target.value)}>
            <option value="">{t.allCompetitions}</option>
            {competitions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t.sort}>
          <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {t.sorts[s]}
              </option>
            ))}
          </Select>
        </Field>
        <Button onClick={() => window.print()}>{t.print}</Button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {!stats || !base ? (
        <p className="muted">{it.modules.loading}</p>
      ) : (
        <>
          <Section title={t.team} label={t.team}>
            {team_ && team_.played > 0 ? (
              <>
                <StatGrid>
                  <Stat value={team_.points} label={t.points} />
                  <Stat value={`${team_.won}-${team_.drawn}-${team_.lost}`} label={t.record} />
                  <Stat value={team_.goalsFor} label={t.goalsFor} />
                  <Stat value={team_.goalsAgainst} label={t.goalsAgainst} />
                </StatGrid>
                {team_.results.length >= 3 && (
                  <div className="stack tight" aria-label={t.trend}>
                    <b>{t.trend}</b>
                    <Bars
                      label={t.trendLabel(team_.results.map((r) => r.total))}
                      max={team_.results.length * 3}
                      bars={team_.results.map((r) => ({ key: r.eventId, value: r.total }))}
                    />
                  </div>
                )}
                <div className="row" aria-label={t.form}>
                  <b>{t.form}</b>
                  {last.map((r) => (
                    <Chip key={r.eventId}>
                      {r.goalsFor > r.goalsAgainst ? t.win : r.goalsFor === r.goalsAgainst ? t.draw : t.loss}{" "}
                      {r.goalsFor}–{r.goalsAgainst} · {dm(r.date)}
                    </Chip>
                  ))}
                </div>
              </>
            ) : (
              <p className="muted">{t.noMatches}</p>
            )}
            {pending > 0 && <p className="muted small">{t.noResult(pending)}</p>}
          </Section>
          <Section title={t.watch} label={t.watch}>
            {!watched.length ? (
              <p className="muted">{t.nobodyToWatch}</p>
            ) : (
              <RowList label={t.watch}>
                {watched.map(([id, why]) => (
                  <ListRow
                    key={id}
                    leading={<StatusDot status={why === t.suspended ? "out" : "warn"} label="" />}
                    title={playerName(byId.get(id)!)}
                    meta={why}
                  />
                ))}
              </RowList>
            )}
          </Section>
          <Section title={t.players} label={t.players}>
            <DataTable
              label={t.players}
              columns={columns}
              rows={sorted}
              rowKey={(r) => r.playerId}
              rowTone={(r) => (base.watch.has(r.playerId) ? "warn" : undefined)}
              details={(r) => playerName(name(r))}
              empty={<p className="muted">{t.empty}</p>}
            />
            {rows.length > 0 && (
              <p className="small">
                {t.totals(sum("minutes"), sum("goals"), sum("assists"), sum("yellow"), sum("red"))}
              </p>
            )}
            <p className="muted small">{t.rules}</p>
          </Section>
        </>
      )}
    </div>
  );
}
