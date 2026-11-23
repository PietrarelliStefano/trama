/**
 * «Copia e modelli» of the week (23/11): copy the previous week, apply a saved model, save this week as a model.
 * The plan and the writes are in `weekTools.ts`.
 */
import type { Team, WeekModel } from "@trama/core-data";
import { addDays } from "@trama/method";
import { useEffect, useRef, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";
import { useConfirm } from "../../ui/ConfirmDialog";
import { loadWeek, type WeekData } from "./week";
import { applyCopy, weekSessions } from "./weekTools";

const t = it.modules.train.copy;

export function WeekCopyDialog({
  team,
  week,
  onDone,
  onClose,
}: {
  team: Team;
  week: WeekData;
  onDone: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [models, setModels] = useState<WeekModel[]>([]);
  const [source, setSource] = useState("previous");
  const [replace, setReplace] = useState(week.items.some((i) => i.event.kind === "training"));
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const reloadModels = () => void core.listWeekModels(team.id).then(setModels, () => setModels([]));
  const [askConfirm, confirmDialog] = useConfirm();
  useEffect(() => {
    ref.current?.showModal();
    void core.listWeekModels(team.id).then(setModels, () => setModels([]));
  }, [team.id]);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const trainings = week.items.filter((i) => i.event.kind === "training").length;

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="copy-title" className="wide">
      <div className="stack">
        <h2 id="copy-title">{t.title}</h2>
        <section className="stack tight">
          <h3>{t.applyTitle}</h3>
          <label className="field">
            <span>{t.source}</span>
            <select value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="previous">{t.previous}</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {t.model(m.name, m.sessions.length)}
                </option>
              ))}
            </select>
          </label>
          {trainings > 0 && (
            <label className="row tight">
              <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
              {t.replace}
            </label>
          )}
          <p className="muted small">{replace ? t.replaceNote : t.keepNote}</p>
          <div className="row end">
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const sessions =
                    source === "previous"
                      ? weekSessions(await loadWeek(team, addDays(week.monday, -7)))
                      : (models.find((m) => m.id === source)?.sessions ?? []);
                  if (!sessions.length) return setMsg(t.nothing);
                  const r = await applyCopy(team, sessions, await loadWeek(team, week.monday), replace);
                  setMsg(t.done(r.created, r.skipped));
                  onDone();
                })
              }
            >
              {t.apply}
            </button>
          </div>
        </section>
        <section className="stack tight">
          <h3>{t.saveTitle}</h3>
          {trainings === 0 ? (
            <p className="muted small">{t.emptyWeek}</p>
          ) : (
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                if (!name.trim()) return;
                void run(async () => {
                  const existing = models.find((m) => m.name.toLowerCase() === name.trim().toLowerCase());
                  await core.saveWeekModel(team.id, name, weekSessions(week), existing?.id);
                  setName("");
                  setMsg(existing ? t.replaced(existing.name) : t.saved(name.trim()));
                  reloadModels();
                });
              }}
            >
              <label className="field grow">
                <span>{t.name}</span>
                <input
                  value={name}
                  maxLength={80}
                  placeholder={t.namePlaceholder}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <button type="submit" disabled={busy || !name.trim()}>
                {t.save}
              </button>
            </form>
          )}
          {models.length > 0 && (
            <ul className="model-list">
              {models.map((m) => (
                <li key={m.id} className="row between">
                  <span>{t.model(m.name, m.sessions.length)}</span>
                  <button
                    className="ghost danger"
                    aria-label={t.remove(m.name)}
                    onClick={() =>
                      void run(async () => {
                        if (!(await askConfirm(t.confirmRemove(m.name)))) return;
                        await core.deleteWeekModel(m.id);
                        if (source === m.id) setSource("previous");
                        reloadModels();
                      })
                    }
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        {msg && (
          <p className="notice" role="status">
            {msg}
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {confirmDialog}
        <div className="row end">
          <button type="button" onClick={() => ref.current?.close()}>
            {it.modules.train.close}
          </button>
        </div>
      </div>
    </dialog>
  );
}
