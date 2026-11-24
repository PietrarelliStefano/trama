/**
 * Players of Trama Train (F8, F4): the list, and for each player the season summary (attendance, matches,
 * weekly load, days unavailable, quick ratings), the evaluations on the organisation's form with the
 * comparison of two, and the print page for families and the club (no wellness, no staff notes).
 */
import { DataTable, DateField } from "@trama/ui";
import type { Evaluation, EvaluationCriterion, EvaluationTemplate, Player, Team } from "@trama/core-data";
import { playerName } from "@trama/core-data";
import { compareEvaluations, type PlayerSummary } from "@trama/method";
import { useCallback, useEffect, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";
import { today } from "../../team/dates";
import { loadSummary } from "./players";
import { loadSeasonData, seasonAt } from "./season";

const t = it.modules.train.players;
const GROUPS = ["technical", "tactical", "physical", "attitude"] as const;

async function period(team: Team): Promise<{ from: string; to: string }> {
  const data = await loadSeasonData(team).catch(() => null);
  const s = data ? seasonAt(data, today()).season : null;
  const now = today();
  return s
    ? { from: s.startsOn, to: now < s.endsOn ? now : s.endsOn }
    : { from: `${Number(now.slice(0, 4)) - (now.slice(5) < "07" ? 1 : 0)}-07-01`, to: now };
}

function SummaryView({ s }: { s: PlayerSummary }) {
  const max = Math.max(1, ...s.weeklyLoad.map((w) => w.load));
  return (
    <div className="stack">
      <div className="facts">
        <div>
          <b>{s.trainings.pct === null ? "—" : `${s.trainings.pct}%`}</b>
          <span>{t.attendance(s.trainings.present + s.trainings.late, s.trainings.taken)}</span>
        </div>
        <div>
          <b>{s.matches.minutes}′</b>
          <span>{t.matches(s.matches.played, s.matches.starts, s.matches.called)}</span>
        </div>
        <div>
          <b>{s.matches.goals}</b>
          <span>{t.goals(s.matches.assists)}</span>
        </div>
        <div>
          <b>{s.unavailableDays}</b>
          <span>{t.unavailable}</span>
        </div>
        <div>
          <b>{s.ratings.mean ?? "—"}</b>
          <span>{t.ratings(s.ratings.count, s.ratings.byValue)}</span>
        </div>
      </div>
      {Object.keys(s.trainings.absences).length > 0 && (
        <p className="muted">
          {t.absences}:{" "}
          {Object.entries(s.trainings.absences)
            .map(([k, n]) => `${t.absenceKinds[k as keyof typeof t.absenceKinds] ?? k} ${n}`)
            .join(" · ")}
        </p>
      )}
      <h3>{t.weeklyLoad}</h3>
      <div className="spark" role="img" aria-label={t.weeklyLoad}>
        {s.weeklyLoad.map((w) => (
          <i
            key={w.monday}
            title={`${w.monday}: ${Math.round(w.load)} UA`}
            style={{ height: `${(w.load / max) * 100}%` }}
          />
        ))}
      </div>
    </div>
  );
}

function EvaluationForm({
  player,
  template,
  onDone,
}: {
  player: Player;
  template: EvaluationTemplate;
  onDone: () => void;
}) {
  const [scores, setScores] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const [shared, setShared] = useState(false);
  const [day, setDay] = useState(today());
  const [error, setError] = useState("");
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        try {
          await core.saveEvaluation({
            playerId: player.id,
            templateId: template.id,
            criteria: template.criteria,
            evaluatedOn: day,
            scores,
            note,
            shared,
          });
          onDone();
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <h3>{t.newEvaluation}</h3>
      <label className="field small">
        <span>{t.day}</span>
        <DateField value={day} onChange={setDay} />
      </label>
      <div className="model">
        {GROUPS.map((g) => {
          const list = template.criteria.filter((c) => c.group === g);
          if (!list.length) return null;
          return (
            <fieldset key={g} className="model-phase">
              <legend>{t.groups[g]}</legend>
              {list.map((c) => (
                <label key={c.id} className="row tight between">
                  <span>{c.label}</span>
                  <select
                    aria-label={c.label}
                    value={scores[c.id] ?? ""}
                    onChange={(e) => {
                      const next = { ...scores };
                      if (e.target.value) next[c.id] = Number(e.target.value);
                      else delete next[c.id];
                      setScores(next);
                    }}
                  >
                    <option value="">—</option>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </fieldset>
          );
        })}
      </div>
      <label className="field">
        <span>{t.note}</span>
        <textarea rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <label className="check">
        <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
        {t.shared}
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row end">
        <button type="submit" className="primary" disabled={!Object.keys(scores).length}>
          {t.saveEvaluation}
        </button>
      </div>
    </form>
  );
}

function Compare({ evaluations }: { evaluations: Evaluation[] }) {
  const [a, setA] = useState(evaluations.at(-2)?.id ?? "");
  const [b, setB] = useState(evaluations.at(-1)?.id ?? "");
  // Until one is chosen: the last two.
  const before = evaluations.find((e) => e.id === a) ?? evaluations.at(-2);
  const after = evaluations.find((e) => e.id === b) ?? evaluations.at(-1);
  if (evaluations.length < 2) return null;
  const rows = before && after ? compareEvaluations(before, after) : [];
  const pick = (v: string, set: (v: string) => void, label: string) => (
    <label className="field small">
      <span>{label}</span>
      <select value={v} onChange={(e) => set(e.target.value)}>
        {evaluations.map((e) => (
          <option key={e.id} value={e.id}>
            {e.evaluatedOn}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="stack">
      <h3>{t.compare}</h3>
      <div className="row">
        {pick(before?.id ?? "", setA, t.before)}
        {pick(after?.id ?? "", setB, t.after)}
      </div>
      <DataTable
        label={t.compare}
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "label", header: t.criterion, primary: true, cell: (r) => r.label },
          { key: "before", header: t.before, numeric: true, cell: (r) => r.before ?? "—" },
          { key: "after", header: t.after, numeric: true, cell: (r) => r.after ?? "—" },
          {
            key: "diff",
            header: t.difference,
            numeric: true,
            cell: (r) =>
              r.diff === null ? (
                ""
              ) : (
                <span className={r.diff > 0 ? "is-up" : r.diff < 0 ? "is-down" : undefined}>
                  {r.diff > 0 ? `+${r.diff}` : r.diff}
                </span>
              ),
          },
        ]}
      />
    </div>
  );
}

export function PlayerDetail({
  team,
  player,
  canEdit,
  embedded = false,
}: {
  team: Team;
  player: Player;
  canEdit: boolean;
  /** Inside the player's card of Squad: no name nor back link, Train's parts only. */
  embedded?: boolean;
}) {
  const [summary, setSummary] = useState<PlayerSummary | null>(null);
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [template, setTemplate] = useState<EvaluationTemplate | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    try {
      const r = await period(team);
      setRange(r);
      const [s, ev, tpl] = await Promise.all([
        loadSummary(team, player.id, r.from, r.to),
        core.listEvaluations(player.id),
        core.listTemplates(team.orgId),
      ]);
      setSummary(s);
      setEvaluations(ev);
      setTemplate(tpl[0] ?? null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [team, player.id]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const ensureTemplate = async () => {
    if (template) return template;
    const criteria: EvaluationCriterion[] = GROUPS.flatMap((g) =>
      t.defaultCriteria[g].map((label, k) => ({ id: `${g}_${k + 1}`, label, group: g })),
    );
    const made = await core.saveTemplate(team.orgId, { name: t.defaultTemplate, criteria });
    setTemplate(made);
    return made;
  };
  return (
    <section className="panel stack" aria-label={embedded ? t.inTrain : playerName(player)}>
      <div className="row between">
        <h2>{embedded ? t.inTrain : playerName(player)}</h2>
        <div className="row">
          <a className="button" href={`#/settimana/giocatori/${player.id}/stampa`}>
            {t.print}
          </a>
          {!embedded && (
            <a className="button ghost" href="#/squadra">
              {t.back}
            </a>
          )}
        </div>
      </div>
      {range && <p className="muted">{t.period(range.from, range.to)}</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {summary && <SummaryView s={summary} />}
      <h3>{t.evaluations}</h3>
      {!evaluations.length && <p className="muted">{t.noEvaluations}</p>}
      <ul className="evaluations">
        {evaluations.map((e) => {
          const vals = Object.values(e.scores);
          const avg = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null;
          return (
            <li key={e.id}>
              <b>{e.evaluatedOn}</b> · {t.average(avg)} {e.shared && <span className="badge">{t.sharedBadge}</span>}
              {e.note && <span className="muted"> · {e.note}</span>}
            </li>
          );
        })}
      </ul>
      <Compare evaluations={evaluations} />
      {canEdit &&
        (adding && template ? (
          <EvaluationForm
            player={player}
            template={template}
            onDone={() => {
              setAdding(false);
              void reload();
            }}
          />
        ) : (
          <div className="row">
            <button
              onClick={async () => {
                await ensureTemplate();
                setAdding(true);
              }}
            >
              + {t.newEvaluation}
            </button>
          </div>
        ))}
    </section>
  );
}

export function PrintPlayer({ team, player }: { team: Team; player: Player }) {
  const [summary, setSummary] = useState<PlayerSummary | null>(null);
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  useEffect(() => {
    void (async () => {
      const r = await period(team);
      setRange(r);
      setSummary(await loadSummary(team, player.id, r.from, r.to));
      setEvaluations(await core.listEvaluations(player.id));
    })();
  }, [team, player.id]);
  return (
    <div className="print-page">
      <div className="row between no-print">
        <a href={`#/squadra/giocatore/${player.id}`}>← {playerName(player)}</a>
        <button className="primary" onClick={() => window.print()}>
          {t.printNow}
        </button>
      </div>
      <header className="print-head">
        <div>
          <h1>{playerName(player)}</h1>
          <p>
            {team.name}
            {range ? ` · ${t.period(range.from, range.to)}` : ""}
          </p>
        </div>
      </header>
      {summary && <SummaryView s={summary} />}
      {evaluations.length > 0 && (
        <>
          <h2>{t.lastEvaluation(evaluations.at(-1)!.evaluatedOn)}</h2>
          <table className="list">
            <tbody>
              {evaluations.at(-1)!.criteria.map((c) => (
                <tr key={c.id}>
                  <td>{c.label}</td>
                  <td>{evaluations.at(-1)!.scores[c.id] ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <p className="muted small">{t.printNote}</p>
    </div>
  );
}

export function PlayersPage({ team, canEdit }: { team: Team; canEdit: boolean }) {
  const [players, setPlayers] = useState<Player[] | null>(null);
  useEffect(() => {
    void core.listPlayers(team.id).then(setPlayers);
  }, [team.id]);
  const m = /^#\/settimana\/giocatori\/([\w-]+)(\/stampa)?/.exec(location.hash);
  const player = m && players ? players.find((p) => p.id === m[1]) : null;
  if (!players) return <p className="muted pad">{it.modules.loading}</p>;
  if (player && m?.[2]) return <PrintPlayer team={team} player={player} />;
  if (player) return <PlayerDetail team={team} player={player} canEdit={canEdit} />;
  return (
    <section className="panel stack" aria-label={t.title}>
      <h2>{t.title}</h2>
      <p className="muted">{t.intro}</p>
      {!players.length && <p className="muted">{it.modules.train.readiness.noPlayers}</p>}
      <ul className="player-grid">
        {players.map((p) => (
          <li key={p.id}>
            <a href={`#/settimana/giocatori/${p.id}`}>
              <span className="shirt-no">{p.number ?? "–"}</span>
              <span className="stack tight">
                <b>{playerName(p)}</b>
                <span className="muted small">{p.positions.join(" / ")}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
