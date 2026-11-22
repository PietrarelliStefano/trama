/** The league table (parity with TrainMind's «Classifica»): copied by the coach, read by the AI. */
import type { StandingRow, Standings as Table, Team } from "@trama/core-data";
import { useEffect, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";

const t = it.modules.squad.standings;
const EMPTY_ROW: StandingRow = {
  team: "",
  played: 0,
  won: 0,
  drawn: 0,
  lost: 0,
  goalsFor: 0,
  goalsAgainst: 0,
  points: 0,
  ours: false,
};
const NUMBERS = ["points", "played", "won", "drawn", "lost", "goalsFor", "goalsAgainst"] as const;

export function Standings({ team, canEdit }: { team: Team; canEdit: boolean }) {
  const [table, setTable] = useState<Table | null>(null);
  const [draft, setDraft] = useState<Table | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    core.getStandings(team.id).then(
      (x) => live && setTable(x),
      () => live && setTable(null),
    );
    return () => {
      live = false;
    };
  }, [team.id]);

  const sorted = (rows: StandingRow[]) =>
    [...rows].sort(
      (a, b) =>
        b.points - a.points || b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) || b.goalsFor - a.goalsFor,
    );

  if (draft) {
    const put = (i: number, patch: Partial<StandingRow>) =>
      setDraft({
        ...draft,
        rows: draft.rows.map((r, k) => (k === i ? { ...r, ...patch } : patch.ours ? { ...r, ours: false } : r)),
      });
    return (
      <section className="panel stack" aria-label={t.title}>
        <h2>{t.title}</h2>
        <div className="row">
          <label className="field">
            <span>{t.updated}</span>
            <input
              value={draft.updated}
              placeholder={t.updatedHint}
              onChange={(e) => setDraft({ ...draft, updated: e.target.value })}
            />
          </label>
        </div>
        <div className="table-wrap">
          <table className="standings edit">
            <thead>
              <tr>
                <th>{t.team}</th>
                {NUMBERS.map((k) => (
                  <th key={k}>{t.cols[k]}</th>
                ))}
                <th>{t.ours}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {draft.rows.map((r, i) => (
                <tr key={i}>
                  <td>
                    <input
                      aria-label={t.teamOf(i + 1)}
                      value={r.team}
                      onChange={(e) => put(i, { team: e.target.value })}
                    />
                  </td>
                  {NUMBERS.map((k) => (
                    <td key={k}>
                      <input
                        type="number"
                        min={0}
                        aria-label={`${t.cols[k]} · ${r.team || t.teamOf(i + 1)}`}
                        value={r[k]}
                        onChange={(e) => put(i, { [k]: Number(e.target.value) })}
                      />
                    </td>
                  ))}
                  <td>
                    <input
                      type="radio"
                      name="ours"
                      aria-label={t.oursOf(r.team || t.teamOf(i + 1))}
                      checked={r.ours}
                      onChange={() => put(i, { ours: true })}
                    />
                  </td>
                  <td>
                    <button
                      className="ghost danger"
                      aria-label={t.removeRow(r.team || t.teamOf(i + 1))}
                      onClick={() => setDraft({ ...draft, rows: draft.rows.filter((_, k) => k !== i) })}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <button onClick={() => setDraft({ ...draft, rows: [...draft.rows, { ...EMPTY_ROW }] })}>+ {t.addRow}</button>
        </div>
        <label className="field">
          <span>{t.note}</span>
          <input value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="row end">
          <button className="ghost" onClick={() => setDraft(null)}>
            {it.cancel}
          </button>
          <button
            className="primary"
            onClick={async () => {
              setError("");
              try {
                setTable(await core.saveStandings(team.id, { ...draft, rows: sorted(draft.rows) }));
                setDraft(null);
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            {t.save}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="panel stack" aria-label={t.title}>
      <div className="row between">
        <h2>{t.title}</h2>
        {table?.updated && <span className="muted small">{table.updated}</span>}
      </div>
      {!table?.rows.length ? (
        <p className="muted">{t.empty}</p>
      ) : (
        <div className="table-wrap">
          <table className="standings">
            <thead>
              <tr>
                <th>#</th>
                <th>{t.team}</th>
                {NUMBERS.map((k) => (
                  <th key={k}>{t.cols[k]}</th>
                ))}
                <th>{t.cols.diff}</th>
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={i} className={r.ours ? "ours" : ""}>
                  <td className="num">{i + 1}</td>
                  <td>{r.team}</td>
                  {NUMBERS.map((k) => (
                    <td key={k} className="num">
                      {k === "points" ? <b>{r[k]}</b> : r[k]}
                    </td>
                  ))}
                  <td className="num">
                    {r.goalsFor - r.goalsAgainst > 0 ? "+" : ""}
                    {r.goalsFor - r.goalsAgainst}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {table?.note && <p className="muted small">{table.note}</p>}
      {canEdit && (
        <div>
          <button
            onClick={() =>
              setDraft(
                table ?? {
                  updated: "",
                  note: "",
                  rows: [{ ...EMPTY_ROW, team: team.name, ours: true }],
                },
              )
            }
          >
            {table?.rows.length ? t.edit : t.create}
          </button>
        </div>
      )}
    </section>
  );
}
