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
  timeOfDay,
  weekChange,
  weekLoads,
  type MdLabel,
  type TrainProfile,
  type Weekday,
} from "@trama/method";
import type { Team } from "@trama/core-data";
import { core } from "../../store";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AnimatePresence, motion, MotionConfig, type Variants } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { it } from "../../it";
import { useEntitlement } from "../../rights";
import { SuiteNav } from "../../SuiteNav";
import { FieldMode } from "./field/FieldMode";
import { PrintSession } from "./PrintSession";
import { ReadinessPanel } from "./Readiness";
import { SessionPanel, type SessionTab } from "./SessionPanel";
import { SessionPage } from "./session/SessionPage";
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
import { weekProfile } from "./profile";
import {
  Button,
  Drawer,
  EmptyState,
  Menu,
  MicrocycleProfile,
  Notice,
  PageHeader,
  Section,
  Split,
  Stat,
  StatGrid,
  TimeField,
} from "@trama/ui";
import { trainTabOf } from "./TrainTabs";
import { localParts, today } from "../../team/dates";
import { readReviewHref, readSessionHref } from "../../links";
import { useTeam } from "../../team/team";
import {
  addBlankSession,
  createTemplateWeek,
  loadWeek,
  patchWeekPlan,
  relabelWeek,
  staleLabels,
  toWeekEvents,
  type TemplateOptions,
  type WeekData,
} from "./week";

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
            <TimeField
              required
              value={time}
              onChange={(hm) => {
                setTime(hm);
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

/** Week change: the days slide in from the side the coach is moving to (explains which way time went). */
const weekSlide: Variants = {
  enter: (dir: number) => ({ opacity: 0, x: dir * 28 }),
  center: { opacity: 1, x: 0, transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] } },
  exit: (dir: number) => ({ opacity: 0, x: dir * -28, transition: { duration: 0.12 } }),
};

const Chevron = ({ left }: { left?: boolean }) =>
  left ? <ChevronLeft size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />;

/**
 * The tactical goal of the week, in view on the week as in TrainMind, saved by itself (when the field is left
 * and a moment after typing); the AI reads it.
 */
