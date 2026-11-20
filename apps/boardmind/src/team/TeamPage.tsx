/** Squadra: create the team, then its squad and calendar (the first pages of Trama Train and Squad). */
import { useState } from "react";
import { it } from "../it";
import { useSession } from "../session";
import { SuiteNav } from "../SuiteNav";
import { Calendar } from "./Calendar";
import { seasonOf } from "./dates";
import { ImportTrainMind } from "./ImportTrainMind";
import { Roster } from "./Roster";
import { Staff } from "./Staff";
import { useTeam } from "./team";

export type TeamTab = "roster" | "calendar" | "staff";

function CreateTeam() {
  const { createTeam } = useTeam();
  const [name, setName] = useState("");
  const [season, setSeason] = useState(seasonOf());
  const [category, setCategory] = useState("");
  const [matchDay, setMatchDay] = useState("7");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="panel stack narrow"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await createTeam({ name, season, category, matchWeekday: matchDay ? Number(matchDay) : null });
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2>{it.team.createTitle}</h2>
      <p className="muted">{it.team.createIntro}</p>
      <label className="field">
        <span>{it.team.name}</span>
        <input required value={name} placeholder={it.team.namePlaceholder} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="row">
        <label className="field">
          <span>{it.team.season}</span>
          <input required value={season} pattern="\d{4}/\d{2}" onChange={(e) => setSeason(e.target.value)} />
        </label>
        <label className="field">
          <span>{it.team.matchDay}</span>
          <select value={matchDay} onChange={(e) => setMatchDay(e.target.value)}>
            <option value="">{it.team.none}</option>
            {it.weekdays.map((d, i) => (
              <option key={d} value={i + 1}>
                {d}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        <span>{it.team.category}</span>
        <input
          value={category}
          placeholder={it.team.categoryPlaceholder}
          onChange={(e) => setCategory(e.target.value)}
        />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row end">
        <button type="submit" className="primary" disabled={busy}>
          {it.team.create}
        </button>
      </div>
    </form>
  );
}

export function TeamPage({ tab }: { tab: TeamTab }) {
  const { accounts } = useSession();
  const { loading, error, team, teams, choose } = useTeam();
  const [importing, setImporting] = useState(false);
  return (
    <div className="home">
      <SuiteNav current="team" />
      {!accounts && <p className="notice">{it.team.localNotice}</p>}
      {loading ? (
        <p className="muted pad">{it.team.loading}</p>
      ) : error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : !team || importing ? (
        <div className="stack">
          {!team && <CreateTeam />}
          <ImportTrainMind onStart={() => setImporting(true)} onClose={() => setImporting(false)} />
        </div>
      ) : (
        <>
          <header className="top">
            <div className="stack tight">
              <h1 className="team-name">{team.name}</h1>
              <span className="muted">
                {[team.season, team.category, team.matchWeekday ? it.weekdays[team.matchWeekday - 1] : null]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>
            <button className="ghost" onClick={() => setImporting(true)}>
              {it.importTm.open}
            </button>
            {teams.length > 1 && (
              <label className="row">
                <span className="muted">{it.team.switchTeam}</span>
                <select value={team.id} onChange={(e) => choose(e.target.value)}>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </header>
          <div className="modes" role="tablist">
            <a role="tab" aria-selected={tab === "roster"} className={tab === "roster" ? "on" : ""} href="#/squadra">
              {it.team.tabs.roster}
            </a>
            <a
              role="tab"
              aria-selected={tab === "calendar"}
              className={tab === "calendar" ? "on" : ""}
              href="#/squadra/calendario"
            >
              {it.team.tabs.calendar}
            </a>
            <a
              role="tab"
              aria-selected={tab === "staff"}
              className={tab === "staff" ? "on" : ""}
              href="#/squadra/staff"
            >
              {it.team.tabs.staff}
            </a>
          </div>
          {tab === "roster" ? (
            <Roster team={team} />
          ) : tab === "calendar" ? (
            <Calendar team={team} />
          ) : (
            <Staff team={team} />
          )}
        </>
      )}
    </div>
  );
}
