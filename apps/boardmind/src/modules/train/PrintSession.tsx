/**
 * Print page of a session for the pitch (block 6): A4, team and day, MD, focus, duration and planned RPE,
 * each exercise with its drawing, texts and coaching points, the teams of the day. Never wellness, loads
 * or notes on players. Opened from the session (`#/settimana/stampa/<event id>`), printed with the browser.
 */
import type { CalendarEvent, Player, Team, TrainSession } from "@mind/core-data";
import { playerName } from "@mind/core-data";
import { readSessionDoc, type Exercise } from "@mind/method";
import { useEffect, useMemo, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";
import { dayLabel, localParts } from "../../team/dates";
import { boardSvg, exerciseBoard, exerciseText, stepsOf } from "./exercises";

const t = it.modules.train;
const s = it.modules.train.sessionEdit;

export function PrintSession({ team, eventId }: { team: Team; eventId: string }) {
  const [data, setData] = useState<{ event: CalendarEvent; session: TrainSession | null; players: Player[] } | null>(
    null,
  );
  const [error, setError] = useState("");
  useEffect(() => {
    void (async () => {
      const events = await core.listEvents(team.id);
      const event = events.find((e) => e.id === eventId);
      if (!event) throw new Error(s.notFound);
      const [sessions, players] = await Promise.all([core.listSessions([eventId]), core.listPlayers(team.id)]);
      setData({ event, session: sessions[0] ?? null, players });
    })().catch((e: Error) => setError(e.message));
  }, [team.id, eventId]);
  const doc = readSessionDoc(data?.session?.doc);
  const drawings = useMemo(() => {
    const out = new Map<Exercise, string | null>();
    for (const g of doc?.groups ?? [])
      for (const e of g.items) {
        const b = exerciseBoard(e);
        out.set(e, b ? boardSvg(b, e.name) : null);
      }
    return out;
  }, [doc]);
  if (error) return <p className="error pad">{error}</p>;
  if (!data) return <p className="muted pad">{it.modules.loading}</p>;
  const { event, session, players } = data;
  const name = (id: string) => {
    const p = players.find((x) => x.id === id);
    return p ? playerName(p) : "—";
  };
  const main = doc?.groups[0];
  const total = (main?.items ?? []).reduce((a, e) => a + (e.minutes || 0), 0);
  return (
    <div className="print-page">
      <div className="row between no-print">
        <a href="#/settimana">← {t.title}</a>
        <button className="primary" onClick={() => window.print()}>
          {s.printNow}
        </button>
      </div>
      <header className="print-head">
        <div>
          <h1>{event.title ?? t.session}</h1>
          <p>
            {team.name} · {dayLabel(event.startsAt)} · {localParts(event.startsAt).time}
            {event.location ? ` · ${event.location}` : ""}
          </p>
        </div>
        <div className="print-facts">
          {session?.md && <span className="md-chip">{session.md}</span>}
          <span>{t.minutes(event.durationMin ?? total)}</span>
          {session?.plannedRpe && (
            <span>
              {t.plannedRpe} {session.plannedRpe}
            </span>
          )}
        </div>
      </header>
      {session?.focus && (
        <p>
          <b>{t.focus}:</b> {session.focus}
        </p>
      )}
      {(doc?.groups ?? []).map((g) => (
        <section key={g.id} className="print-group">
          {(doc?.groups.length ?? 0) > 1 && (
            <h2 className="print-group-head">
              {g.name}
              {Array.isArray(g.playerIds) && g.playerIds.length > 0 && (
                <span className="muted small"> · {g.playerIds.map(name).join(", ")}</span>
              )}
            </h2>
          )}
          {g.items.map((e, k) => (
            <article key={e.id ?? k} className={`print-exercise${drawings.get(e) ? "" : " text-only"}`}>
              {drawings.get(e) && (
                <div className="print-drawing" dangerouslySetInnerHTML={{ __html: drawings.get(e)! }} />
              )}
              <div className="stack tight">
                <h2>
                  {k + 1}. {e.name}
                </h2>
                <p className="muted">
                  {t.phases[e.phase as keyof typeof t.phases] ?? e.phase} · {t.minutes(e.minutes)}
                  {e.space ? ` · ${e.space}` : ""}
                  {e.players ? ` · ${e.players}` : ""}
                </p>
                {e.principle && (
                  <p>
                    <b>{s.principle}:</b> {e.principle}
                  </p>
                )}
                {e.description && <p>{e.description}</p>}
                {e.coaching && (
                  <p>
                    <b>{s.coaching}:</b> {e.coaching}
                  </p>
                )}
                {(
                  [
                    ["constraints", s.constraints],
                    ["setup", s.setup],
                    ["conditional", s.conditional],
                  ] as const
                ).map(([key, label]) =>
                  exerciseText(e[key]) ? (
                    <p key={key}>
                      <b>{label}:</b> {exerciseText(e[key])}
                    </p>
                  ) : null,
                )}
                {stepsOf(e).length > 0 && (
                  <ol className="print-steps">
                    {stepsOf(e).map((st, i) => (
                      <li key={i}>
                        <b>{st.title || s.steps}</b>
                        {st.players ? ` · ${st.players}` : ""}
                        {st.description ? ` — ${st.description}` : ""}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </article>
          ))}
        </section>
      ))}
      {doc?.teams && (
        <section className="print-teams">
          <h2>{s.teams}</h2>
          <div className="teams">
            {doc.teams.map((tm, k) => (
              <div key={k} className="team-box">
                <h4>{s.teamName(k)}</h4>
                <p className="small">
                  <b>A</b> {tm.sub.A.map(name).join(", ")}
                </p>
                <p className="small">
                  <b>B</b> {tm.sub.B.map(name).join(", ")}
                </p>
                {tm.goalkeepers.length > 0 && (
                  <p className="small">
                    <b>{s.goalkeepers}</b> {tm.goalkeepers.map(name).join(", ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
      {doc?.notes && (
        <p>
          <b>{s.notes}:</b> {doc.notes}
        </p>
      )}
    </div>
  );
}
