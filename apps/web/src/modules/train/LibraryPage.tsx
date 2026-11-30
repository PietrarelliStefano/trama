/**
 * The organisation's library of exercises (F2), as TrainMind's «Esercizi»: the club's exercises with the base
 * ones beside them, filters by origin («I miei», «Base») and category, new exercises and changes with the drawing,
 * «Crea con l'assistente», tags for the suggestions (principles, objective, load, players, MD days, categories).
 */
import {
  Button,
  EmptyState,
  Field,
  FieldRow,
  Menu,
  Input,
  Notice,
  Select,
  useConfirm,
  Section,
  AiButton,
} from "@trama/ui";
import type { Drill, DrillTags, DrillUsage, Principle, Team } from "@trama/core-data";
import { GAME_PHASES, mondayOf, type Exercise } from "@trama/method";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";
import { boardSvg, exerciseBoard, fromDrill, libraryEntries, sameNameDrill, toDrillInput } from "./exercises";
import { ExerciseDialog } from "./session/ExerciseDetail";
import { drawExercise, proposeExercise } from "./ai/aiClient";
import { aiContext, scrubNames } from "./ai/context";
import { describeExercise, draftExercise, withDrawing } from "./ai/drafts";
import { today } from "../../team/dates";
import { useAi } from "../../rights";

const BLANK: Exercise = {
  name: "",
  phase: "centrale",
  minutes: 15,
  space: "",
  players: "",
  description: "",
  principle: "",
  coaching: "",
};

function ExerciseThumb({ exercise }: { exercise: Exercise }) {
  const svg = useMemo(() => {
    const b = exerciseBoard(exercise);
    return b ? boardSvg(b, exercise.name) : null;
  }, [exercise]);
  return svg ? (
    <div className="drawing" dangerouslySetInnerHTML={{ __html: svg }} />
  ) : (
    <div className="drawing empty">{it.modules.train.sessionEdit.noDrawing}</div>
  );
}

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

/** The drawing of a drill, small (the board engine's SVG), or a quiet placeholder when it has none. */
function DrillThumb({ drill }: { drill: Drill }) {
  const svg = useMemo(() => {
    const board = exerciseBoard(fromDrill(drill));
    return board ? boardSvg(board, drill.name) : null;
  }, [drill]);
  return svg ? (
    <span className="drawing library-thumb" dangerouslySetInnerHTML={{ __html: svg }} />
  ) : (
    <span className="library-thumb empty" aria-hidden="true" />
  );
}

