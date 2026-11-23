/**
 * Trama Train · Settimana (block 5): the seven days with their MD label, matches and sessions of the
 * calendar, the template week of TrainMind, the session, the week's planned and real load and today's
 * readiness (wellness entered by the coach, with consent).
 * Shown only with a train right (the database refuses writes without it, read only when expired).
 */
import {
  addDays,
  daysForSlots,
  DEFAULT_PROFILE,
  isoWeek,
  mainOf,
  MD_INFO,
  mondayOf,
  overCompressedCap,
  readSessionDoc,
  weekChange,
  weekLoads,
  type MdLabel,
  type TrainProfile,
  type Weekday,
} from "@trama/method";
import type { Team } from "@trama/core-data";
import { core } from "../../store";
import { AnimatePresence, motion, MotionConfig, type Variants } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { it } from "../../it";
import { useEntitlement } from "../../rights";
import { SuiteNav } from "../../SuiteNav";
import { FieldMode } from "./field/FieldMode";
import { PrintSession } from "./PrintSession";
import { ReadinessPanel } from "./Readiness";
import { SessionPanel } from "./SessionPanel";
import { ShareButton } from "./ShareButton";
import { setChatWeek, WEEK_CHANGED_EVENT } from "./ai/chatStore";
import { WEEK_DRAFT_EVENT, WeekDraftButton } from "./ai/WeekDraftPanel";
import { GameModel } from "./GameModel";
import { LibraryPage } from "./LibraryPage";
import { PlayersPage } from "./PlayersPage";
import { SeasonPage } from "./SeasonPage";
import { loadSeasonData, seasonAt, type SeasonData } from "./season";
import { MethodPage } from "./MethodPage";
import { WeekCopyDialog } from "./WeekCopy";
import { moveSession } from "./weekTools";
import { WeekPlanPanel } from "./WeekPlan";
import { trainTabOf } from "./TrainTabs";
import { localParts, today } from "../../team/dates";
import { useTeam } from "../../team/team";
import { addSession, createTemplateWeek, loadWeek, toWeekEvents, type TemplateOptions, type WeekData } from "./week";

const t = it.modules.train;
const DAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];
const shortDate = (date: string) => {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
};