function WeekGoal({
  teamId,
  monday,
  canEdit,
  onError,
}: {
  teamId: string;
  monday: string;
  canEdit: boolean;
  onError: (message: string) => void;
}) {
  const [value, setValue] = useState<string | null>(null);
  const saved = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    let live = true;
    void core.listTrainWeeks(teamId, monday, monday).then(
      ([w]) => {
        if (!live) return;
        saved.current = w?.plan.goal ?? "";
        setValue(saved.current);
      },
      (e: Error) => onError(e.message),
    );
    return () => {
      live = false;
      clearTimeout(timer.current);
    };
  }, [teamId, monday, onError]);
  const save = (goal: string) => {
    clearTimeout(timer.current);
    if (goal === saved.current) return;
    saved.current = goal;
    patchWeekPlan(teamId, monday, { goal }).catch((e: Error) => onError(e.message));
  };
  if (value === null) return null;
  return (
    <label className="field week-goal">
      <span>{t.weekGoal}</span>
      <textarea
        rows={2}
        value={value}
        placeholder={t.weekGoalHint}
        disabled={!canEdit}
        onChange={(e) => {
          const v = e.target.value;
          setValue(v);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => save(v), 900);
        }}
        onBlur={(e) => save(e.target.value)}
      />
    </label>
  );
}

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
  // A link to one session (`#/settimana/seduta/<monday>/<id>[/modifica|/dopo]`, e.g. «Apri» in «Da fare» in Oggi):
  // its week, then the session open on that tab; `#/settimana/dopo-partita/<monday>`: that week with the match
  // review open. The address goes back to the week's.
  const wanted = useRef<string | null>(null);
  const [openTab, setOpenTab] = useState<{ id: string; tab: SessionTab } | null>(null);
  const [reviewAsked, setReviewAsked] = useState(false);
  useEffect(() => {
    const go = () => {
      const review = readReviewHref(location.hash);
      if (review) {
        setMonday(review);
        setOpen(null);
        setPlanOpen(true);
        setReviewAsked(true);
        history.replaceState(null, "", "#/settimana");
        return;
      }
      const m = readSessionHref(location.hash);
      if (!m) return;
      wanted.current = m.eventId;
      setOpenTab(m.tab ? { id: m.eventId, tab: m.tab } : null);
      setMonday(m.monday);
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
  // «Partita della settimana» in a side panel (plan 2.0, T5): opening it closes the session panel and back.
  const [planOpen, setPlanOpen] = useState(false);
  // The session just made by «+ Seduta»: it opens on «Modifica» and «Annulla» removes it (TrainMind's draft).
  const [freshId, setFreshId] = useState<string | null>(null);
  // The goal on the page is read again when the side panel changes the plan.
  const [goalVersion, setGoalVersion] = useState(0);
  useEffect(() => {
    if (open) setPlanOpen(false);
  }, [open]);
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
  // A session on its own page (plan 2.0, T6); `#/settimana/seduta/<monday>/<id>` still opens the panel in its week.
  const sessionPage = /^#\/settimana\/seduta\/(?!\d{4}-\d{2}-\d{2}\/)([\w-]+)$/.exec(location.hash)?.[1];
  if (sessionPage && team) return <SessionPage key={sessionPage} team={team} eventId={sessionPage} canEdit={canEdit} />;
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
            <PageHeader
              eyebrow={t.eyebrow(team.name)}
              title={t.title}
              meta={
                matchOfWeek || position ? (
                  <>
                    {matchOfWeek && t.towards(t.daysLong[matchOfWeek.day], matchOfWeek.event.match?.opponent ?? "")}
                    {matchOfWeek && position && " · "}
                    {position && it.modules.squad.standings.position(position.pos, position.points)}
                  </>
                ) : undefined
              }
              actions={
                <>
                  {week && (
                    <Button
                      aria-expanded={planOpen}
                      onClick={() => {
                        setOpen(null);
                        setPlanOpen(!planOpen);
                      }}
                    >
                      {it.modules.train.plan.title}
                    </Button>
                  )}
                  {canEdit && week && <Button onClick={() => setCopying(true)}>{t.copyOpen}</Button>}
                  {canEdit && <WeekDraftButton team={team} monday={monday} onApplied={() => void reload()} />}
                  {canEdit && (
                    <ShareButton
                      kind="week"
                      targetId={team.id}
                      label={it.modules.train.share.shareWeek}
                      options={[{ value: monday, label: "" }]}
                    />
                  )}
                  {/* The less frequent actions of the week («si sposta, non si toglie»). */}
                  {canEdit && week && <Menu items={[{ label: t.template, onSelect: () => setTemplating(true) }]} />}
                </>
              }
            />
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
              <Button variant="quiet" size="sm" onClick={() => goWeek(mondayOf(today()))}>
                {t.thisWeek}
              </Button>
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
            {error && <Notice tone="error">{error}</Notice>}
            {week?.compressed && <Notice tone="warn">{t.compressed}</Notice>}
            {canEdit && week && staleLabels(week).length > 0 && (
              <Notice tone="warn">
                {t.staleLabels(staleLabels(week).length)}{" "}
                <button
                  className="ghost small"
                  onClick={async () => {
                    try {
                      await relabelWeek(week);
                      await reload();
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  {t.relabel}
                </button>
              </Notice>
            )}
            {week && (
              <WeekGoal
                key={`${monday}:${goalVersion}`}
                teamId={team.id}
                monday={monday}
                canEdit={canEdit}
                onError={setError}
              />
            )}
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
                          {md === "MD" && !items.some((i) => i.event.kind === "match") && (
                            // The match of the week when the calendar does not have it yet (TrainMind's card).
                            <div className="week-card match">
                              <b>{t.match}</b>
                              <button
                                className="ghost small"
                                onClick={() => {
                                  setOpen(null);
                                  setPlanOpen(true);
                                }}
                              >
                                {t.matchNotInCalendar}
                              </button>
                            </div>
                          )}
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
                                {i.session?.outcome?.status === "done" && (
                                  <span className="badge">{it.modules.train.sessionEdit.held}</span>
                                )}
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
                                  // As TrainMind's «+ Seduta»: the day's MD and type, the team's time and length,
                                  // only the activation; the session opens to be built.
                                  const id = await addBlankSession(team, week, d, {
                                    time: timeOfDay(profile, d),
                                    minutes: profile.sessionMinutes,
                                    warmUp: profile.rules.activation ? profile.activation : 0,
                                    finalGame: profile.rules.finalGame ? profile.finalGame : 0,
                                  });
                                  await reload();
                                  setPlanOpen(false);
                                  setFreshId(id);
                                  setOpen(id);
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
                        key={opened.event.id}
                        item={opened}
                        {...(freshId === opened.event.id
                          ? { startTab: "edit" as const, fresh: true }
                          : openTab?.id === opened.event.id
                            ? { startTab: openTab.tab }
                            : {})}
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
              <EmptyState
                title={t.emptyWeek}
                text={t.emptyWeekHint}
                action={
                  canEdit ? (
                    <Button variant="primary" onClick={() => setTemplating(true)}>
                      {t.template}
                    </Button>
                  ) : undefined
                }
              />
            )}
            {/* Two columns: what was done and how the squad is on the left, what the week is for on the right. */}
            <Split
              wide
              aside={
                <>
                  <ReadinessPanel team={team} canEdit={canEdit} />
                </>
              }
            >
              <div className="stack">
                {loads && week && (
                  <Section
                    title={t.loads}
                    label={t.loads}
                    actions={
                      <span className="load-legend">
                        {t.planned}: <b>{t.ua(loads.plannedWeek.load)}</b> · {t.real}:{" "}
                        <b>{t.ua(loads.realWeek.load)}</b>
                      </span>
                    }
                  >
                    <p className="load-lead">
                      {loads.plannedWeek.load > 0
                        ? t.loadDone(Math.round((loads.realWeek.load / loads.plannedWeek.load) * 100))
                        : t.loadNone}
                    </p>
                    {/* The suite's signature: planned as the outline, done as the bar, the match in amber. */}
                    <MicrocycleProfile
                      days={weekProfile(week.md, loads.planned, loads.real, week.monday, today(), t.days)}
                    />
                    <StatGrid>
                      {/* On the planned load (TrainMind): it helps while planning, not only once the week is done. */}
                      <Stat
                        tone={changeWarn ? "warn" : "neutral"}
                        value={changeWarn ? `⚠ ${changeLabel}` : changeLabel}
                        label={changeWarn ? t.changeWarn : t.kpiChange}
                      />
                      <Stat
                        tone={(loads.plannedWeek.monotony ?? 0) > 2 ? "warn" : "neutral"}
                        value={
                          loads.plannedWeek.monotony ? loads.plannedWeek.monotony.toFixed(1).replace(".", ",") : "—"
                        }
                        label={t.kpiMonotony}
                      />
                      <Stat
                        value={loads.plannedWeek.strain ? Math.round(loads.plannedWeek.strain) : "—"}
                        label={t.strain}
                      />
                    </StatGrid>
                  </Section>
                )}
                <LoadTrend team={team} monday={monday} />
              </div>
            </Split>
            <Drawer
              open={planOpen && !!week}
              title={it.modules.train.plan.title}
              onClose={() => {
                setPlanOpen(false);
                setReviewAsked(false);
              }}
            >
              {week && (
                <WeekPlanPanel
                  team={team}
                  monday={monday}
                  week={week}
                  canEdit={canEdit}
                  inPanel
                  startReviewing={reviewAsked}
                  onReviewClosed={() => setReviewAsked(false)}
                  onGoal={() => setGoalVersion((v) => v + 1)}
                  onMatchDay={async () => {
                    // As TrainMind: the sessions take the MD label of their day for the new match day.
                    try {
                      await relabelWeek(await loadWeek(team, monday));
                      await reload();
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                />
              )}
            </Drawer>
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
