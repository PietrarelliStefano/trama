/** Printable pages: the line-up sheet and the match report. */
import type { CalendarEvent, Team } from "@trama/core-data";
import { playerName } from "@trama/core-data";
import { slotsOf } from "@trama/lineup";
import { mondayOf, type MatchReview } from "@trama/method";
import { useEffect, useState } from "react";
import { it } from "../../../it";
import { core } from "../../../store";
import { matchReport } from "../report";
import { dayLabel, localParts } from "../../../team/dates";
import { loadMatch, type MatchData } from "./data";

const t = it.modules.squad;

export function PrintLineup({ team, eventId }: { team: Team; eventId: string }) {
  const [state, setState] = useState<{ match: CalendarEvent; data: MatchData } | null>(null);
  useEffect(() => {
    void core.listEvents(team.id).then(async (events) => {
      const match = events.find((e) => e.id === eventId);
      if (match) setState({ match, data: await loadMatch(team, match) });
    });
  }, [team, eventId]);
  if (!state) return <p className="muted pad">{it.modules.loading}</p>;
  const { match, data } = state;
  const doc = data.lineup;
  const name = (id: string) => {
    const p = data.players.find((x) => x.id === id) ?? data.guests.find((x) => x.id === id);
    return p ? `${p.number ?? ""} ${playerName(p)}${doc?.captain === id ? ` (${t.captainShort})` : ""}` : "—";
  };
  const slots = doc ? slotsOf(doc.system) : [];
  return (
    <div className="print-page">
      <div className="row between no-print">
        <a href="#/partite">← {t.title}</a>
        <button className="primary" onClick={() => window.print()}>
          {t.printNow}
        </button>
      </div>
      <header className="print-head">
        <div>
          <h1>{t.sheet}</h1>
          <p>
            {team.name} {match.match?.opponent ? `– ${match.match.opponent}` : ""} · {dayLabel(match.startsAt)} ·{" "}
            {localParts(match.startsAt).time}
          </p>
        </div>
        {doc && <span className="md-chip">{doc.system}</span>}
      </header>
      {doc ? (
        <>
          <h2>{t.starters}</h2>
          <ol>
            {doc.slots.map((id, k) => (
              <li key={k}>
                <span className="muted">{t.slots[slots[k] as keyof typeof t.slots] ?? ""}</span> {id ? name(id) : "—"}
              </li>
            ))}
          </ol>
          <h2>{t.bench}</h2>
          <p>{doc.bench.map(name).join(", ") || "—"}</p>
        </>
      ) : (
        <p className="muted">{t.noLineup}</p>
      )}
    </div>
  );
}

/**
 * The match report (23/11): result, who played and how long, goals, assists and cards, the called-up who did
 * not play, and — when Train has it — the coach's «Com'è andata?» of that week. A print page, as the line-up.
 */
