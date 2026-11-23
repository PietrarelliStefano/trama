/**
 * The organisation's library of exercises (F2): tags for the suggestions (principles of the game model,
 * objective, load, players, MD days, age categories). TrainMind's base drills can be copied in to tag them.
 */
import type { Drill, DrillTags, DrillUsage, Principle, Team } from "@trama/core-data";
import { GAME_PHASES } from "@trama/method";
import { useCallback, useEffect, useRef, useState } from "react";
import { it } from "../../it";
import { useConfirm } from "../../ui/ConfirmDialog";
import { core } from "../../store";
import { libraryEntries, toDrillInput } from "./exercises";

const t = it.modules.train.library;
const MD = [-4, -3, -2, -1, 0, 1, 2, 3];
const mdName = (d: number) => (d === 0 ? "MD" : d > 0 ? `MD+${d}` : `MD${d}`);

function TagsDialog({
  drill,
  principles,
  onDone,
  onClose,
}: {
  drill: Drill;
  principles: Principle[];
  onDone: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  const start: DrillTags = drill.tags ?? {
    objective: null,
    loadLevel: null,
    playersMin: null,
    playersMax: null,
    mdDays: [],
    categories: [],
    principleIds: [],
  };
  const [tags, setTags] = useState<DrillTags>(start);
  const [cats, setCats] = useState(start.categories.join(", "));
  const [error, setError] = useState("");
  const num = (v: string) => (v.trim() ? Number(v.replace(/\D/g, "")) || null : null);
  return (
    <dialog ref={ref} onClose={onClose} className="wide" aria-labelledby="tags-title">
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          try {
            await core.saveDrillTags(drill.id, {
              ...tags,
              categories: cats
                .split(",")
                .map((c) => c.trim())
                .filter(Boolean),
            });
            onDone();
            ref.current?.close();
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <h2 id="tags-title">{t.tagsTitle(drill.name)}</h2>
        <div className="row">
          <label className="field small">
            <span>{t.objective}</span>
            <select
              value={tags.objective ?? ""}
              onChange={(e) => setTags({ ...tags, objective: (e.target.value || null) as DrillTags["objective"] })}
            >
              <option value="">—</option>
              {(["technical", "tactical", "physical", "mixed"] as const).map((o) => (
                <option key={o} value={o}>
                  {t.objectives[o]}
                </option>
              ))}
            </select>
          </label>
          <label className="field small">
            <span>{t.load}</span>
            <select
              value={tags.loadLevel ?? ""}
              onChange={(e) => setTags({ ...tags, loadLevel: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">—</option>
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {t.loads[n - 1]}
                </option>
              ))}
            </select>
          </label>
          <label className="field small">
            <span>{t.playersMin}</span>
            <input
              inputMode="numeric"
              value={tags.playersMin ?? ""}
              onChange={(e) => setTags({ ...tags, playersMin: num(e.target.value) })}
            />
          </label>
          <label className="field small">
            <span>{t.playersMax}</span>
            <input
              inputMode="numeric"
              value={tags.playersMax ?? ""}
              onChange={(e) => setTags({ ...tags, playersMax: num(e.target.value) })}
            />
          </label>
        </div>
        <fieldset className="days-pick">
          <legend>{t.mdDays}</legend>
          {MD.map((d) => (
            <label key={d} className="check">
              <input
                type="checkbox"
                checked={tags.mdDays.includes(d)}
                onChange={(e) =>
                  setTags({
                    ...tags,
                    mdDays: e.target.checked ? [...tags.mdDays, d] : tags.mdDays.filter((x) => x !== d),
                  })
                }
              />
              {mdName(d)}
            </label>
          ))}
        </fieldset>
        <label className="field">
          <span>{t.categories}</span>
          <input value={cats} placeholder={t.categoriesHint} onChange={(e) => setCats(e.target.value)} />
        </label>
        <h3>{t.principles}</h3>
        {!principles.length && (
          <p className="muted">
            {it.modules.train.season.noModel} <a href="#/settimana/modello">{it.modules.train.season.toModel}</a>
          </p>
        )}
        <div className="model">
          {GAME_PHASES.map((phase) => {
            const list = principles.filter((p) => p.phase === phase);
            if (!list.length) return null;
            return (
              <fieldset key={phase} className="model-phase">
                <legend>{it.modules.train.model.phases[phase]}</legend>
                {list.map((p) => (
                  <label key={p.id} className={`check${p.parentId ? " sub" : ""}`}>
                    <input
                      type="checkbox"
                      checked={tags.principleIds.includes(p.id)}
                      onChange={(e) =>
                        setTags({
                          ...tags,
                          principleIds: e.target.checked
                            ? [...tags.principleIds, p.id]
                            : tags.principleIds.filter((x) => x !== p.id),
                        })
                      }
                    />
                    {p.name}
                  </label>
                ))}
              </fieldset>
            );
          })}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="row end">
          <button type="button" onClick={() => ref.current?.close()}>
            {it.cancel}
          </button>
          <button type="submit" className="primary">
            {t.saveTags}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function LibraryPage({ team, canEdit }: { team: Team; canEdit: boolean }) {
  const [askConfirm, confirmDialog] = useConfirm();
  const [drills, setDrills] = useState<Drill[] | null>(null);
  const [principles, setPrinciples] = useState<Principle[]>([]);
  // How often each exercise was used in sessions held, and the last rating (TrainMind's «usi» and «valutazione»).
  const [usage, setUsage] = useState<Map<string, DrillUsage>>(new Map());
  const [editing, setEditing] = useState<Drill | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const reload = useCallback(async () => {
    try {
      const [d, p, u] = await Promise.all([
        core.listDrills(team.orgId),
        core.listPrinciples(team.orgId),
        core.drillUsage(team.orgId).catch((): DrillUsage[] => []),
      ]);
      setDrills(d);
      setPrinciples(p);
      setUsage(new Map(u.map((x) => [x.drillId, x])));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [team.orgId]);
  useEffect(() => {
    void reload();
  }, [reload]);
  if (!drills) return <p className="muted pad">{it.modules.loading}</p>;
  const name = (id: string) => principles.find((p) => p.id === id)?.name;
  const summary = (d: Drill) => {
    const g = d.tags;
    if (!g) return t.untagged;
    return [
      g.objective && t.objectives[g.objective],
      g.loadLevel && `${t.load} ${t.loads[g.loadLevel - 1]}`,
      (g.playersMin || g.playersMax) && t.players(g.playersMin, g.playersMax),
      g.mdDays.length && g.mdDays.map(mdName).join(" "),
      g.principleIds.map(name).filter(Boolean).join(", "),
    ]
      .filter(Boolean)
      .join(" · ");
  };
  return (
    <section className="panel stack" aria-label={t.title}>
      <h2>{t.title}</h2>
      <p className="muted">{t.intro}</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {canEdit && (
        <div className="row">
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                const have = new Set(drills.map((d) => d.name.toLowerCase()));
                for (const e of libraryEntries([]))
                  if (!have.has(e.exercise.name.toLowerCase()))
                    await core.saveDrill(team.orgId, toDrillInput(e.exercise, e.category || null));
                await reload();
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {t.copyBase}
          </button>
        </div>
      )}
      {!drills.length && <p className="muted">{t.empty}</p>}
      {/* One notice with the count instead of a warning on every row. */}
      {drills.some((d) => !d.tags) && (
        <p className="notice warn">{t.untaggedSummary(drills.filter((d) => !d.tags).length)}</p>
      )}
      <table className="list">
        <tbody>
          {drills.map((d) => (
            <tr key={d.id}>
              <td>
                <b>{d.name}</b>
                <br />
                <span className="small muted">{summary(d)}</span>
                {usage.get(d.id) && (
                  <>
                    <br />
                    <span className="small drill-usage">
                      {t.usage(usage.get(d.id)!.uses, usage.get(d.id)!.lastUsed)}
                      {usage.get(d.id)!.rating && (
                        <span className={`badge rating-${usage.get(d.id)!.rating}`}>
                          {it.modules.train.sessionEdit.ratings[usage.get(d.id)!.rating!]}
                        </span>
                      )}
                    </span>
                  </>
                )}
              </td>
              <td className="muted">{d.minutes ? `${d.minutes}′` : ""}</td>
              {canEdit && (
                <td className="row tight end">
                  <button onClick={() => setEditing(d)}>{t.tags}</button>
                  <button
                    className="ghost danger"
                    aria-label={t.remove(d.name)}
                    onClick={async () => {
                      if (!(await askConfirm(t.confirmRemove(d.name), { action: it.ui.remove, danger: true }))) return;
                      await core.deleteDrill(d.id);
                      await reload();
                    }}
                  >
                    ✕
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {editing && (
        <TagsDialog drill={editing} principles={principles} onDone={reload} onClose={() => setEditing(null)} />
      )}
      {confirmDialog}
    </section>
  );
}
