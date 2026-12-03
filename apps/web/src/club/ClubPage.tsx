/**
 * View of the sporting director (docs/PIANO_CLUB.md §3): owner or coach of the whole club, `club` switch on.
 * One call (`club_overview`), loads computed here with @trama/method; never wellness or names.
 */
import { DataTable, Notice, PageHeader, Section, Select } from "@trama/ui";
import type { ClubTeam } from "@trama/core-data";
import { addDays } from "@trama/method";
import { useEffect, useState } from "react";
import { it } from "../it";
import { players } from "../store";
import { SuiteNav } from "../SuiteNav";
import { useTeam } from "../team/team";
import { mondaysBetween, romeDate, summarize, type TeamSummary } from "./summary";

const t = it.club;

export default function ClubPage() {
  const { orgId } = useTeam();
  const [weeks, setWeeks] = useState("4");
  const [rows, setRows] = useState<TeamSummary[] | undefined>(undefined);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!orgId) return;
    const to = romeDate(new Date().toISOString());
    const from = addDays(to, -7 * Number(weeks) + 1);
    setRows(undefined);
    setError("");
    players.clubOverview(orgId, from, to).then(
      (teams: ClubTeam[]) => {
        const mondays = mondaysBetween(from, to);
        setRows(teams.map((team) => summarize(team, mondays)));
      },
      (e: Error) => {
        setError(e.message);
        setRows([]);
      },
    );
  }, [orgId, weeks]);
  const dash = (n: number | null, f: (n: number) => string = String) => (n === null ? t.noData : f(n));
  return (
    <div className="home">
      <SuiteNav current="today" />
      <div className="stack page-in">
        <PageHeader eyebrow={t.eyebrow} title={t.title} />
        <Section
          title={t.table}
          intro={t.intro}
          actions={
            <label className="field">
              <span>{t.period}</span>
              <Select value={weeks} onChange={(e) => setWeeks(e.target.value)}>
                {Object.entries(t.periods).map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </Select>
            </label>
          }
        >
          {error && <Notice tone="error">{error}</Notice>}
          {rows === undefined ? (
            <Notice>{it.modules.loading}</Notice>
          ) : (
            <DataTable
              label={t.table}
              rows={rows}
              rowKey={(r) => r.teamId}
              details={(r) => r.name}
              empty={<p className="muted">{t.none}</p>}
              columns={[
                { key: "team", header: t.team, primary: true, cell: (r) => r.name },
                { key: "players", header: t.players, numeric: true, cell: (r) => r.players },
                {
                  key: "attendance",
                  header: t.attendance,
                  numeric: true,
                  summary: true,
                  cell: (r) => dash(r.attendance, t.percent),
                },
                { key: "trainings", header: t.trainings, numeric: true, cell: (r) => r.trainings },
                { key: "matches", header: t.matches, numeric: true, cell: (r) => r.matches },
                { key: "mean", header: t.meanLoad, numeric: true, summary: true, cell: (r) => dash(r.meanReal) },
                {
                  key: "last",
                  header: t.lastLoad,
                  numeric: true,
                  cell: (r) => dash(r.weeks.at(-1)?.real ?? null),
                },
                { key: "evaluations", header: t.evaluations, numeric: true, cell: (r) => r.evaluations },
              ]}
            />
          )}
          <p className="muted small">{t.loadHint}</p>
        </Section>
      </div>
    </div>
  );
}