export function PrintReport({ team, eventId }: { team: Team; eventId: string }) {
  const [state, setState] = useState<{ match: CalendarEvent; data: MatchData; review: MatchReview | null } | null>(
    null,
  );
  useEffect(() => {
    void core.listEvents(team.id).then(async (events) => {
      const match = events.find((e) => e.id === eventId);
      if (!match) return;
      const monday = mondayOf(localParts(match.startsAt).date);
      const [data, weeks] = await Promise.all([
        loadMatch(team, match),
        core.listTrainWeeks(team.id, monday, monday).catch(() => []),
      ]);
      setState({ match, data, review: weeks[0]?.review ?? null });
    });
  }, [team, eventId]);
  if (!state) return <p className="muted pad">{it.modules.loading}</p>;
  const { match, data, review } = state;
  const report = matchReport({
    players: [...data.players, ...data.guests],
    lineup: data.lineup,
    attendance: data.attendance,
    figures: data.figures,
    called: data.callups.filter((c) => c.response !== "no").map((c) => c.playerId),
  });
  const info = match.match ?? {};
  const score =
    info.goalsFor !== undefined && info.goalsAgainst !== undefined
      ? info.home === false
        ? `${info.goalsAgainst} – ${info.goalsFor}`
        : `${info.goalsFor} – ${info.goalsAgainst}`
      : "– –";
  const [home, away] = info.home === false ? [info.opponent ?? "", team.name] : [team.name, info.opponent ?? ""];
  const r = it.modules.train.review;
  const phases = it.modules.train.model.phases;
  return (
    <div className="print-page match-report">
      <div className="row between no-print">
        <a href="#/partite">← {t.title}</a>
        <button className="primary" onClick={() => window.print()}>
          {t.printNow}
        </button>
      </div>
      <header className="print-head">
        <div>
          <h1>{t.report}</h1>
          <p>
            {dayLabel(match.startsAt)} · {localParts(match.startsAt).time}
            {info.competition ? ` · ${info.competition}` : ""}
            {match.location ? ` · ${match.location}` : ""}
          </p>
        </div>
        {data.lineup && <span className="md-chip">{data.lineup.system}</span>}
      </header>
      <p className="report-score">
        <span>{home}</span> <b>{score}</b> <span>{away}</span>
      </p>
      {report.rows.length ? (
        <table className="list report-table">
          <thead>
            <tr>
              <th />
              <th>{t.player}</th>
              <th />
              <th>{t.minutes}</th>
              <th>{t.goals}</th>
              <th>{t.assists}</th>
              <th>{t.yellow}</th>
              <th>{t.red}</th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((x) => (
              <tr key={x.player.id}>
                <td className="num">{x.player.number ?? ""}</td>
                <td>
                  {playerName(x.player)}
                  {data.lineup?.captain === x.player.id ? ` (${t.captainShort})` : ""}
                </td>
                <td className="muted">{x.started ? t.startedShort : t.subShort}</td>
                <td className="num">{x.minutes ?? "—"}</td>
                <td className="num">{x.goals || ""}</td>
                <td className="num">{x.assists || ""}</td>
                <td className="num">{x.yellow || ""}</td>
                <td className="num">{x.red ? "●" : ""}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td />
              <td>{t.reportPlayed(report.totals.played)}</td>
              <td />
              <td />
              <td className="num">{report.totals.goals || ""}</td>
              <td className="num">{report.totals.assists || ""}</td>
              <td className="num">{report.totals.yellow || ""}</td>
              <td className="num">{report.totals.red || ""}</td>
            </tr>
          </tfoot>
        </table>
      ) : (
        <p className="muted">{t.reportEmpty}</p>
      )}
      {report.unused.length > 0 && (
        <p>
          <b>{t.reportUnused}:</b> {report.unused.map((p) => playerName(p)).join(", ")}
        </p>
      )}
      {review && (
        <section className="stack tight">
          <h2>{r.title}</h2>
          {review.idea && (
            <p>
              <b>{r.ideaWorked}</b> {r.ideaOutcomes[review.idea]}
              {review.ideaNote ? ` — ${review.ideaNote}` : ""}
            </p>
          )}
          {Object.entries(review.phases).some(([, v]) => v?.vote) && (
            <p>
              {Object.entries(review.phases)
                .filter(([, v]) => v?.vote)
                .map(([k, v]) => `${phases[k as keyof typeof phases] ?? k} ${v!.vote}/5`)
                .join(" · ")}
            </p>
          )}
          {review.worked && (
            <p>
              <b>{r.worked}:</b> {review.worked}
            </p>
          )}
          {review.failed && (
            <p>
              <b>{r.failed}:</b> {review.failed}
            </p>
          )}
          {review.goals && (
            <p>
              <b>{r.goals}:</b> {review.goals}
            </p>
          )}
          {review.notes && (
            <p>
              <b>{r.notes}:</b> {review.notes}
            </p>
          )}
        </section>
      )}
    </div>
  );
}

/** Extra players of one match: name and role, called up by definition; they never enter the roster or the minutes. */
