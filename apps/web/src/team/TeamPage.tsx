/** Squadra: create the team, then its squad and calendar (the first pages of Trama Train and Squad). */
import { Button, PageHeader, Select } from "@trama/ui";
import { useState } from "react";
import { it } from "../it";
import { useSession } from "../session";
import { SuiteNav } from "../SuiteNav";
import { useCoreActive } from "../rights";
import { PlayerCard } from "./PlayerCard";
import { Calendar } from "./Calendar";
import { seasonOf } from "./dates";
import { ImportRoster } from "./ImportRoster";
import { ImportTrainMind } from "./ImportTrainMind";
import { backupFileName, teamBackup } from "./backup";
import { Account } from "./Account";
import { RestoreBackup } from "./RestoreBackup";
import { Roster } from "./Roster";
import { TeamSettings } from "./TeamSettings";
import { PlanSection } from "../billing/PlanSection";
import { sellingOn } from "../billing/paddle";
import { Staff } from "./Staff";
import { useTeam } from "./team";

export type TeamTab = "roster" | "calendar" | "staff" | "player";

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
          <Select value={matchDay} onChange={(e) => setMatchDay(e.target.value)}>
            <option value="">{it.team.none}</option>
            {it.weekdays.map((d, i) => (
              <option key={d} value={i + 1}>
                {d}
              </option>
            ))}
          </Select>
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

export function TeamPage({ tab, player }: { tab: TeamTab; player?: string }) {
  const { accounts } = useSession();
  const { loading, error, team } = useTeam();
  const [importing, setImporting] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const coreActive = useCoreActive();
  return (
    <div className="home">
      <SuiteNav current="team" />
      {loading ? (
        <p className="muted pad">{it.team.loading}</p>
      ) : error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : !team || importing ? (
        <div className="stack narrow">
          {!team && <CreateTeam />}
          {team && (
            <ImportRoster
              team={team}
              onDone={() => {
                setImporting(false);
                location.hash = "#/squadra";
              }}
            />
          )}
          <ImportTrainMind onStart={() => setImporting(true)} onClose={() => setImporting(false)} />
          <RestoreBackup onStart={() => setImporting(true)} onDone={() => setImporting(false)} />
        </div>
      ) : (
        <>
          <PageHeader
            eyebrow={it.modules.squad.eyebrow(team.name)}
            title={it.team.tabs[tab]}
            meta={[team.season, team.category, team.matchWeekday ? it.weekdays[team.matchWeekday - 1] : null]
              .filter(Boolean)
              .join(" · ")}
            actions={
              <>
                <Button
                  variant="quiet"
                  disabled={backingUp}
                  onClick={async () => {
                    setBackingUp(true);
                    try {
                      const data = await teamBackup(team);
                      const a = document.createElement("a");
                      a.href = URL.createObjectURL(
                        new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }),
                      );
                      a.download = backupFileName(team);
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
                    } finally {
                      setBackingUp(false);
                    }
                  }}
                >
                  {backingUp ? it.team.backupMaking : it.team.backup}
                </Button>
                <Button variant="quiet" onClick={() => setImporting(true)}>
                  {it.team.importOrRestore}
                </Button>
              </>
            }
          />
          {!accounts && <p className="notice">{it.team.localNotice}</p>}
          {tab === "player" && player ? (
            <PlayerCard key={player} team={team} playerId={player} canEdit={coreActive} />
          ) : tab === "roster" ? (
            <Roster team={team} />
          ) : tab === "calendar" ? (
            <Calendar team={team} />
          ) : (
            <>
              <Staff team={team} />
              <TeamSettings key={team.id} team={team} />
              {sellingOn() && <PlanSection />}
              <Account />
            </>
          )}
        </>
      )}
    </div>
  );
}
