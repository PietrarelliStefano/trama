/**
 * Trama Squad base (docs/SQUAD_BASE.md): the team's matches; for each one the call-up with the response,
 * the line-up (proposed by `proposeFormation`), the result with minutes, goals and cards, and the
 * suspensions due from the cards (`suspensionsDue`), registered as availability. Shown with a squad right.
 * Plan 2.0 (T8): one file per step in `match/`, the four steps at the top (MatchSteps), league table and
 * suspensions on one page.
 */
import { MatchSteps } from "@trama/ui";
import type { CalendarEvent } from "@trama/core-data";
import { useCallback, useEffect, useState } from "react";
import { it } from "../../it";
import { useEntitlement } from "../../rights";
import { core } from "../../store";
import { SuiteNav } from "../../SuiteNav";
import { MatchPlanTab } from "./MatchPlan";
import { Standings } from "./Standings";
import { Callups } from "./match/Callups";
import { countdown, loadMatch, STEPS, stepState, type MatchData, type Tab } from "./match/data";
import { Lineup } from "./match/Lineup";
import { PrintLineup, PrintReport } from "./match/Print";
import { Result } from "./match/Result";
import { Suspensions } from "./match/Suspensions";
import { dayLabel, localParts, today } from "../../team/dates";
import { readMatchHref } from "../../links";
import { useTeam } from "../../team/team";

const t = it.modules.squad;

