/**
 * «Ripristina un backup di Trama»: the file made by «Scarica un backup» becomes a NEW team of the organisation, with
 * a summary first; the team that is there is never touched (TrainMind restored over the data, here a copy is safer).
 */
import { useState } from "react";
import { FilePick } from "../FilePick";
import { it } from "../it";
import { readBackup, restoreBackup, type BackupSummary } from "./backup";
import { useTeam } from "./team";

const t = it.team.restore;

export function RestoreBackup({ onStart, onDone }: { onStart?: () => void; onDone?: () => void }) {
  const { orgId, reload, choose } = useTeam();
  const [read, setRead] = useState<ReturnType<typeof readBackup>>(null);
  const [name, setName] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);

  const run = async () => {
    if (!read || !orgId) return;
    setError("");
    onStart?.();
    setProgress(0);
    try {
      const { team, skipped } = await restoreBackup(
        orgId,
        read.backup,
        name.trim() || t.copyName(read.summary.team),
        setProgress,
      );
      await reload();
      choose(team.id);
      setDone(team.name);
      setSkipped(skipped);
      setRead(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress(null);
    }
  };

  const summary = (s: BackupSummary) => t.summary(s.players, s.events, s.sessions, s.weeks, s.drills);
  return (
    <section className="panel stack" aria-label={t.title}>
      <h2>{t.title}</h2>
      <p className="muted">{t.intro}</p>
      <FilePick
        label={t.file}
        accept="application/json,.json"
        className=""
        showName
        onFile={async (f) => {
          setError("");
          setDone(null);
          setRead(null);
          try {
            const r = readBackup(JSON.parse(await f.text()));
            if (!r) return setError(t.notBackup);
            setRead(r);
            setName(t.copyName(r.summary.team));
          } catch (err) {
            setError(err instanceof SyntaxError ? t.notBackup : (err as Error).message);
          }
        }}
      />
      {read && (
        <>
          <p>
            <b>{read.summary.team}</b> · {t.madeOn(read.summary.exportedAt.slice(0, 10))}
            <br />
            {summary(read.summary)}
          </p>
          <label className="field">
            <span>{t.name}</span>
            <input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          </label>
          <p className="muted small">{t.note}</p>
          <div className="row">
            <button className="primary" disabled={progress !== null || !orgId} onClick={() => void run()}>
              {progress !== null ? t.working(Math.round(progress * 100)) : t.go}
            </button>
          </div>
        </>
      )}
      {done && (
        <p className="notice">
          {t.done(done)}{" "}
          {onDone && (
            <button className="ghost small" onClick={onDone}>
              {t.open}
            </button>
          )}
        </p>
      )}
      {done && skipped.length > 0 && (
        <div className="notice">
          <b>{t.skipped}</b>
          <ul>
            {skipped.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