function TemplateDialog({
  week,
  profile,
  onCreate,
  onClose,
}: {
  week: WeekData;
  /** Warm-up and final game from the team's method (Train › Metodo). */
  profile: TrainProfile;
  onCreate: (o: TemplateOptions, remember: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const md = week.matchDay;
  // The team's usual week (Train › Metodo) when set, as TrainMind's settings; otherwise three days around the match.
  const [days, setDays] = useState<Weekday[]>(
    profile.trainingDays.length
      ? (profile.trainingDays.filter((d) => d !== md) as Weekday[])
      : md === null
        ? [1, 3, 4]
        : daysForSlots(3, md).filter((d) => d !== md),
  );
  const [time, setTime] = useState(Object.values(profile.times)[0] ?? "18:00");
  const [minutes, setMinutes] = useState(String(profile.sessionMinutes));
  const busyDays = week.items.filter((i) => i.event.kind === "training").length;
  // The settings stay for the next time (Train › Metodo), as TrainMind kept them in the team's settings.
  const [remember, setRemember] = useState(true);
  // Changing the time here sets it for every chosen day; otherwise each day keeps its own (Metodo).
  const [timeEdited, setTimeEdited] = useState(false);
  const [replace, setReplace] = useState(busyDays > 0);
  const [warmUp, setWarmUp] = useState(String(profile.rules.activation ? profile.activation : 0));
  const [finalGame, setFinalGame] = useState(String(profile.rules.finalGame ? profile.finalGame : 0));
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
            await onCreate(
              {
                days,
                time,
                times: Object.fromEntries(days.map((d) => [d, timeEdited ? time : (profile.times[String(d)] ?? time)])),
                replace,
                minutes: Number(minutes) || 90,
                warmUp: Number(warmUp) || 0,
                finalGame: Number(finalGame) || 0,
              },
              remember,
            );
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
            <input
              type="time"
              value={time}
              onChange={(e) => {
                setTime(e.target.value);
                setTimeEdited(true);
              }}
            />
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
        {busyDays > 0 && (
          <label className="row tight">
            <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
            {t.templateReplace}
          </label>
        )}
        <p className="muted">{replace ? t.templateReplaceNote : t.templateSkip}</p>
        <label className="row tight">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          {t.templateRemember}
        </label>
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

/** Planned and real load per day: two bars each, from the design tokens (CSS variables). */
/** Loads of the last weeks (TrainMind's multi-week chart): planned and real UA, monotony. */
function LoadTrend({ team, monday }: { team: Team; monday: string }) {
  const [weeks, setWeeks] = useState<{ monday: string; planned: number; real: number; monotony: number | null }[]>([]);
  useEffect(() => {
    let live = true;
    const mondays = Array.from({ length: TREND_WEEKS }, (_, i) => addDays(monday, -7 * (TREND_WEEKS - 1 - i)));
    void Promise.all(mondays.map((m) => loadWeek(team, m).catch(() => null))).then((list) => {
      if (!live) return;
      setWeeks(
        list.flatMap((w, i) => {
          if (!w || !w.items.length) return [];
          const l = weekLoads(toWeekEvents(w.items), w.matchDay);
          return [
            {
              monday: mondays[i]!,
              planned: Math.round(l.plannedWeek.load),
              real: Math.round(l.realWeek.load),
              monotony: l.realWeek.monotony,
            },
          ];
        }),
      );
    });
    return () => {
      live = false;
    };
  }, [team, monday]);
  if (weeks.length < 2) return null;
  const max = Math.max(1, ...weeks.flatMap((w) => [w.planned, w.real]));
  const W = TREND_WEEKS * 56;
  const H = 110;
  return (
    <section className="panel stack" aria-label={t.trend}>
      <h2>{t.trend}</h2>
      <svg className="load-chart" viewBox={`0 0 ${W} ${H + 32}`} role="img" aria-label={t.trend}>
        {weeks.map((w, k) => {
          const x = (TREND_WEEKS - weeks.length + k) * 56 + 8;
          const hp = (w.planned / max) * H;
          const hr = (w.real / max) * H;
          return (
            <g key={w.monday}>
              <rect className="bar-planned" x={x} y={H - hp} width={18} height={hp} rx={2}>
                <title>{`${t.planned}: ${t.ua(w.planned)}`}</title>
              </rect>
              <rect className="bar-real" x={x + 20} y={H - hr} width={18} height={hr} rx={2}>
                <title>{`${t.real}: ${t.ua(w.real)}`}</title>
              </rect>
              <text x={x + 19} y={H + 13} textAnchor="middle" className="bar-label">
                {shortDate(w.monday)}
              </text>
              <text
                x={x + 19}
                y={H + 27}
                textAnchor="middle"
                className={`bar-label${(w.monotony ?? 0) > 2 ? " warn-text" : ""}`}
              >
                {w.monotony ? w.monotony.toFixed(1) : "—"}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="muted small">{t.trendNote}</p>
    </section>
  );
}

const TREND_WEEKS = 6;

function LoadChart({ planned, real, todayIdx }: { planned: number[]; real: number[]; todayIdx: number }) {
  const max = Math.max(1, ...planned, ...real);
  const COL = 64;
  const W = 7 * COL;
  const H = 132;
  const grow = (d: number) => ({
    initial: { scaleY: 0 },
    animate: { scaleY: 1 },
    transition: { duration: 0.45, delay: 0.05 + d * 0.04, ease: [0.22, 1, 0.36, 1] as const },
    style: { originY: 1, transformBox: "fill-box" as const },
  });
  return (
    <svg className="load-chart" viewBox={`0 0 ${W} ${H + 22}`} role="img" aria-label={t.loads}>
      {[0.5, 1].map((f) => (
        <line key={f} className="load-grid" x1={0} x2={W} y1={H - f * H} y2={H - f * H} />
      ))}
      <line className="load-base" x1={0} x2={W} y1={H} y2={H} />
      {DAYS.map((d) => {
        const x = d * COL + COL / 2;
        const hp = (planned[d]! / max) * H;
        const hr = (real[d]! / max) * H;
        return (
          <g key={d} className={d === todayIdx ? "is-today" : undefined}>
            {hp > 0 && (
              <motion.rect className="bar-planned" x={x - 15} y={H - hp} width={30} height={hp} {...grow(d)}>
                <title>{`${t.days[d]} · ${t.planned}: ${t.ua(planned[d]!)}`}</title>
              </motion.rect>
            )}
            {hr > 0 && (
              <motion.rect className="bar-real" x={x - 8} y={H - hr} width={16} height={hr} {...grow(d + 1)}>
                <title>{`${t.days[d]} · ${t.real}: ${t.ua(real[d]!)}`}</title>
              </motion.rect>
            )}
            <text x={x} y={H + 16} textAnchor="middle" className="bar-label">
              {t.days[d]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Week change: the days slide in from the side the coach is moving to (explains which way time went). */
const weekSlide: Variants = {
  enter: (dir: number) => ({ opacity: 0, x: dir * 28 }),
  center: { opacity: 1, x: 0, transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] } },
  exit: (dir: number) => ({ opacity: 0, x: dir * -28, transition: { duration: 0.12 } }),
};

const Chevron = ({ left }: { left?: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className="icon">
    <path d={left ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} />
  </svg>
);

export default function TrainPage() {
  const { team, loading: teamLoading } = useTeam();
  const right = useEntitlement("train");
  const [monday, setMonday] = useState(mondayOf(today()));
  const [week, setWeek] = useState<WeekData | null>(null);
  const [previous, setPrevious] = useState<WeekData | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [dir, setDir] = useState(0);
  const goWeek = (to: string) => {
    setDir(to > monday ? 1 : to < monday ? -1 : 0);
    setMonday(to);
  };
  // A link to one session (`#/settimana/seduta/<monday>/<id>`, e.g. from «Da fare» in Oggi): its week, then the
  // session open; the address goes back to the week's.
  const wanted = useRef<string | null>(null);
  useEffect(() => {
    const go = () => {
      const m = /^#\/settimana\/seduta\/(\d{4}-\d{2}-\d{2})\/([\w-]+)/.exec(location.hash);
      if (!m) return;
      wanted.current = m[2]!;
      setMonday(m[1]!);
      history.replaceState(null, "", "#/settimana");
    };
    go();
    addEventListener("hashchange", go);
    return () => removeEventListener("hashchange", go);
  }, []);
  useEffect(() => {
    if (wanted.current && week?.items.some((i) => i.event.id === wanted.current)) {
      setOpen(wanted.current);
      wanted.current = null;
    }
  }, [week]);
  // The session sheet: Esc closes it (not while one of its own dialogs is open), focus goes back to the card.
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  // The assistant (mounted by the shell on every page) talks about the week open here.
  useEffect(() => setChatWeek(monday), [monday]);
  // A week drafted by the assistant is about the whole week: the sheet steps aside to show it.
  useEffect(() => {
    const close = () => setOpen(null);
    addEventListener(WEEK_DRAFT_EVENT, close);
    return () => removeEventListener(WEEK_DRAFT_EVENT, close);
  }, []);
  useEffect(() => {
    if (!open && opener.current) {
      opener.current.focus();
      opener.current = null;
    }
  }, [open]);
  const [templating, setTemplating] = useState(false);
  const [copying, setCopying] = useState(false);
  // Drag and drop of a session onto another day.
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropDay, setDropDay] = useState<number | null>(null);
  const [error, setError] = useState("");

  const tabNowForData = trainTabOf(location.hash);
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
  // The assistant changed the sessions (staff actions): the week shows them at once.
  useEffect(() => {
    const on = () => void reload();
    addEventListener(WEEK_CHANGED_EVENT, on);
    return () => removeEventListener(WEEK_CHANGED_EVENT, on);
  }, [reload]);
  // Read the week again when coming back from the field mode, a print page or another tab.
  const hashNow = location.hash;
  useEffect(() => {
    if (!/^#\/settimana\/(campo|stampa|stagione|modello|metodo|libreria|giocatori)/.test(hashNow)) void reload();
  }, [reload, hashNow]);

  const canEdit = right.active;
  // The team's method (warm-up, final game) and the league position (TrainMind's «In classifica»).
  const [profile, setProfile] = useState<TrainProfile>(DEFAULT_PROFILE);
  const [position, setPosition] = useState<{ pos: number; points: number } | null>(null);
  useEffect(() => {
    if (!team || tabNowForData !== "week") return;
    void core.getTrainProfile(team.id).then(setProfile, () => setProfile(DEFAULT_PROFILE));
    void core.getStandings(team.id).then(
      (s) => {
        const i = s?.rows.findIndex((r) => r.ours) ?? -1;
        setPosition(s && i >= 0 ? { pos: i + 1, points: s.rows[i]!.points } : null);
      },
      () => setPosition(null),
    );
  }, [team, tabNowForData]);
  const [seasonData, setSeasonData] = useState<SeasonData | null>(null);
  // Read again when coming back from the season or the game model (same page, other tab).
  const tabNow = trainTabOf(location.hash);
  useEffect(() => {
    if (team && tabNow === "week") void loadSeasonData(team).then(setSeasonData, () => setSeasonData(null));
  }, [team, tabNow]);
  const weekCycle = seasonData ? seasonAt(seasonData, monday).cycle : null;
  const loads = week ? weekLoads(toWeekEvents(week.items), week.matchDay) : null;
  const prevLoads = previous ? weekLoads(toWeekEvents(previous.items), previous.matchDay) : null;
  const opened = week?.items.find((i) => i.event.id === open) ?? null;
  const matchOfWeek = week?.items.find((i) => i.event.kind === "match") ?? null;

  // As TrainMind: what is planned against what was done the week before, with a warning beyond ±15%.
  const change = loads && prevLoads ? weekChange(loads.plannedWeek.load, prevLoads.realWeek.load) : null;
  const changeWarn = change !== null && Math.abs(change) > 15;
  const changeLabel = change === null ? "—" : `${change > 0 ? "+" : ""}${change}%`;
  const print = /^#\/settimana\/stampa\/([\w-]+)/.exec(location.hash)?.[1];
  if (print && team) return <PrintSession team={team} eventId={print} />;
  const field = /^#\/settimana\/campo\/([\w-]+)/.exec(location.hash)?.[1];
  if (field && team) return <FieldMode team={team} eventId={field} />;
  const tab = tabNow;
  if (tab === "players" && team && /\/stampa$/.test(location.hash))
    return <PlayersPage team={team} canEdit={canEdit} />;
  if (tab !== "week")
    return (
      <div className="home">
        <SuiteNav current="train" />
        {team ? (
          <>
            <header className="top">
              <div>
                <div className="eyebrow">{t.eyebrow(team.name)}</div>
                <h1 className="team-name">{t.tabs[tab === "model" ? "method" : tab]}</h1>
              </div>
            </header>
            {tab === "library" ? (
              <LibraryPage team={team} canEdit={canEdit} />
            ) : tab === "players" ? (
              <PlayersPage team={team} canEdit={canEdit} />
            ) : tab === "method" || tab === "model" ? (
              // One section: the game model (principles) and the method the AI reads.
              <>
                <GameModel team={team} canEdit={canEdit} />
                <MethodPage team={team} canEdit={canEdit} />
              </>
            ) : (
              <SeasonPage team={team} canEdit={canEdit} />
            )}
          </>
        ) : (
          <p className="muted pad">{teamLoading ? it.modules.loading : t.noTeam}</p>
        )}
      </div>
    );

  return (
    <MotionConfig reducedMotion="user">
      <div className={`home week-page${opened ? " sheet-open" : ""}`}>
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
            <header className="top week-top">
              <div className="stack tight">
                <div className="eyebrow">{t.eyebrow(team.name)}</div>
                <h1 className="team-name">{t.title}</h1>
                {(matchOfWeek || position) && (
                  <span className="muted">
                    {matchOfWeek && t.towards(t.daysLong[matchOfWeek.day], matchOfWeek.event.match?.opponent ?? "")}
                    {matchOfWeek && position && " · "}
                    {position && it.modules.squad.standings.position(position.pos, position.points)}
                  </span>
                )}
              </div>
              <div className="row week-actions">
                {canEdit && week && (
                  <button className="primary" onClick={() => setTemplating(true)}>
                    {t.template}
                  </button>
                )}
                {canEdit && week && <button onClick={() => setCopying(true)}>{t.copyOpen}</button>}
                {canEdit && <WeekDraftButton team={team} monday={monday} onApplied={() => void reload()} />}
                {canEdit && (
                  <ShareButton
                    kind="week"
                    targetId={team.id}
                    label={it.modules.train.share.shareWeek}
                    options={[{ value: monday, label: "" }]}
                  />
                )}
              </div>
            </header>
            <div className="week-bar">
              <div className="week-switch" role="group" aria-label={t.weekNav}>
                <button aria-label={t.prev} onClick={() => goWeek(addDays(monday, -7))}>
                  <Chevron left />
                </button>
                <AnimatePresence mode="popLayout" initial={false} custom={dir}>
                  <motion.span
                    key={monday}
                    className="week-switch-label"
                    custom={dir}
                    variants={weekSlide}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    aria-live="polite"
                  >
                    <b>{t.weekNo(isoWeek(monday))}</b>
                    <span>{t.range(shortDate(monday), shortDate(addDays(monday, 6)))}</span>
                  </motion.span>
                </AnimatePresence>
                <button aria-label={t.next} onClick={() => goWeek(addDays(monday, 7))}>
                  <Chevron />
                </button>
              </div>
              <button className="ghost this-week" onClick={() => goWeek(mondayOf(today()))}>
                {t.thisWeek}
              </button>
              {weekCycle && (
                <p className="cycle-line">
                  <span className="badge">{t.cycleChip(weekCycle.name)}</span>{" "}
                  {weekCycle.principles
                    .map((c) => seasonData?.principles.find((p) => p.id === c.principleId)?.name)
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {week?.compressed && <p className="notice warn">{t.compressed}</p>}
            <div className="week-stage">
              <AnimatePresence mode="popLayout" initial={false} custom={dir}>
                {week && (
                  <motion.div
                    key={week.monday}
                    className="week"
                    custom={dir}
                    variants={weekSlide}
                    initial="enter"
                    animate="center"
                    exit="exit"
                  >
                    {DAYS.map((d) => {
                      const date = addDays(week.monday, d);
                      const md = week.md[d];
                      const items = week.items.filter((i) => i.day === d);
                      const isToday = date === today();
                      return (
                        <div
                          key={d}
                          className={`week-day${isToday ? " today" : ""}${md === "MD" ? " matchday" : ""}${dropDay === d ? " tu-drop-target" : ""}`}
                          aria-current={isToday ? "date" : undefined}
                          // A session dragged onto another day moves there (same time; the MD label follows).
                          onDragOver={(e) => {
                            if (!dragging || !canEdit || items.some((i) => i.event.kind === "match")) return;
                            e.preventDefault();
                            setDropDay(d);
                          }}
                          onDragLeave={() => setDropDay((x) => (x === d ? null : x))}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDropDay(null);
                            const moving = week.items.find((i) => i.event.id === dragging);
                            setDragging(null);
                            if (!moving || moving.day === d) return;
                            void moveSession(moving, week, d).then(reload, (err: Error) => setError(err.message));
                          }}
                        >
                          <div className="week-day-head">
                            <span className="wd">{t.days[d]}</span>
                            <span className="dnum">{Number(date.slice(8))}</span>
                            {isToday && <span className="today-tag">{t.todayTag}</span>}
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
                                draggable={canEdit}
                                onDragStart={(e) => {
                                  e.dataTransfer.effectAllowed = "move";
                                  setDragging(i.event.id);
                                }}
                                onDragEnd={() => {
                                  setDragging(null);
                                  setDropDay(null);
                                }}
                                className={`week-card tu-draggable ${i.session?.md ? (MD_INFO[i.session.md as keyof typeof MD_INFO]?.kind ?? "") : ""}${open === i.event.id ? " open" : ""}`}
                                aria-expanded={open === i.event.id}
                                onClick={(e) => {
                                  opener.current = e.currentTarget;
                                  setOpen(i.event.id);
                                }}
                              >
                                {open === i.event.id && (
                                  <motion.span
                                    layoutId="week-open"
                                    className="open-mark"
                                    transition={{ type: "spring", stiffness: 500, damping: 40 }}
                                  />
                                )}
                                <b>{i.event.title ?? t.session}</b>
                                {week.compressed &&
                                  overCompressedCap(
                                    (i.session?.md ?? null) as MdLabel | null,
                                    i.session?.plannedRpe ?? null,
                                    i.event.durationMin,
                                  ) && <span className="warn-text small">⚠ {t.overCap}</span>}
                                <span className="muted card-meta">
                                  {localParts(i.event.startsAt).time}
                                  {i.event.durationMin ? ` · ${t.minutes(i.event.durationMin)}` : ""}
                                </span>
                                {i.session?.plannedRpe ? (
                                  <span className="rpe">
                                    <span className="rpe-meter" aria-hidden="true">
                                      <i style={{ width: `${i.session.plannedRpe * 10}%` }} />
                                    </span>
                                    RPE {i.session.plannedRpe}
                                  </span>
                                ) : null}
                                {i.present > 0 && <span className="muted card-meta">{t.present(i.present)}</span>}
                                {(() => {
                                  // The first exercises on the card, as TrainMind's week (the session at a glance).
                                  const doc = readSessionDoc(i.session?.doc);
                                  const items = doc ? mainOf(doc).items : [];
                                  return items.length ? (
                                    <ul className="card-exercises">
                                      {items.slice(0, 4).map((e, k) => (
                                        <li key={e.id ?? k}>{e.name}</li>
                                      ))}
                                      {items.length > 4 && (
                                        <li className="muted">{t.moreExercises(items.length - 4)}</li>
                                      )}
                                    </ul>
                                  ) : null;
                                })()}
                              </button>
                            ),
                          )}
                          {canEdit && md !== "MD" && !items.some((i) => i.event.kind === "training") && (
                            <button
                              className="add-session"
                              onClick={async () => {
                                try {
                                  await addSession(team, week, d, {
                                    time: "18:00",
                                    minutes: 90,
                                    warmUp: profile.rules.activation ? profile.activation : 0,
                                    finalGame: profile.rules.finalGame ? profile.finalGame : 0,
                                  });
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
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <AnimatePresence>
              {opened && (
                <motion.aside
                  key="session-sheet"
                  className="session-sheet"
                  aria-label={t.session}
                  initial={{ x: "100%", opacity: 0.6 }}
                  animate={{ x: 0, opacity: 1, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } }}
                  exit={{ x: "100%", opacity: 0.6, transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={opened.event.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0, transition: { duration: 0.18 } }}
                      exit={{ opacity: 0, transition: { duration: 0.1 } }}
                    >
                      <SessionPanel
                        item={opened}
                        team={team}
                        canEdit={canEdit}
                        onChange={reload}
                        onClose={() => setOpen(null)}
                        week={week}
                      />
                    </motion.div>
                  </AnimatePresence>
                </motion.aside>
              )}
            </AnimatePresence>
            {week && !week.items.length && (
              <section className="panel stack empty-state">
                <h2>{t.emptyWeek}</h2>
                <p className="muted">{t.emptyWeekHint}</p>
                <div>
                  <a className="button ghost" href="#/squadra/calendario">
                    {it.home.toCalendar}
                  </a>
                </div>
              </section>
            )}
            {/* Two columns: what was done and how the squad is on the left, what the week is for on the right. */}
            <div className="home-cols">
              <div className="stack">
                {loads && (
                  <section className="panel stack" aria-label={t.loads}>
                    <div className="row between">
                      <h2>{t.loads}</h2>
                      <div className="row load-legend">
                        <span>
                          <i className="swatch bar-planned" /> {t.planned}: <b>{t.ua(loads.plannedWeek.load)}</b>
                        </span>
                        <span>
                          <i className="swatch bar-real" /> {t.real}: <b>{t.ua(loads.realWeek.load)}</b>
                        </span>
                      </div>
                    </div>
                    <p className="load-lead">
                      {loads.plannedWeek.load > 0
                        ? t.loadDone(Math.round((loads.realWeek.load / loads.plannedWeek.load) * 100))
                        : t.loadNone}
                    </p>
                    <LoadChart
                      planned={loads.planned}
                      real={loads.real}
                      todayIdx={DAYS.findIndex((d) => addDays(monday, d) === today())}
                    />
                    <div className="kpis">
                      {/* On the planned load (TrainMind): it helps while planning, not only once the week is done. */}
                      <div className={`kpi${changeWarn ? " warn" : ""}`} title={changeWarn ? t.changeWarn : undefined}>
                        <b>
                          {changeWarn && (
                            <span className="warn-icon" aria-hidden="true">
                              ⚠{" "}
                            </span>
                          )}
                          {changeLabel}
                        </b>
                        <span>{changeWarn ? t.changeWarn : t.kpiChange}</span>
                      </div>
                      <div className={`kpi${(loads.plannedWeek.monotony ?? 0) > 2 ? " warn" : ""}`}>
                        <b>
                          {loads.plannedWeek.monotony ? loads.plannedWeek.monotony.toFixed(1).replace(".", ",") : "—"}
                        </b>
                        <span>{t.kpiMonotony}</span>
                      </div>
                      <div className="kpi">
                        <b>{loads.plannedWeek.strain ? Math.round(loads.plannedWeek.strain) : "—"}</b>
                        <span>{t.strain}</span>
                      </div>
                    </div>
                  </section>
                )}
                <ReadinessPanel team={team} canEdit={canEdit} />
                <LoadTrend team={team} monday={monday} />
              </div>
              <div className="stack">
                {week && <WeekPlanPanel team={team} monday={monday} week={week} canEdit={canEdit} />}
              </div>
            </div>
            {copying && week && (
              <WeekCopyDialog team={team} week={week} onDone={() => void reload()} onClose={() => setCopying(false)} />
            )}
            {templating && week && (
              <TemplateDialog
                week={week}
                profile={profile}
                onClose={() => setTemplating(false)}
                onCreate={async (o, remember) => {
                  await createTemplateWeek(team, week, o);
                  if (remember) {
                    // Days, times, length, warm-up and final game become the team's (Train › Metodo).
                    const next: TrainProfile = {
                      ...profile,
                      trainingDays: [...o.days],
                      times: {
                        ...profile.times,
                        ...Object.fromEntries(o.days.map((d) => [String(d), o.times?.[d] ?? o.time])),
                      },
                      sessionMinutes: o.minutes,
                      activation: o.warmUp || profile.activation,
                      finalGame: o.finalGame || profile.finalGame,
                      rules: { ...profile.rules, activation: o.warmUp > 0, finalGame: o.finalGame > 0 },
                    };
                    setProfile(await core.saveTrainProfile(team.id, next).catch(() => next));
                  }
                  await reload();
                }}
              />
            )}
          </>
        )}
      </div>
    </MotionConfig>
  );
}