export default function SquadPage() {
  const { team, loading } = useTeam();
  const right = useEntitlement("squad");
  const canEdit = right.active;
  const [matches, setMatches] = useState<CalendarEvent[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("callup");
  const [data, setData] = useState<MatchData | null>(null);
  const [past, setPast] = useState(false);
  const [closed, setClosed] = useState(false);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  // Tabs of Squad in the suite bar: matches, league table, suspensions.
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const sub = /^#\/partite\/(classifica|squalifiche)/.exec(hash)?.[1] ?? null;
  // A link to one match on one step (`#/partite/partita/<id>/<step>`, e.g. «Apri» in «Da fare»): that match, that
  // step; the address goes back to the page's.
  useEffect(() => {
    const wanted = readMatchHref(hash);
    if (!wanted) return;
    setOpen(wanted.eventId);
    setClosed(false);
    setTab(wanted.step);
    history.replaceState(null, "", "#/partite");
    setHash("#/partite");
    scrollTo({ top: 0 });
  }, [hash]);
  const reload = useCallback(async () => {
    if (!team) return;
    try {
      setMatches((await core.listEvents(team.id)).filter((e) => e.kind === "match"));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [team]);
  useEffect(() => {
    void reload();
  }, [reload]);
  // The page opens on the next match: preparing it is what Squad is for.
  const upcoming = (matches ?? [])
    .filter((m) => localParts(m.startsAt).date >= today())
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  const openId = open ?? (closed ? null : (upcoming?.id ?? null));
  const match = matches?.find((m) => m.id === openId) ?? null;
  const loadOpen = useCallback(async () => {
    if (team && match) setData(await loadMatch(team, match));
  }, [team, match]);
  useEffect(() => {
    setData(null);
    void loadOpen();
  }, [loadOpen]);
  const report = /^#\/partite\/report\/([\w-]+)/.exec(location.hash)?.[1];
  if (report && team) return <PrintReport team={team} eventId={report} />;
  const print = /^#\/partite\/stampa\/([\w-]+)/.exec(location.hash)?.[1];
  if (print && team) return <PrintLineup team={team} eventId={print} />;
  const now = today();
  const shown = (matches ?? [])
    .filter((m) => past || localParts(m.startsAt).date >= now)
    .sort((a, b) => (past ? b.startsAt.localeCompare(a.startsAt) : a.startsAt.localeCompare(b.startsAt)));
  const saved = () => {
    void loadOpen();
    void reload();
    setVersion((v) => v + 1);
  };
  return (
    <div className="home">
      <SuiteNav current="squad" />
      <header className="top">
        <div className="stack tight">
          {team && <div className="eyebrow">{t.eyebrow(team.name)}</div>}
          <h1 className="team-name">{sub ? it.nav.squad.standings : t.title}</h1>
        </div>
        {team && !sub && (
          <a className="button ghost" href="#/squadra/calendario">
            {t.toCalendar}
          </a>
        )}
      </header>
      {loading ? (
        <p className="muted pad">{it.modules.loading}</p>
      ) : !team ? (
        <section className="panel stack narrow">
          <p>{t.noTeam}</p>
          <a href="#/squadra">{it.modules.train.toTeam}</a>
        </section>
      ) : (
        <>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {sub ? (
            <>
              <Standings team={team} canEdit={canEdit} />
              <Suspensions team={team} canEdit={canEdit} version={version} focus={sub === "squalifiche"} />
            </>
          ) : (
            <>
              {match && (
                <>
                  <div className="match-hero">
                    <div>
                      <div className="vs">
                        {team.name} <em>{match.match?.home === false ? t.away : t.home}</em>{" "}
                        {match.match?.opponent ?? t.match}
                      </div>
                      <div className="muted">
                        {dayLabel(match.startsAt)} · {localParts(match.startsAt).time}
                        {match.match?.competition ? ` · ${match.match.competition}` : ""}
                      </div>
                    </div>
                    <div className="count">
                      <b>{countdown(match, now)}</b>
                      <button
                        className="ghost small"
                        onClick={() => {
                          setOpen(null);
                          setClosed(true);
                        }}
                      >
                        {it.modules.train.close}
                      </button>
                    </div>
                  </div>
                  <MatchSteps
                    steps={STEPS.map((x) => {
                      const st = data ? stepState(x, match, data) : null;
                      return {
                        label: t.tabs[x],
                        detail: st?.text ?? "…",
                        state: tab === x ? "current" : st?.done ? "done" : "todo",
                        onSelect: () => {
                          setTab(x);
                          void loadOpen();
                        },
                      };
                    })}
                  />
                  <section className="panel stack" aria-label={t.match}>
                    {!data ? (
                      <p className="muted">{it.modules.loading}</p>
                    ) : tab === "callup" ? (
                      <Callups key={match.id} match={match} data={data} canEdit={canEdit} onSaved={saved} />
                    ) : tab === "lineup" ? (
                      <Lineup key={match.id} match={match} data={data} canEdit={canEdit} onSaved={saved} />
                    ) : tab === "plan" ? (
                      <MatchPlanTab
                        key={match.id}
                        team={team}
                        match={match}
                        players={[...data.players, ...data.guests]}
                        lineup={data.lineup}
                        canEdit={canEdit}
                      />
                    ) : (
                      <Result key={match.id} match={match} data={data} canEdit={canEdit} onSaved={saved} />
                    )}
                  </section>
                </>
              )}
              <section className="panel stack" aria-label={t.matches}>
                <div className="row between">
                  <h2>{t.matches}</h2>
                  <label className="check">
                    <input type="checkbox" checked={past} onChange={(e) => setPast(e.target.checked)} />
                    {t.showPast}
                  </label>
                </div>
                {!shown.length && (
                  <p className="muted">
                    {t.noMatches} <a href="#/squadra/calendario">{t.toCalendar}</a>
                  </p>
                )}
                <ul className="library">
                  {shown.map((m) => (
                    <li key={m.id}>
                      <button
                        className={`library-item${m.id === openId ? " on" : ""}`}
                        onClick={() => {
                          setOpen(m.id);
                          scrollTo({ top: 0, behavior: "smooth" });
                        }}
                      >
                        <span className="stack tight">
                          <b>
                            {m.match?.opponent ? t.vs(m.match.opponent, m.match.home !== false) : t.match}
                            {m.match?.goalsFor !== undefined &&
                              m.match.goalsAgainst !== undefined &&
                              ` · ${m.match.goalsFor}–${m.match.goalsAgainst}`}
                          </b>
                          <span className="muted">
                            {dayLabel(m.startsAt)} · {localParts(m.startsAt).time}
                            {m.match?.competition ? ` · ${m.match.competition}` : ""}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
