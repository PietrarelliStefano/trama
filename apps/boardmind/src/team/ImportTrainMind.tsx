/**
 * Import of a TrainMind classic backup into a new team (block 4 of docs/ARCHITETTURA.md §6): summary
 * before writing, then the comparison with TrainMind's own numbers read back from the core.
 */
import {
  applyContent,
  applyImport,
  compareImport,
  planImport,
  readImported,
  type ImportComparison,
  type ImportPlan,
} from "@trama/core-data";
import { useState } from "react";
import { it } from "../it";
import { core } from "../store";
import { localIso } from "./dates";
import { useTeam } from "./team";

/** `onStart`: the import began (the page keeps showing this panel until `onClose`, for the comparison). */
export function ImportTrainMind({ onClose, onStart }: { onClose?: () => void; onStart?: () => void }) {
  const { orgId, reload, choose, teams } = useTeam();
  const [completed, setCompleted] = useState<{
    sessions: number;
    drills: number;
    guests: number;
    warnings: string[];
  } | null>(null);
  const [raw, setRaw] = useState<unknown>(null);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [result, setResult] = useState<{ teamId: string; cmp: ImportComparison; warnings: string[] } | null>(null);
  const [error, setError] = useState("");

  const run = async () => {
    if (!plan || !orgId) return;
    setError("");
    onStart?.();
    try {
      const { teamId, playerIds, warnings } = await applyImport(core, orgId, plan, localIso, (d, t) =>
        setProgress([d, t]),
      );
      const stored = await readImported(core, teamId, plan, playerIds);
      setResult({ teamId, cmp: compareImport(raw, stored), warnings });
      await reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress(null);
    }
  };

  // A team imported before the content was carried over (block 4): same name as the backup's.
  const previous = plan ? teams.find((x) => x.name === plan.team.name) : undefined;
  const complete = async () => {
    if (!plan || !orgId || !previous) return;
    setError("");
    try {
      setCompleted(await applyContent(core, orgId, previous.id, plan));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="panel stack" aria-label={it.importTm.title}>
      <h2>{it.importTm.title}</h2>
      {!result && <p className="muted">{it.importTm.intro}</p>}
      {!result && (
        <label className="field">
          <span>{it.importTm.file}</span>
          <input
            type="file"
            accept="application/json,.json"
            onChange={async (e) => {
              setError("");
              setPlan(null);
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const json: unknown = JSON.parse(await f.text());
                setPlan(planImport(json));
                setRaw(json);
              } catch (err) {
                setError(err instanceof SyntaxError ? it.importError : (err as Error).message);
              }
            }}
          />
        </label>
      )}
      {plan && !result && (
        <>
          <p>
            <b>{plan.team.name}</b> · {plan.team.season}
            <br />
            {it.importTm.summary(
              plan.players.length,
              plan.events.filter((e) => e.kind === "match").length,
              plan.events.filter((e) => e.kind === "training").length,
              plan.attendance.length,
            )}
            <br />
            {it.importTm.content(
              plan.sessions.reduce((a, x) => a + x.exercises.length, 0),
              plan.drills.length,
            )}
          </p>
          {plan.warnings.length > 0 && (
            <div className="notice">
              <b>{it.importTm.warnings}</b>
              <ul>
                {plan.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}
          {previous && !completed && (
            <div className="notice stack">
              <span>{it.importTm.already(previous.name)}</span>
              <div className="row">
                <button onClick={complete}>{it.importTm.complete}</button>
              </div>
            </div>
          )}
          {completed && (
            <div className="notice" role="status">
              {it.importTm.completed(completed.sessions, completed.drills, completed.guests)}
              {completed.warnings.length > 0 && (
                <ul>
                  {completed.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="row end">
            {onClose && (
              <button type="button" onClick={onClose}>
                {it.importTm.cancel}
              </button>
            )}
            <button className="primary" onClick={run} disabled={!!progress}>
              {progress ? it.importTm.importing(progress[0], progress[1]) : it.importTm.go}
            </button>
          </div>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <>
          {result.warnings.length > 0 && (
            <div className="notice">
              <b>{it.importTm.afterWarnings}</b>
              <ul>
                {result.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}
          <h3>{it.importTm.compareTitle}</h3>
          <p className={result.cmp.same ? "notice" : "error"} role="status">
            {result.cmp.same ? it.importTm.compareSame : it.importTm.compareDiff}
          </p>
          <table className="list">
            <thead>
              <tr>
                <th>{it.importTm.player}</th>
                <th>
                  {it.importTm.attendanceCol} · {it.importTm.classic}
                </th>
                <th>
                  {it.importTm.attendanceCol} · {it.importTm.imported}
                </th>
              </tr>
            </thead>
            <tbody>
              {result.cmp.players.map((p) => (
                <tr key={p.key} className={p.same ? "" : "diff"}>
                  <td>{p.name}</td>
                  <td>{p.classic}</td>
                  <td>{p.imported}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <table className="list">
            <thead>
              <tr>
                <th>{it.importTm.week}</th>
                <th className="num">
                  {it.importTm.loadCol} · {it.importTm.classic}
                </th>
                <th className="num">
                  {it.importTm.loadCol} · {it.importTm.imported}
                </th>
              </tr>
            </thead>
            <tbody>
              {result.cmp.weeks.map((w) => (
                <tr key={w.week} className={w.same ? "" : "diff"}>
                  <td>{w.week}</td>
                  <td className="num">{w.classic}</td>
                  <td className="num">{w.imported}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row end">
            <button
              className="primary"
              onClick={() => {
                choose(result.teamId);
                onClose?.();
              }}
            >
              {it.importTm.done}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
