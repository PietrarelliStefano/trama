/**
 * The season of a team (F1): cycles on a timeline, each with goals and up to 6 highlighted principles
 * (weight 1–3), and the coverage of the principles in the cycle: minutes of exercise per principle from
 * the sessions of the calendar, highlighted principles first.
 */
import { Button, DateField, Drawer, isoToDmy, Notice, Section, useConfirm, useToast } from "@trama/ui";
import type { Cycle, Season, Team } from "@trama/core-data";
import {
  addDays,
  buildSeasonTemplate,
  GAME_PHASES,
  mondayOf,
  proposeCycles,
  readSeasonTemplate,
  seasonDates,
  templateCycles,
  type CoverageRow,
} from "@trama/method";
import { useCallback, useEffect, useRef, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";
import { useSaveOnLeave } from "../../saveOnLeave";
import { today } from "../../team/dates";
import { coverageBetween, loadSeasonData, seasonAt, type SeasonData } from "./season";
import { SeenInMatches } from "./SeenInMatches";

const t = it.modules.train.season;
const shortDate = (date: string) => {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
};
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1;

function NewSeason({ team, onDone }: { team: Team; onDone: () => void }) {
  const dates = seasonDates(team.season) ?? { startsOn: `${today().slice(0, 4)}-07-01`, endsOn: "" };
  const [name, setName] = useState(team.season);
  const [startsOn, setStartsOn] = useState(dates.startsOn);
  const [endsOn, setEndsOn] = useState(dates.endsOn);
  const [weeks, setWeeks] = useState("4");
  const [error, setError] = useState("");
  return (
    <form
      className="panel stack narrow"
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        try {
          const s = await core.saveSeason(team.id, { name, startsOn, endsOn });
          const n = Number(weeks);
          if (n > 0)
            for (const [k, c] of proposeCycles(startsOn, endsOn, n).entries())
              await core.saveCycle(s.id, { name: t.cycleName(k + 1), ...c });
          onDone();
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <h2>{t.newTitle}</h2>
      <p className="muted">{t.newIntro}</p>
      <div className="row">
        <label className="field small">
          <span>{t.name}</span>
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field small">
          <span>{t.from}</span>
          <DateField required value={startsOn} onChange={setStartsOn} />
        </label>
        <label className="field small">
          <span>{t.to}</span>
          <DateField required value={endsOn} onChange={setEndsOn} />
        </label>
        <label className="field small">
          <span>{t.cycleWeeks}</span>
          <select value={weeks} onChange={(e) => setWeeks(e.target.value)}>
            <option value="0">{t.noCycles}</option>
            {[3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {t.weeks(n)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row end">
        <button type="submit" className="primary">
          {t.create}
        </button>
      </div>
    </form>
  );
}

function CycleEditor({
  cycle,
  data,
  canEdit,
  onChange,
}: {
  cycle: Cycle;
  data: SeasonData;
  canEdit: boolean;
  onChange: () => void;
}) {
  const [askConfirm, confirmDialog] = useConfirm();
  const [name, setName] = useState(cycle.name);
  const [startsOn, setStartsOn] = useState(cycle.startsOn);
  const [endsOn, setEndsOn] = useState(cycle.endsOn);
  const [goals, setGoals] = useState(cycle.goals ?? "");
  const [chosen, setChosen] = useState(cycle.principles);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const dirty = useRef(false);
  const edit =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      dirty.current = true;
      set(v);
    };
  const toggle = (id: string, on: boolean) =>
    edit(setChosen)(on ? [...chosen, { principleId: id, weight: 2 }] : chosen.filter((c) => c.principleId !== id));
  // Plan 2.0, T7: the cycle saves by itself a moment after the last change (no «Salva il ciclo»).
  const changed = useRef(onChange);
  changed.current = onChange;
  // Also at once when the page is hidden, closed or left: the last change is never lost.
  const values = useRef({ name, startsOn, endsOn, goals, principles: chosen });
  values.current = { name, startsOn, endsOn, goals, principles: chosen };
  const flush = () => {
    if (!dirty.current) return;
    dirty.current = false;
    setError("");
    core.saveCycle(cycle.seasonId, values.current, cycle.id).then(
      () => {
        toast(t.saved, "ok");
        changed.current();
      },
      (err: Error) => setError(err.message),
    );
  };
  useSaveOnLeave(flush);
  useEffect(() => {
    if (!dirty.current) return;
    const timer = setTimeout(flush, 700);
    return () => clearTimeout(timer);
  }, [name, startsOn, endsOn, goals, chosen, cycle.seasonId, cycle.id, toast]);
  const nameOf = (id: string) => data.principles.find((p) => p.id === id)?.name ?? "—";
  return (
    <Section
      title={cycle.name}
      label={t.cycle}
      actions={
        canEdit && (
          <Button size="sm" onClick={() => setOpen(true)}>
            {t.editCycle}
          </Button>
        )
      }
    >
      <dl className="tu-details method-summary">
        <div>
          <dt className="muted small">{t.dates}</dt>
          <dd>
            {isoToDmy(cycle.startsOn)} – {isoToDmy(cycle.endsOn)}
          </dd>
        </div>
        {cycle.goals && (
          <div>
            <dt className="muted small">{t.goals}</dt>
            <dd>{cycle.goals}</dd>
          </div>
        )}
        <div>
          <dt className="muted small">{t.highlighted(cycle.principles.length)}</dt>
          <dd>{cycle.principles.map((c) => nameOf(c.principleId)).join(" · ") || "—"}</dd>
        </div>
      </dl>
      {error && <Notice tone="error">{error}</Notice>}
      <Drawer open={open} title={cycle.name} onClose={() => setOpen(false)}>
        <div className="row">
          <label className="field grow">
            <span>{t.name}</span>
            <input disabled={!canEdit} value={name} onChange={(e) => edit(setName)(e.target.value)} />
          </label>
          <label className="field small">
            <span>{t.from}</span>
            <DateField disabled={!canEdit} value={startsOn} onChange={edit(setStartsOn)} />
          </label>
          <label className="field small">
            <span>{t.to}</span>
            <DateField disabled={!canEdit} value={endsOn} onChange={edit(setEndsOn)} />
          </label>
        </div>
        <label className="field">
          <span>{t.goals}</span>
          <textarea rows={2} disabled={!canEdit} value={goals} onChange={(e) => edit(setGoals)(e.target.value)} />
        </label>
        <h3>{t.highlighted(chosen.length)}</h3>
        {!data.principles.length && (
          <p className="muted">
            {t.noModel} <a href="#/settimana/modello">{t.toModel}</a>
          </p>
        )}
        <div className="model">
          {GAME_PHASES.map((phase) => {
            const list = data.principles.filter((p) => p.phase === phase);
            if (!list.length) return null;
            return (
              <fieldset key={phase} className="model-phase">
                <legend>{it.modules.train.model.phases[phase]}</legend>
                {list.map((p) => {
                  const c = chosen.find((x) => x.principleId === p.id);
                  return (
                    <div key={p.id} className={`row tight pick${p.parentId ? " sub" : ""}`}>
                      <label className="check grow">
                        <input
                          type="checkbox"
                          disabled={!canEdit || (!c && chosen.length >= 6)}
                          checked={!!c}
                          onChange={(e) => toggle(p.id, e.target.checked)}
                        />
                        {p.name}
                      </label>
                      {c && (
                        <select
                          aria-label={t.weight(p.name)}
                          disabled={!canEdit}
                          value={c.weight}
                          onChange={(e) =>
                            edit(setChosen)(
                              chosen.map((x) =>
                                x.principleId === p.id ? { ...x, weight: Number(e.target.value) } : x,
                              ),
                            )
                          }
                        >
                          {[1, 2, 3].map((w) => (
                            <option key={w} value={w}>
                              {t.weightLabel(w)}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })}
              </fieldset>
            );
          })}
        </div>
        {canEdit && (
          <div className="row">
            <Button
              variant="quiet"
              onClick={async () => {
                if (!(await askConfirm(t.confirmDelete(cycle.name), { action: it.ui.remove, danger: true }))) return;
                await core.deleteCycle(cycle.id);
                setOpen(false);
                onChange();
              }}
            >
              {t.deleteCycle}
            </Button>
          </div>
        )}
      </Drawer>
      {confirmDialog}
    </Section>
  );
}

function Coverage({ team, cycle, data, canEdit }: { team: Team; cycle: Cycle; data: SeasonData; canEdit: boolean }) {
  const [result, setResult] = useState<{ rows: CoverageRow[]; unmatched: number; total: number } | null>(null);
  useEffect(() => {
    setResult(null);
    void coverageBetween(team, cycle.startsOn, cycle.endsOn, data.principles, cycle.principles).then(setResult);
  }, [team, cycle, data.principles]);
  if (!result) return null;
  const name = (id: string) => data.principles.find((p) => p.id === id)?.name ?? "—";
  const shown = result.rows
    .filter((r) => r.weight > 0 || r.total > 0)
    .filter((r) => !data.principles.find((p) => p.id === r.principleId)?.parentId || r.weight > 0)
    .sort((a, b) => b.weight - a.weight || b.total - a.total);
  const max = Math.max(1, ...shown.map((r) => r.total));
  return (
    <>
      <section className="panel stack" aria-label={t.coverage}>
        <h2>{t.coverage}</h2>
        <p className="muted">{t.coverageIntro(Math.round(result.total))}</p>
        {!shown.length && <p className="muted">{t.noCoverage}</p>}
        <ul className="coverage">
          {shown.map((r) => (
            <li key={r.principleId} className={r.weight ? "highlighted" : ""}>
              <span className="cov-name">
                {name(r.principleId)}
                {r.weight > 0 && <span className="badge">{t.weightLabel(r.weight)}</span>}
              </span>
              <span className="cov-bar">
                <i style={{ width: `${(r.total / max) * 100}%` }} />
              </span>
              <span className="cov-min">{t.minutes(r.total)}</span>
            </li>
          ))}
        </ul>
        {result.unmatched > 0 && <p className="muted small">{t.unmatched(Math.round(result.unmatched))}</p>}
      </section>
      <SeenInMatches
        team={team}
        principles={data.principles}
        trained={new Map(result.rows.map((r) => [r.principleId, r.total]))}
        canEdit={canEdit}
      />
    </>
  );
}

/** Imports a `trama-season/1` template into the season: principles reused by phase and name, cycles after the last one. */
async function importTemplate(team: Team, season: Season, data: SeasonData, raw: unknown): Promise<number> {
  const tpl = readSeasonTemplate(raw);
  if (!tpl) throw new Error(t.badTemplate);
  const ids = new Map<string, string>();
  const known = [...data.principles];
  // Parents first, so sub-principles find them.
  for (const p of [...tpl.principles].sort((a, b) => Number(!!a.parent) - Number(!!b.parent))) {
    const parentId = p.parent ? (ids.get(p.parent) ?? null) : null;
    const same = known.find(
      (x) => x.phase === p.phase && x.name.toLowerCase() === p.name.toLowerCase() && x.parentId === parentId,
    );
    if (same) ids.set(p.key, same.id);
    else {
      const made = await core.savePrinciple(team.orgId, {
        phase: p.phase,
        name: p.name,
        parentId,
        description: p.description ?? null,
      });
      known.push(made);
      ids.set(p.key, made.id);
    }
  }
  const last = season.cycles.at(-1);
  const cycles = templateCycles(tpl, last ? addDays(last.endsOn, 1) : season.startsOn, season.endsOn);
  for (const c of cycles)
    await core.saveCycle(season.id, {
      name: c.name,
      startsOn: c.startsOn,
      endsOn: c.endsOn,
      goals: c.goals,
      principles: c.principles
        .filter((x) => ids.has(x.key))
        .map((x) => ({ principleId: ids.get(x.key)!, weight: x.weight })),
    });
  return cycles.length;
}

export function SeasonPage({ team, canEdit }: { team: Team; canEdit: boolean }) {
  const [data, setData] = useState<SeasonData | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const reload = useCallback(() => loadSeasonData(team).then(setData, (e: Error) => setError(e.message)), [team]);
  useEffect(() => {
    void reload();
  }, [reload]);
  if (error)
    return (
      <p className="error pad" role="alert">
        {error}
      </p>
    );
  if (!data) return <p className="muted pad">{it.modules.loading}</p>;
  const now = today();
  const { season: current, cycle: currentCycle } = seasonAt(data, now);
  const season: Season | undefined = current ?? data.seasons.at(-1);
  if (!season) return canEdit ? <NewSeason team={team} onDone={reload} /> : <p className="muted pad">{t.none}</p>;
  const cycle = season.cycles.find((c) => c.id === selected) ?? currentCycle ?? season.cycles[0] ?? null;
  const total = days(season.startsOn, season.endsOn);
  const last = season.cycles.at(-1);
  const nextStart = last ? addDays(last.endsOn, 1) : mondayOf(season.startsOn);
  return (
    <>
      <section className="panel stack" aria-label={t.title}>
        <div className="row between">
          <h2>
            {t.title} {season.name}
          </h2>
          <span className="muted">
            {shortDate(season.startsOn)} – {shortDate(season.endsOn)}
          </span>
        </div>
        <div className="row">
          <button
            onClick={() => {
              const tpl = buildSeasonTemplate(`${team.name} ${season.name}`, data.principles, season.cycles);
              const a = document.createElement("a");
              a.href = URL.createObjectURL(new Blob([JSON.stringify(tpl, null, 2)], { type: "application/json" }));
              a.download = t.templateFile;
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            }}
          >
            {t.exportTemplate}
          </button>
          {canEdit && (
            <label className="button">
              {t.importTemplate}
              <input
                type="file"
                accept="application/json,.json"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  try {
                    const n = await importTemplate(team, season, data, JSON.parse(await f.text()));
                    setNotice(t.imported(n));
                    await reload();
                  } catch (err) {
                    setError(err instanceof SyntaxError ? t.badTemplate : (err as Error).message);
                  }
                }}
              />
            </label>
          )}
        </div>
        {notice && <p className="notice">{notice}</p>}
        <div className="timeline" role="list">
          {season.cycles.map((c) => (
            <button
              key={c.id}
              role="listitem"
              className={`cycle${c.id === cycle?.id ? " on" : ""}${c.id === currentCycle?.id ? " now" : ""}`}
              style={{
                left: `${((days(season.startsOn, c.startsOn) - 1) / total) * 100}%`,
                width: `${(days(c.startsOn, c.endsOn) / total) * 100}%`,
              }}
              title={`${c.name} · ${shortDate(c.startsOn)} – ${shortDate(c.endsOn)}`}
              onClick={() => setSelected(c.id)}
            >
              {c.name}
            </button>
          ))}
          {now >= season.startsOn && now <= season.endsOn && (
            <i className="today-mark" style={{ left: `${((days(season.startsOn, now) - 1) / total) * 100}%` }} />
          )}
        </div>
        {canEdit && nextStart <= season.endsOn && (
          <div className="row">
            <button
              onClick={async () => {
                const [c] = proposeCycles(nextStart, season.endsOn, 4);
                if (!c) return;
                const made = await core.saveCycle(season.id, { name: t.cycleName(season.cycles.length + 1), ...c });
                setSelected(made.id);
                await reload();
              }}
            >
              + {t.addCycle}
            </button>
          </div>
        )}
      </section>
      {cycle && (
        <>
          <CycleEditor key={cycle.id} cycle={cycle} data={data} canEdit={canEdit} onChange={reload} />
          <Coverage team={team} cycle={cycle} data={data} canEdit={canEdit} />
        </>
      )}
    </>
  );
}
