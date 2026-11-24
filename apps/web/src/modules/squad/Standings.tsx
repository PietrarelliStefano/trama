/** The league table (parity with TrainMind's «Classifica»): copied by the coach, read by the AI. */
import type { StandingRow, Standings as Table, Team } from "@trama/core-data";
import { DataTable } from "@trama/ui";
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
        {/* DataTable (plan 2.0): on a phone each team is a block with its fields. */}
        <DataTable
          label={t.title}
          rows={draft.rows.map((r, i) => ({ r, i }))}
          rowKey={({ i }) => String(i)}
          columns={[
            {
              key: "team",
              header: t.team,
              primary: true,
              cell: ({ r, i }) => (
                <input aria-label={t.teamOf(i + 1)} value={r.team} onChange={(e) => put(i, { team: e.target.value })} />
              ),
            },
            ...NUMBERS.map((k) => ({
              key: k,
              header: t.cols[k],
              numeric: true,
              cell: ({ r, i }: { r: StandingRow; i: number }) => (
                <input
                  type="number"
                  min={0}
                  className="tu-input-narrow"
                  aria-label={`${t.cols[k]} · ${r.team || t.teamOf(i + 1)}`}
                  value={r[k]}
                  onChange={(e) => put(i, { [k]: Number(e.target.value) })}
                />
              ),
            })),
            {
              key: "ours",
              header: t.ours,
              cell: ({ r, i }) => (
                <input
                  type="radio"
                  name="ours"
                  aria-label={t.oursOf(r.team || t.teamOf(i + 1))}
                  checked={r.ours}
                  onChange={() => put(i, { ours: true })}
                />
              ),
            },
            {
              key: "actions",
              header: "",
              actions: true,
              cell: ({ r, i }) => (
                <button
                  className="ghost danger"
                  aria-label={t.removeRow(r.team || t.teamOf(i + 1))}
                  onClick={() => setDraft({ ...draft, rows: draft.rows.filter((_, k) => k !== i) })}
                >
                  ✕
                </button>
              ),
            },
          ]}
        />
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
        <DataTable
          label={t.title}
          rows={table.rows.map((r, i) => ({ r, i }))}
          rowKey={({ i }) => String(i)}
          columns={[
            { key: "pos", header: "#", numeric: true, cell: ({ i }) => i + 1 },
            {
              key: "team",
              header: t.team,
              primary: true,
              // Our team stands out (it used to be the highlighted row).
              cell: ({ r }) => (r.ours ? <b>{r.team} ★</b> : r.team),
            },
            ...NUMBERS.map((k) => ({
              key: k,
              header: t.cols[k],
              numeric: true,
              cell: ({ r }: { r: StandingRow }) => (k === "points" ? <b>{r[k]}</b> : r[k]),
            })),
            {
              key: "diff",
              header: t.cols.diff,
              numeric: true,
              cell: ({ r }) => `${r.goalsFor - r.goalsAgainst > 0 ? "+" : ""}${r.goalsFor - r.goalsAgainst}`,
            },
          ]}
        />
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
