/**
 * Trama Train · Settimana (block 5): the seven days with their MD label, matches and sessions of the
 * calendar, the template week of TrainMind, the session, the week's planned and real load and today's
 * readiness (wellness entered by the coach, with consent).
 * Shown only with a train right (the database refuses writes without it, read only when expired).
 */
import {
  addDays,
  daysForSlots,
  isoWeek,
  MD_INFO,
  mondayOf,
  readSessionDoc,
  weekChange,
  weekLoads,
  type Weekday,
} from "@mind/method";
import type { SessionInput } from "@mind/core-data";
import { useCallback, useEffect, useRef, useState } from "react";
import { it } from "../../it";
import { useEntitlement } from "../../rights";
import { core } from "../../store";
import { SuiteNav } from "../../SuiteNav";
import { ReadinessPanel } from "./Readiness";
import { localParts, today } from "../../team/dates";
import { useTeam } from "../../team/team";
import {
  addSession,
  createTemplateWeek,
  loadWeek,
  toWeekEvents,
  type TemplateOptions,
  type WeekData,
  type WeekItem,
} from "./week";

const t = it.modules.train;
const DAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];
const shortDate = (date: string) => {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
};
const mean = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

function TemplateDialog({
  week,
  onCreate,
  onClose,
}: {
  week: WeekData;
  onCreate: (o: TemplateOptions) => Promise<void>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const md = week.matchDay;
  const [days, setDays] = useState<Weekday[]>(md === null ? [1, 3, 4] : daysForSlots(3, md).filter((d) => d !== md));
  const [time, setTime] = useState("18:00");
  const [minutes, setMinutes] = useState("90");
  const [warmUp, setWarmUp] = useState("10");
  const [finalGame, setFinalGame] = useState("15");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="template-title">
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await onCreate({
              days,
              time,
              minutes: Number(minutes) || 90,
              warmUp: Number(warmUp) || 0,
              finalGame: Number(finalGame) || 0,
            });
            ref.current?.close();
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2 id="template-title">{t.templateTitle}</h2>
        <p className="muted">{t.templateIntro}</p>
        {md === null && <p className="notice">{t.noMatchDay}</p>}
        <fieldset className="days-pick">
          <legend>{t.templateDays}</legend>
          {DAYS.map((d) => (
            <label key={d} className="check">
              <input
                type="checkbox"
                checked={days.includes(d)}
                disabled={d === md}
                onChange={(e) => setDays(e.target.checked ? [...days, d].sort() : days.filter((x) => x !== d))}
              />
              {t.days[d]} {week.md[d] ?? ""}
            </label>
          ))}
        </fieldset>
        <div className="row">
          <label className="field">
            <span>{t.templateTime}</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
          <label className="field small">
            <span>{t.templateMinutes}</span>
            <input
              inputMode="numeric"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))}
            />
          </label>
          <label className="field small">
            <span>{t.templateWarmUp}</span>
            <input inputMode="numeric" value={warmUp} onChange={(e) => setWarmUp(e.target.value.replace(/\D/g, ""))} />
          </label>
          <label className="field small">
            <span>{t.templateFinal}</span>
            <input
              inputMode="numeric"
              value={finalGame}
              onChange={(e) => setFinalGame(e.target.value.replace(/\D/g, ""))}
            />
          </label>
        </div>
        <p className="muted">{t.templateSkip}</p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="row end">
          <button type="button" onClick={() => ref.current?.close()}>
            {it.cancel}
          </button>
          <button type="submit" className="primary" disabled={busy || !days.length}>
            {t.templateCreate}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function SessionPanel({
  item,
  canEdit,
  onChange,
  onClose,
}: {
  item: WeekItem;
  canEdit: boolean;
  onChange: () => void;
  onClose: () => void;
}) {
  const doc = readSessionDoc(item.session?.doc);
  const [error, setError] = useState("");
  const realRpe = mean(item.rpes);
  return (
    <section className="panel stack" aria-label={t.session}>
      <div className="row between">
        <h2>
          {item.session?.md && (
            <span className={`md-chip ${MD_INFO[item.session.md as keyof typeof MD_INFO]?.kind ?? ""}`}>
              {item.session.md}
            </span>
          )}{" "}
          {item.event.title ?? t.session}
        </h2>
        <button className="ghost" onClick={onClose}>
          {t.close}
        </button>
      </div>
      {item.session?.focus && (
        <p>
          <b>{t.focus}:</b> {item.session.focus}
        </p>
      )}
      <div className="row">
        <label className="field small">
          <span>{t.plannedRpe}</span>
          <select
            value={item.session?.plannedRpe ?? ""}
            disabled={!canEdit}
            onChange={async (e) => {
              setError("");
              try {
                await core.saveSession(item.event.id, {
                  md: (item.session?.md ?? null) as SessionInput["md"],
                  plannedRpe: e.target.value ? Number(e.target.value) : null,
                  focus: item.session?.focus ?? null,
                  doc: (item.session?.doc ?? null) as SessionInput["doc"],
                });
                onChange();
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          >
            <option value="">—</option>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <span className="muted">
          {t.realRpe}: {realRpe ?? "—"} · {t.present(item.present)}
        </span>
      </div>
      <h3>{t.exercises}</h3>
      {doc && doc.items.length ? (
        <ol className="exercises">
          {doc.items.map((e, k) => (
            <li key={k}>
              <span className="muted">{t.phases[e.phase as keyof typeof t.phases] ?? e.phase}</span> <b>{e.name}</b>{" "}
              <span className="muted">{t.minutes(e.minutes)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">{t.noExercises}</p>
      )}
      <p className="muted">
        {t.attendanceHint} <a href="#/squadra/calendario">{t.toCalendar}</a>
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {canEdit && (
        <div className="row end">
          <button
            className="ghost danger"
            onClick={async () => {
              if (!window.confirm(t.confirmDelete)) return;
              try {
                await core.deleteEvent(item.event.id);
                onClose();
                onChange();
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          >
            {t.deleteSession}
          </button>
        </div>
      )}
    </section>
  );
}

/** Planned and real load per day: two bars each, from the design tokens (CSS variables). */
function LoadChart({ planned, real }: { planned: number[]; real: number[] }) {
  const max = Math.max(1, ...planned, ...real);
  const W = 7 * 48;
  const H = 120;
  return (
    <svg className="load-chart" viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={t.loads}>
      {DAYS.map((d) => {
        const x = d * 48 + 8;
        const hp = (planned[d]! / max) * H;
        const hr = (real[d]! / max) * H;
        return (
          <g key={d}>
            <rect className="bar-planned" x={x} y={H - hp} width={14} height={hp} rx={2} />
            <rect className="bar-real" x={x + 16} y={H - hr} width={14} height={hr} rx={2} />
            <text x={x + 15} y={H + 14} textAnchor="middle" className="bar-label">
              {t.days[d]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function TrainPage() {
  const { team, loading: teamLoading } = useTeam();
  const right = useEntitlement("train");
  const [monday, setMonday] = useState(mondayOf(today()));
  const [week, setWeek] = useState<WeekData | null>(null);
  const [previous, setPrevious] = useState<WeekData | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [templating, setTemplating] = useState(false);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    if (!team) return;
    setError("");
    try {
      const [w, p] = await Promise.all([loadWeek(team, monday), loadWeek(team, addDays(monday, -7))]);
      setWeek(w);
      setPrevious(p);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [team, monday]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const canEdit = right.active;
  const loads = week ? weekLoads(toWeekEvents(week.items)) : null;
  const prevLoads = previous ? weekLoads(toWeekEvents(previous.items)) : null;
  const opened = week?.items.find((i) => i.event.id === open) ?? null;

  return (
    <div className="home">
      <SuiteNav current="train" />
      {teamLoading ? (
        <p className="muted pad">{it.modules.loading}</p>
      ) : !team ? (
        <section className="panel stack narrow">
          <h1 className="team-name">{t.title}</h1>
          <p>{t.noTeam}</p>
          <p>
            <a href="#/squadra">{t.toTeam}</a>
          </p>
        </section>
      ) : (
        <>
          <header className="top">
            <div className="stack tight">
              <h1 className="team-name">{t.title}</h1>
              <span className="muted">
                {team.name} · {t.weekOf(shortDate(monday), shortDate(addDays(monday, 6)), isoWeek(monday))}
              </span>
            </div>
            <div className="row">
              <button className="ghost" aria-label={t.prev} onClick={() => setMonday(addDays(monday, -7))}>
                ←
              </button>
              <button className="ghost" onClick={() => setMonday(mondayOf(today()))}>
                {t.thisWeek}
              </button>
              <button className="ghost" aria-label={t.next} onClick={() => setMonday(addDays(monday, 7))}>
                →
              </button>
              {canEdit && week && (
                <button className="primary" onClick={() => setTemplating(true)}>
                  {t.template}
                </button>
              )}
            </div>
          </header>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {week && (
            <div className="week">
              {DAYS.map((d) => {
                const date = addDays(monday, d);
                const md = week.md[d];
                const items = week.items.filter((i) => i.day === d);
                return (
                  <div key={d} className={`week-day${date === today() ? " today" : ""}`}>
                    <div className="week-day-head">
                      <b>{t.days[d]}</b> <span className="muted">{shortDate(date)}</span>
                      {md && <span className={`md-chip ${MD_INFO[md].kind}`}>{md}</span>}
                    </div>
                    {items.map((i) =>
                      i.event.kind === "match" ? (
                        <div key={i.event.id} className="week-card match">
                          <b>{t.match}</b>
                          {i.event.match?.opponent && <span>{t.vs(i.event.match.opponent)}</span>}
                          <span className="muted">{localParts(i.event.startsAt).time}</span>
                        </div>
                      ) : (
                        <button
                          key={i.event.id}
                          className={`week-card ${i.session?.md ? (MD_INFO[i.session.md as keyof typeof MD_INFO]?.kind ?? "") : ""}`}
                          onClick={() => setOpen(i.event.id)}
                        >
                          <b>{i.event.title ?? t.session}</b>
                          <span className="muted">
                            {localParts(i.event.startsAt).time}
                            {i.event.durationMin ? ` · ${t.minutes(i.event.durationMin)}` : ""}
                            {i.session?.plannedRpe ? ` · RPE ${i.session.plannedRpe}` : ""}
                          </span>
                          {i.present > 0 && <span className="muted">{t.present(i.present)}</span>}
                        </button>
                      ),
                    )}
                    {canEdit && md !== "MD" && !items.some((i) => i.event.kind === "training") && (
                      <button
                        className="add-session"
                        onClick={async () => {
                          try {
                            await addSession(team, week, d, { time: "18:00", minutes: 90, warmUp: 10, finalGame: 15 });
                            await reload();
                          } catch (e) {
                            setError((e as Error).message);
                          }
                        }}
                      >
                        + {t.addSession}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {opened && (
            <SessionPanel
              key={opened.event.id}
              item={opened}
              canEdit={canEdit}
              onChange={reload}
              onClose={() => setOpen(null)}
            />
          )}
          {loads && (
            <section className="panel stack" aria-label={t.loads}>
              <h2>{t.loads}</h2>
              <LoadChart planned={loads.planned} real={loads.real} />
              <div className="row load-legend">
                <span>
                  <i className="swatch bar-planned" /> {t.planned}: <b>{t.ua(loads.plannedWeek.load)}</b>
                </span>
                <span>
                  <i className="swatch bar-real" /> {t.real}: <b>{t.ua(loads.realWeek.load)}</b> ·{" "}
                  {t.change(prevLoads ? weekChange(loads.realWeek.load, prevLoads.realWeek.load) : null)}
                </span>
                <span>
                  {t.monotony}: {loads.realWeek.monotony?.toFixed(2) ?? "—"} · {t.strain}:{" "}
                  {loads.realWeek.strain ? Math.round(loads.realWeek.strain) : "—"}
                </span>
              </div>
            </section>
          )}
          <ReadinessPanel team={team} canEdit={canEdit} />
          {templating && week && (
            <TemplateDialog
              week={week}
              onClose={() => setTemplating(false)}
              onCreate={async (o) => {
                await createTemplateWeek(team, week, o);
                await reload();
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
