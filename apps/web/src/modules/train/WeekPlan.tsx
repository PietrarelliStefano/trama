/**
 * The week's match (parity with TrainMind's week): system for the match, opponent's system, tactical idea,
 * goal, state and goal of the group, goalkeeping coach; after the match «Com'è andata?» with the coach's
 * review and the AI's analysis of what to train next week, which the next week's proposal reads.
 */
import { Select, useConflict, useToast } from "@trama/ui";
import type { Team, TrainWeek } from "@trama/core-data";
import {
  addDays,
  EMPTY_WEEK_PLAN,
  GAME_PHASES,
  IDEA_OUTCOMES,
  readReview,
  type MatchReview,
  type TrainProfile,
  type WeekPlan,
} from "@trama/method";
import { useEffect, useRef, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";
import { today } from "../../team/dates";
import { analyzeReview } from "./ai/aiClient";
import { aiContext } from "./ai/context";
import { patchWeek, patchWeekPlan, type WeekData } from "./week";
import { saveOrAsk } from "../../conflicts";
import { useReloadOnReturn } from "../../saveOnLeave";
import { useAi } from "../../rights";

const t = it.modules.train.plan;
const r = it.modules.train.review;
const phaseLabel = it.modules.train.model.phases;
const days = it.modules.train.days;
const daysLong = it.modules.train.daysLong;

const EMPTY_REVIEW: MatchReview = {
  goalsFor: null,
  goalsAgainst: null,
  rpe: null,
  groupState: "",
  idea: null,
  ideaNote: "",
  phases: {},
  worked: "",
  failed: "",
  goals: "",
  notes: "",
  date: "",
  ai: null,
};

const numOrNull = (v: string) => (v.trim() === "" ? null : Number(v));

function ReviewDialog({
  team,
  monday,
  week,
  plan,
  initial,
  canEdit,
  onSaved,
  onClose,
}: {
  team: Team;
  monday: string;
  week: WeekData;
  plan: WeekPlan;
  initial: MatchReview | null;
  canEdit: boolean;
  onSaved: (week: TrainWeek) => void;
  onClose: () => void;
}) {
  const [askConflict, conflictDialog] = useConflict();
  const ref = useRef<HTMLDialogElement>(null);
  const match = week.items.find((i) => i.event.kind === "match")?.event ?? null;
  const [v, setV] = useState<MatchReview>(
    initial ?? {
      ...EMPTY_REVIEW,
      goalsFor: match?.match?.goalsFor ?? null,
      goalsAgainst: match?.match?.goalsAgainst ?? null,
    },
  );
  const [busy, setBusy] = useState(false);
  const aiOn = useAi();
  const [error, setError] = useState("");
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const set = (patch: Partial<MatchReview>) => setV({ ...v, ...patch });
  /** Saves on the review read when the dialog opened (C2): changed meanwhile elsewhere, the coach chooses. */
  const base = useRef(initial);
  const save = async (review: MatchReview): Promise<MatchReview | null> => {
    const clean = readReview({ ...review, date: review.date || today() })!;
    const r = await saveOrAsk(() => patchWeek(team.id, monday, { review: clean }, { review: base.current }), {
      ask: askConflict,
      message: it.conflicts.week,
      keep: () => patchWeek(team.id, monday, { review: clean }),
      reload: async () => {
        const [w] = await core.listTrainWeeks(team.id, monday, monday);
        base.current = w?.review ?? null;
        if (w?.review) setV(w.review);
        if (w) onSaved(w);
      },
    });
    if (r.kind === "reloaded") return null;
    base.current = clean;
    setV(clean);
    onSaved(r.value);
    return clean;
  };
  const ro = !canEdit;
  return (
    <dialog ref={ref} className="wide" onClose={onClose} aria-labelledby="review-title">
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          try {
            if (await save(v)) ref.current?.close();
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <header className="stack tight">
          {match?.match?.opponent && <span className="muted">{r.against(match.match.opponent)}</span>}
          <h2 id="review-title">{r.title}</h2>
        </header>
        <div className="row">
          <label className="field small">
            <span>{r.goalsFor}</span>
            <input
              type="number"
              min={0}
              value={v.goalsFor ?? ""}
              disabled={ro}
              onChange={(e) => set({ goalsFor: numOrNull(e.target.value) })}
            />
          </label>
          <label className="field small">
            <span>{r.goalsAgainst}</span>
            <input
              type="number"
              min={0}
              value={v.goalsAgainst ?? ""}
              disabled={ro}
              onChange={(e) => set({ goalsAgainst: numOrNull(e.target.value) })}
            />
          </label>
          <label className="field small">
            <span>{r.rpe}</span>
            <input
              type="number"
              min={0}
              max={10}
              step={0.5}
              value={v.rpe ?? ""}
              disabled={ro}
              onChange={(e) => set({ rpe: numOrNull(e.target.value) })}
            />
          </label>
          <label className="field">
            <span>{r.groupState}</span>
            <Select value={v.groupState} disabled={ro} onChange={(e) => set({ groupState: e.target.value })}>
              {t.groupStates.map((s) => (
                <option key={s} value={s}>
                  {s || t.notIndicated}
                </option>
              ))}
            </Select>
          </label>
        </div>
        {plan.idea && (
          <div className="review-analysis">
            <span className="muted small">{r.preparedIdea}</span>
            <p>{plan.idea}</p>
          </div>
        )}
        <div className="row">
          <label className="field small">
            <span>{r.ideaWorked}</span>
            <Select
              value={v.idea ?? ""}
              disabled={ro}
              onChange={(e) => set({ idea: (e.target.value || null) as MatchReview["idea"] })}
            >
              <option value="">—</option>
              {IDEA_OUTCOMES.map((o) => (
                <option key={o} value={o}>
                  {r.ideaOutcomes[o]}
                </option>
              ))}
            </Select>
          </label>
          <label className="field grow">
            <span>{r.why}</span>
            <input
              value={v.ideaNote}
              placeholder={r.whyHint}
              disabled={ro}
              onChange={(e) => set({ ideaNote: e.target.value })}
            />
          </label>
        </div>
        <fieldset className="stack tight review-phases">
          <legend className="muted small">{r.phases}</legend>
          {GAME_PHASES.map((ph) => {
            const x = v.phases[ph] ?? { vote: null, note: "" };
            const put = (patch: Partial<typeof x>) => set({ phases: { ...v.phases, [ph]: { ...x, ...patch } } });
            return (
              <div key={ph} className="row tight">
                <span className="review-phase-name">{phaseLabel[ph]}</span>
                <Select
                  aria-label={r.vote(phaseLabel[ph])}
                  value={x.vote ?? ""}
                  disabled={ro}
                  onChange={(e) => put({ vote: numOrNull(e.target.value) })}
                >
                  <option value="">—</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </Select>
                <input
                  className="grow"
                  aria-label={r.noteOf(phaseLabel[ph])}
                  value={x.note}
                  disabled={ro}
                  onChange={(e) => put({ note: e.target.value })}
                />
              </div>
            );
          })}
        </fieldset>
        {(
          [
            ["worked", r.worked],
            ["failed", r.failed],
            ["goals", r.goals],
            ["notes", r.notes],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="field">
            <span>{label}</span>
            <textarea rows={2} value={v[k]} disabled={ro} onChange={(e) => set({ [k]: e.target.value })} />
          </label>
        ))}
        <p className="muted small">{r.minutesNote}</p>
        {v.ai && (
          <section className="review-analysis stack tight" aria-label={r.analysis}>
            <h3>{r.analysis}</h3>
            <p>{v.ai.summary}</p>
            {v.ai.priorities.length > 0 && (
              <>
                <b>{r.priorities}</b>
                <ol>
                  {v.ai.priorities.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ol>
              </>
            )}
            {v.ai.goal && (
              <p>
                <b>{r.nextGoal}:</b> {v.ai.goal}
              </p>
            )}
            {v.ai.load && (
              <p>
                <b>{r.load}:</b> {v.ai.load}
              </p>
            )}
            {v.ai.guidance && (
              <p>
                <b>{r.guidance}:</b> {v.ai.guidance}
              </p>
            )}
          </section>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="row end">
          {canEdit && aiOn.train && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  const saved = await save(v);
                  if (!saved) return;
                  const ai = await analyzeReview(team.id, await aiContext(team, monday));
                  await save({ ...saved, ai });
                } catch (err) {
                  setError((err as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? r.analyzing : r.analyze}
            </button>
          )}
          <button type="button" className="ghost" onClick={() => ref.current?.close()}>
            {r.close}
          </button>
          {canEdit && (
            <button className="primary" type="submit">
              {r.save}
            </button>
          )}
        </div>
      </form>
      {conflictDialog}
    </dialog>
  );
}

export function WeekPlanPanel({
  team,
  monday,
  week,
  canEdit,
  inPanel = false,
  onGoal,
  onMatchDay,
  startReviewing = false,
  onReviewClosed,
}: {
  /** Opened from a link to the review (`#/settimana/dopo-partita/<monday>`): the dialog opens once the week is read. */
  startReviewing?: boolean;
  onReviewClosed?: () => void;
  /** Inside the side panel of the week (plan 2.0, T5): the panel already carries the title. */
  inPanel?: boolean;
  /** The goal of the week changed here («Usa come obiettivo»): the week page reads it again. */
  onGoal?: () => void;
  /** The match day of the week changed: the week relabels its sessions and reloads. */
  onMatchDay?: () => void | Promise<void>;
  team: Team;
  monday: string;
  week: WeekData;
  canEdit: boolean;
}) {
  const [profile, setProfile] = useState<TrainProfile | null>(null);
  const [stored, setStored] = useState<TrainWeek | null>(null);
  const [last, setLast] = useState<TrainWeek | null>(null);
  const [plan, setPlan] = useState<WeekPlan>(EMPTY_WEEK_PLAN);
  const toast = useToast();
  const [error, setError] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [readFor, setReadFor] = useState<string | null>(null);
  const [askConflict, conflictDialog] = useConflict();
  /** The week as stored now, in place of what was read (C2: «Ricarica», back on the page). */
  const reloadStored = async () => {
    const [w] = await core.listTrainWeeks(team.id, monday, monday);
    setStored(w ?? null);
    setPlan(w?.plan ?? EMPTY_WEEK_PLAN);
  };
  /** Fields of the plan on what was read (C2): changed meanwhile elsewhere, the coach chooses; null = reloaded. */
  const savePlan = async (patch: Partial<WeekPlan>): Promise<TrainWeek | null> => {
    const r = await saveOrAsk(() => patchWeekPlan(team.id, monday, patch, stored?.plan ?? EMPTY_WEEK_PLAN), {
      ask: askConflict,
      message: it.conflicts.week,
      keep: () => patchWeekPlan(team.id, monday, patch),
      reload: reloadStored,
    });
    return r.kind === "saved" ? r.value : null;
  };

  useEffect(() => {
    let live = true;
    void Promise.all([core.getTrainProfile(team.id), core.listTrainWeeks(team.id, addDays(monday, -7), monday)]).then(
      ([p, weeks]) => {
        if (!live) return;
        const here = weeks.find((w) => w.weekStart === monday) ?? null;
        setProfile(p);
        setStored(here);
        setLast(weeks.find((w) => w.weekStart === addDays(monday, -7)) ?? null);
        setPlan(here?.plan ?? EMPTY_WEEK_PLAN);
        setReadFor(monday);
      },
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [team.id, monday]);

  const match = week.items.find((i) => i.event.kind === "match");
  useEffect(() => {
    if (startReviewing && readFor === monday && week.monday === monday) setReviewing(true);
  }, [startReviewing, readFor, monday, week.monday]);
  const trainingDays = [...new Set(week.items.filter((i) => i.event.kind === "training").map((i) => i.day))].sort();
  const ro = !canEdit;
  const set = (patch: Partial<WeekPlan>) => {
    setPlan({ ...plan, ...patch });
  };
  const lastAi = last?.review?.ai;
  const calendarMatch = week.items.find((i) => i.event.kind === "match");
  const choice = plan.matchDay ?? null;
  const setMatchDay = async (value: string) => {
    setError("");
    const matchDay = value === "" ? null : value === "rest" ? ("rest" as const) : Number(value);
    try {
      const saved = await savePlan({ matchDay });
      if (!saved) return;
      setStored(saved);
      setPlan({ ...plan, matchDay: saved.plan.matchDay ?? null });
      await onMatchDay?.();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  // Back on the page with nothing typed here: what another device saved is read again.
  useReloadOnReturn(reloadStored, JSON.stringify(plan) !== JSON.stringify(stored?.plan ?? EMPTY_WEEK_PLAN));

  return (
    <section className={`stack week-plan${inPanel ? "" : " panel"}`} aria-label={t.title}>
      <div className="row spread">
        {!inPanel && <h2>{t.title}</h2>}
        {match && (
          <button onClick={() => setReviewing(true)}>
            {stored?.review ? t.reviewed(stored.review.goalsFor, stored.review.goalsAgainst) : t.review}
          </button>
        )}
      </div>
      {lastAi && (lastAi.goal || lastAi.priorities.length > 0) && (
        <div className="callout stack tight">
          <span className="muted small">{t.fromLastMatch}</span>
          {lastAi.priorities.length > 0 && <p>{lastAi.priorities.join(" · ")}</p>}
          {lastAi.goal && (
            <p>
              <b>{lastAi.goal}</b>{" "}
              {canEdit && plan.goal !== lastAi.goal && (
                <button
                  className="ghost small"
                  onClick={async () => {
                    try {
                      const saved = await patchWeekPlan(team.id, monday, { goal: lastAi.goal });
                      setPlan({ ...plan, goal: saved.plan.goal });
                      onGoal?.();
                    } catch (err) {
                      setError((err as Error).message);
                    }
                  }}
                >
                  {t.useGoal}
                </button>
              )}
            </p>
          )}
        </div>
      )}
      <label className="field">
        <span>{t.matchDay}</span>
        {calendarMatch ? (
          <span className="muted">
            {t.matchFromCalendar(daysLong[calendarMatch.day] ?? "", calendarMatch.event.match?.opponent ?? "")}
          </span>
        ) : (
          <Select
            value={choice === null ? "" : String(choice)}
            disabled={ro}
            onChange={(e) => void setMatchDay(e.target.value)}
          >
            <option value="">
              {week.teamMatchDay === null ? t.matchDayNone : t.matchDayUsual(daysLong[week.teamMatchDay] ?? "")}
            </option>
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <option key={d} value={d}>
                {daysLong[d]}
              </option>
            ))}
            <option value="rest">{t.matchDayRest}</option>
          </Select>
        )}
      </label>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          try {
            // The goal (on the week page) and the match day (saved at once) are not this form's: kept as stored.
            const { goal: _g, matchDay: _m, ...fields } = plan;
            const saved = await savePlan(fields);
            if (!saved) return;
            setStored(saved);
            setPlan(saved.plan);
            toast(t.saved, "ok");
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <div className="row">
          <label className="field small">
            <span>{t.matchSystem}</span>
            <Select value={plan.matchSystem} disabled={ro} onChange={(e) => set({ matchSystem: e.target.value })}>
              <option value="">{t.undecided}</option>
              {[...new Set([...(profile?.systems.map((s) => s.name) ?? []), plan.matchSystem].filter(Boolean))].map(
                (s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ),
              )}
            </Select>
          </label>
          <label className="field small">
            <span>{t.opponentSystem}</span>
            <input
              value={plan.opponentSystem}
              disabled={ro}
              onChange={(e) => set({ opponentSystem: e.target.value })}
            />
          </label>
        </div>
        <label className="field">
          <span>{t.idea}</span>
          <textarea
            rows={2}
            value={plan.idea}
            placeholder={t.ideaHint}
            disabled={ro}
            onChange={(e) => set({ idea: e.target.value })}
          />
        </label>
        <div className="row">
          <label className="field small">
            <span>{t.groupState}</span>
            <Select value={plan.groupState} disabled={ro} onChange={(e) => set({ groupState: e.target.value })}>
              {t.groupStates.map((s) => (
                <option key={s} value={s}>
                  {s || t.notIndicated}
                </option>
              ))}
            </Select>
          </label>
          <label className="field">
            <span>{t.groupGoal}</span>
            <input value={plan.groupGoal} disabled={ro} onChange={(e) => set({ groupGoal: e.target.value })} />
          </label>
        </div>
        {profile && profile.goalkeeperCoach === "sometimes" && trainingDays.length > 0 && (
          <fieldset className="stack tight">
            <legend className="muted small">{t.goalkeeperDays}</legend>
            <div className="row">
              {trainingDays.map((d) => {
                const current = plan.goalkeeperDays ?? profile.goalkeeperDays;
                return (
                  <label key={d} className="row tight">
                    <input
                      type="checkbox"
                      checked={current.includes(d)}
                      disabled={ro}
                      onChange={(e) =>
                        set({
                          goalkeeperDays: e.target.checked ? [...current, d].sort() : current.filter((x) => x !== d),
                        })
                      }
                    />
                    {days[d]}
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
        <label className="field">
          <span>{t.notes}</span>
          <textarea rows={2} value={plan.notes} disabled={ro} onChange={(e) => set({ notes: e.target.value })} />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {canEdit && (
          <div className="row">
            <button type="submit">{t.save}</button>
          </div>
        )}
      </form>
      {reviewing && (
        <ReviewDialog
          team={team}
          monday={monday}
          week={week}
          plan={plan}
          initial={stored?.review ?? null}
          canEdit={canEdit}
          onSaved={(w) => setStored((s) => ({ ...w, plan: s?.plan ?? w.plan }))}
          onClose={() => {
            setReviewing(false);
            onReviewClosed?.();
          }}
        />
      )}
      {conflictDialog}
    </section>
  );
}