export function LibraryPage({ team, canEdit }: { team: Team; canEdit: boolean }) {
  const aiOn = useAi();
  const [askConfirm, confirmDialog] = useConfirm();
  const [drills, setDrills] = useState<Drill[] | null>(null);
  const [principles, setPrinciples] = useState<Principle[]>([]);
  // How often each exercise was used in sessions held, and the last rating (TrainMind's «usi» and «valutazione»).
  const [usage, setUsage] = useState<Map<string, DrillUsage>>(new Map());
  const [editing, setEditing] = useState<Drill | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [objective, setObjective] = useState("all");
  // TrainMind's «Tutti / I miei» plus the base exercises, and the category.
  const [origin, setOrigin] = useState<"all" | "mine" | "base">("all");
  const [category, setCategory] = useState("all");
  // The exercise open in the editor: a club's one (with its drill), or a new one.
  const [open, setOpen] = useState<{ exercise: Exercise; drill: Drill | null } | null>(null);
  const [ask, setAsk] = useState("");
  const [asking, setAsking] = useState(false);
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
    // Untagged drills are counted once in the notice above the grid, not on every card.
    if (!g) return "";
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
  const q = query.trim().toLowerCase();
  const shown = drills.filter(
    (d) =>
      origin !== "base" &&
      (category === "all" || (d.category ?? "") === category) &&
      (!q || d.name.toLowerCase().includes(q) || summary(d).toLowerCase().includes(q)) &&
      (objective === "all" ? true : objective === "none" ? !d.tags : d.tags?.objective === objective),
  );
  // The base exercises not yet in the club's library (TrainMind shows them beside the coach's own).
  const base = libraryEntries([]).filter(
    (e) =>
      origin !== "mine" &&
      objective === "all" &&
      !sameNameDrill(drills, e.exercise.name) &&
      (category === "all" || e.category === category) &&
      (!q || e.exercise.name.toLowerCase().includes(q)),
  );
  const categories = [
    ...new Set([...drills.map((d) => d.category ?? ""), ...libraryEntries([]).map((e) => e.category)].filter(Boolean)),
  ].sort();
  const saveOpen = async (e: Exercise) => {
    setError("");
    try {
      await core.saveDrill(
        team.orgId,
        toDrillInput(e, open?.drill?.category ?? null),
        open?.drill?.id ?? sameNameDrill(drills, e.name)?.id,
      );
      await reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const aiTools = {
    replace: async (e: Exercise, change: string): Promise<Exercise> => {
      const players = await core.listPlayers(team.id).catch(() => []);
      const draft = await proposeExercise(
        team.id,
        await aiContext(team, mondayOf(today())),
        scrubNames(it.modules.train.ai.replaceRequest(t.libraryWhere, describeExercise(e), change), players),
      );
      return draftExercise(draft, drills);
    },
    draw: async (e: Exercise): Promise<Exercise> =>
      withDrawing(e, await drawExercise(team.id, await aiContext(team, mondayOf(today())), describeExercise(e))),
  };
  return (
    <Section title={t.title} label={t.title} intro={t.intro}>
      {error && <Notice tone="error">{error}</Notice>}
      {canEdit && (
        <div className="row">
          <Button variant="primary" onClick={() => setOpen({ exercise: { ...BLANK }, drill: null })}>
            + {t.newExercise}
          </Button>
          <Button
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
          </Button>
        </div>
      )}
      {canEdit && aiOn.train && (
        // TrainMind's «Crea con l'assistente»: the AI drafts it, the coach checks it in the editor and saves it.
        <form
          className="ai-tools"
          onSubmit={async (x) => {
            x.preventDefault();
            setError("");
            setAsking(true);
            try {
              const players = await core.listPlayers(team.id).catch(() => []);
              const draft = await proposeExercise(
                team.id,
                await aiContext(team, mondayOf(today())),
                scrubNames(ask, players),
              );
              setOpen({ exercise: draftExercise(draft, drills), drill: null });
              setAsk("");
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setAsking(false);
            }
          }}
        >
          {/* FieldRow lines the button up with the field, not with its label. */}
          <FieldRow>
            <Field label={t.askAi} grow>
              <Input value={ask} placeholder={t.askAiHint} onChange={(x) => setAsk(x.target.value)} />
            </Field>
            <AiButton type="submit" disabled={asking || !ask.trim()}>
              {asking ? it.modules.train.ai.thinking : t.createWithAi}
            </AiButton>
          </FieldRow>
        </form>
      )}
      {!drills.length && !base.length && <EmptyState title={t.empty} />}
      {/* One notice with the count instead of a warning on every row. */}
      {drills.some((d) => !d.tags) && (
        <Notice tone="warn">{t.untaggedSummary(drills.filter((d) => !d.tags).length)}</Notice>
      )}
      {(drills.length > 0 || base.length > 0) && (
        <FieldRow>
          <Field label={t.origin}>
            <Select
              value={origin}
              onChange={(e) => setOrigin(e.target.value as "all" | "mine" | "base")}
              options={[
                { value: "all", label: t.originAll },
                { value: "mine", label: t.originMine },
                { value: "base", label: t.originBase },
              ]}
            />
          </Field>
          <Field label={t.category}>
            <Select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={[{ value: "all", label: t.allCategories }, ...categories.map((c) => ({ value: c, label: c }))]}
            />
          </Field>
          <Field label={t.search}>
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </Field>
          <Field label={t.filterObjective}>
            <Select
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              options={[
                { value: "all", label: t.allObjectives },
                ...(Object.keys(t.objectives) as (keyof typeof t.objectives)[]).map((k) => ({
                  value: k,
                  label: t.objectives[k],
                })),
                { value: "none", label: t.untagged },
              ]}
            />
          </Field>
          <span className="muted small">{t.shown(shown.length + base.length, drills.length + base.length)}</span>
        </FieldRow>
      )}
      {/* Plan 2.0, T7: a grid of drawings instead of a table of names. */}
      <ul className="library-grid">
        {shown.map((d) => {
          const u = usage.get(d.id);
          return (
            <li key={d.id} className="panel stack library-card">
              <DrillThumb drill={d} />
              <div className="stack tight">
                <b>
                  {d.name} {d.minutes ? <span className="muted">{d.minutes}′</span> : null}
                </b>
                {d.tags && <span className="small muted">{summary(d)}</span>}
                {u && (
                  <span className="small drill-usage">
                    {t.usage(u.uses, u.lastUsed)}
                    {u.rating && (
                      <span className={`badge rating-${u.rating}`}>
                        {it.modules.train.sessionEdit.ratings[u.rating]}
                      </span>
                    )}
                  </span>
                )}
              </div>
              {canEdit && (
                <div className="row tight">
                  <Button size="sm" onClick={() => setOpen({ exercise: fromDrill(d), drill: d })}>
                    {it.modules.train.sessionEdit.edit}
                  </Button>
                  <Button size="sm" onClick={() => setEditing(d)}>
                    {t.tags}
                  </Button>
                  <Menu
                    size="sm"
                    label={t.moreOf(d.name)}
                    items={[
                      {
                        label: it.ui.remove,
                        danger: true,
                        onSelect: async () => {
                          if (!(await askConfirm(t.confirmRemove(d.name), { action: it.ui.remove, danger: true })))
                            return;
                          await core.deleteDrill(d.id);
                          await reload();
                        },
                      },
                    ]}
                  />
                </div>
              )}
            </li>
          );
        })}
        {base.map((e) => (
          <li key={e.key} className="panel stack library-card">
            <ExerciseThumb exercise={e.exercise} />
            <div className="stack tight">
              <b>
                {e.exercise.name} <span className="muted">{e.exercise.minutes}′</span>
              </b>
              <span className="small muted">
                <span className="badge">{t.baseBadge}</span> {e.category}
              </span>
            </div>
            {canEdit && (
              <div className="row tight">
                <Button
                  size="sm"
                  onClick={async () => {
                    try {
                      await core.saveDrill(team.orgId, toDrillInput(e.exercise, e.category || null));
                      await reload();
                    } catch (err) {
                      setError((err as Error).message);
                    }
                  }}
                >
                  {t.addToMine}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {open && (
        <ExerciseDialog
          exercise={open.exercise}
          drills={drills}
          orgId={team.orgId}
          inLibrary
          onLibrary={() => void reload()}
          onClose={() => setOpen(null)}
          onSave={(e) => void saveOpen(e)}
          {...(canEdit && aiOn.train ? { aiTools } : {})}
        />
      )}
      {editing && (
        <TagsDialog drill={editing} principles={principles} onDone={reload} onClose={() => setEditing(null)} />
      )}
      {confirmDialog}
    </Section>
  );
}
