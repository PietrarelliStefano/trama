/**
 * The week designed by the AI, as TrainMind's «Progetta il microciclo»: the coach chooses the sessions to design,
 * the players expected each day, the goalkeeping coach, the state and goal of the group, a free idea and binding
 * requests; the proposal is checked against the requests (asked once more when it does not keep them) and applied
 * with a confirmation, never over a session already done, at the team's times, with activation and final game.
 * The assistant can ask for it with what was agreed in the chat (event `trama:week-draft`, TrainMind's applyPlan).
 */
import { Button, Dialog, useConfirm, Section } from "@trama/ui";
import type { Drill, Team } from "@trama/core-data";
import {
  addDays,
  DEFAULT_PROFILE,
  EMPTY_WEEK_PLAN,
  timeOfDay,
  type Exercise,
  type TrainProfile,
  type WeekPlan,
} from "@trama/method";
import { useEffect, useState } from "react";
import type { WeekDraft } from "../../../../api/_ai/contract";
import { it } from "../../../it";
import { core } from "../../../store";
import { today } from "../../../team/dates";
import { aiContext, availableToday, scrubNames } from "./context";
import { drawExercise, proposeWeek } from "./aiClient";
import { applyDraftDay, checkWeekRequest, defaultDesignDays, describeExercise, isDone, withDrawing } from "./drafts";
import { loadWeek, patchWeekPlan, type WeekData } from "../week";
import { clearWeekJob, startWeekJob, useElapsed, useWeekJob } from "./weekJob";

export const WEEK_DRAFT_EVENT = "trama:week-draft";

const t = it.modules.train.ai;
const days = it.modules.train.days;
const daysLong = it.modules.train.daysLong;
const planText = it.modules.train.plan;

/** What the week job gives back: the draft, the coach's design, and what still goes against the request. */
export interface WeekProposal {
  draft: WeekDraft;
  design: { days: number[]; free: boolean };
  /** Kept by the second proposal too (shown to the coach). */
  violations: string[];
  /** The first proposal broke the request and was asked again. */
  retried: string[];
}

/** A proposal from an older version of the app (only the draft) or from the assistant, as a proposal. */
export function asProposal(x: WeekProposal | WeekDraft | null): WeekProposal | null {
  if (!x) return null;
  if ("draft" in x) return x;
  return { draft: x, design: { days: x.days.map((d) => d.day), free: false }, violations: [], retried: [] };
}

const RETRY = (what: string[]) =>
  `\nATTENZIONE: una proposta precedente non rispettava la richiesta del mister (${what.join("; ")}). Correggi e rispetta tutti i vincoli.`;

/** Runs the proposal as a job of the app: asks, checks the coach's request, asks once more if needed. */
export function startWeekProposal(
  team: Team,
  base: string,
  design: { days: number[]; expected: { day: number; field: number; goalkeepers: number }[]; free: boolean },
  request: string,
): void {
  startWeekJob<WeekProposal>(team.id, base, async () => {
    const [ctx, players] = await Promise.all([
      aiContext(team, base, { next: true }),
      core.listPlayers(team.id).catch(() => []),
    ]);
    const ask = scrubNames(request, players);
    ctx.design = design;
    let draft = await proposeWeek(team.id, ctx, ask);
    let violations = checkWeekRequest(ask, draft);
    const retried = violations;
    if (violations.length) {
      try {
        draft = await proposeWeek(team.id, ctx, ask + RETRY(violations));
        violations = checkWeekRequest(ask, draft);
      } catch {
        // The first proposal stays, with its warnings.
      }
    }
    const keep = new Set(design.days);
    return {
      draft: { ...draft, days: draft.days.filter((d) => keep.has(d.day)) },
      design: { days: design.days, free: design.free },
      violations,
      retried,
    };
  });
}

function DesignDialog({
  team,
  monday,
  onClose,
}: {
  team: Team;
  /** The week on screen. */
  monday: string;
  onClose: () => void;
}) {
  const [target, setTarget] = useState<"this" | "next">("this");
  const targetMonday = target === "this" ? monday : addDays(monday, 7);
  const [week, setWeek] = useState<WeekData | null>(null);
  const [profile, setProfile] = useState<TrainProfile>(DEFAULT_PROFILE);
  const [plan, setPlan] = useState<WeekPlan>(EMPTY_WEEK_PLAN);
  const [picked, setPicked] = useState<number[]>([]);
  const [expected, setExpected] = useState<Record<number, { field: number; goalkeepers: number }>>({});
  const [gk, setGk] = useState<number[]>([]);
  const [free, setFree] = useState(false);
  const [request, setRequest] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    setWeek(null);
    void Promise.all([
      loadWeek(team, targetMonday),
      core.getTrainProfile(team.id).catch(() => null),
      core.listTrainWeeks(team.id, targetMonday, targetMonday).catch(() => []),
      availableToday(team).catch(() => ({ field: 0, goalkeepers: 0 })),
    ]).then(
      ([w, p, weeks, avail]) => {
        if (!live) return;
        const prof = p ?? DEFAULT_PROFILE;
        const pl = weeks[0]?.plan ?? EMPTY_WEEK_PLAN;
        setWeek(w);
        setProfile(prof);
        setPlan(pl);
        setPicked(defaultDesignDays(w, prof.trainingDays, today()));
        setExpected(Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, { ...avail }])));
        setGk(
          pl.goalkeeperDays ??
            (prof.goalkeeperCoach === "always"
              ? [0, 1, 2, 3, 4, 5, 6]
              : prof.goalkeeperCoach === "sometimes"
                ? prof.goalkeeperDays
                : []),
        );
      },
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [team, targetMonday]);

  // Every day but the match day can be designed (the usual ones come checked); the ones already done stay.
  const shown = [0, 1, 2, 3, 4, 5, 6].filter((d) => week?.md[d] !== "MD");
  const itemOf = (d: number) => week?.items.find((i) => i.day === d && i.event.kind === "training");
  const toggle = (list: number[], d: number, on: boolean) =>
    on ? [...new Set([...list, d])].sort((a, b) => a - b) : list.filter((x) => x !== d);

  return (
    <Dialog
      open
      size="wide"
      title={t.designTitle}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{it.modules.train.close}</Button>
          <Button
            variant="primary"
            disabled={!week}
            onClick={async () => {
              setError("");
              if (!picked.length) return setError(t.designNone);
              try {
                // State and goal of the group and the goalkeeping coach belong to the week (TrainMind saves them).
                await patchWeekPlan(team.id, targetMonday, {
                  groupState: plan.groupState,
                  groupGoal: plan.groupGoal,
                  goalkeeperDays: profile.goalkeeperCoach === "never" ? plan.goalkeeperDays : gk,
                });
                startWeekProposal(
                  team,
                  addDays(targetMonday, -7),
                  {
                    days: picked,
                    expected: picked.map((d) => ({ day: d, ...(expected[d] ?? { field: 0, goalkeepers: 0 }) })),
                    free,
                  },
                  request.trim(),
                );
                onClose();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            {t.designGo}
          </Button>
        </>
      }
    >
      <p className="muted small">{t.designIntro}</p>
      <label className="field small">
        <span>{t.proposeFor}</span>
        <select value={target} onChange={(e) => setTarget(e.target.value as "this" | "next")}>
          <option value="this">{t.forThisWeek}</option>
          <option value="next">{t.forNextWeek}</option>
        </select>
      </label>
      {plan.idea ? (
        <p className="callout small">{t.designIdea(plan.idea)}</p>
      ) : (
        <p className="muted small">{t.designNoIdea}</p>
      )}
      {/* Only the week chosen: right after a change the previous one is still in state (a stale day could be ticked). */}
      {week && week.monday === targetMonday && (
        <>
          <fieldset className="stack tight">
            <legend className="muted small">{t.designDays}</legend>
            <div className="row">
              {shown.map((d) => {
                const item = itemOf(d);
                const done = !!item && isDone(item);
                return (
                  <label key={d} className="row tight">
                    <input
                      type="checkbox"
                      disabled={done}
                      checked={picked.includes(d)}
                      onChange={(e) => setPicked(toggle(picked, d, e.target.checked))}
                    />
                    {daysLong[d]} {week.md[d] ?? ""}
                    {item && <span className="muted small">({done ? t.designDone : t.designThere})</span>}
                  </label>
                );
              })}
            </div>
            <span className="muted small">{t.designDaysNote}</span>
          </fieldset>
          {picked.length > 0 && (
            <fieldset className="stack tight">
              <legend className="muted small">{t.designExpected}</legend>
              <div className="row">
                {picked.map((d) => (
                  <span key={d} className="row tight">
                    {days[d]}
                    <input
                      type="number"
                      min={0}
                      max={40}
                      className="tu-input-narrow"
                      aria-label={t.designField(daysLong[d] ?? "")}
                      value={expected[d]?.field ?? 0}
                      onChange={(e) =>
                        setExpected({
                          ...expected,
                          [d]: { field: Number(e.target.value) || 0, goalkeepers: expected[d]?.goalkeepers ?? 0 },
                        })
                      }
                    />
                    +
                    <input
                      type="number"
                      min={0}
                      max={4}
                      className="tu-input-narrow"
                      aria-label={t.designGoalkeepers(daysLong[d] ?? "")}
                      value={expected[d]?.goalkeepers ?? 0}
                      onChange={(e) =>
                        setExpected({
                          ...expected,
                          [d]: { field: expected[d]?.field ?? 0, goalkeepers: Number(e.target.value) || 0 },
                        })
                      }
                    />
                    P
                  </span>
                ))}
              </div>
            </fieldset>
          )}
          {profile.goalkeeperCoach !== "never" && picked.length > 0 && (
            <fieldset className="stack tight">
              <legend className="muted small">{t.designGkCoach}</legend>
              <div className="row">
                {picked.map((d) => (
                  <label key={d} className="row tight">
                    <input
                      type="checkbox"
                      checked={gk.includes(d)}
                      onChange={(e) => setGk(toggle(gk, d, e.target.checked))}
                    />
                    {daysLong[d]}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <div className="row">
            <label className="field small">
              <span>{planText.groupState}</span>
              <select value={plan.groupState} onChange={(e) => setPlan({ ...plan, groupState: e.target.value })}>
                {planText.groupStates.map((s) => (
                  <option key={s} value={s}>
                    {s || planText.notIndicated}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{planText.groupGoal}</span>
              <input value={plan.groupGoal} onChange={(e) => setPlan({ ...plan, groupGoal: e.target.value })} />
            </label>
          </div>
          <label className="row tight small">
            <input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} />
            {t.designFree}
          </label>
          <label className="field">
            <span>{t.designRequest}</span>
            <textarea
              rows={3}
              value={request}
              placeholder={t.designRequestHint}
              onChange={(e) => setRequest(e.target.value)}
            />
          </label>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}

export function WeekDraftButton({ team, monday, onApplied }: { team: Team; monday: string; onApplied: () => void }) {
  // The request runs outside the page (weekJob): changing section does not stop it, the draft waits here.
  const job = useWeekJob<WeekProposal | WeekDraft>();
  const elapsed = useElapsed(job);
  const mine = job.teamId === team.id;
  const proposal = mine && job.status === "done" ? asProposal(job.draft) : null;
  const draft = proposal?.draft ?? null;
  const busy = job.status === "running";
  const [designing, setDesigning] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Map<number, "created" | "replaced" | "done">>(new Map());
  const [ask, confirmDialog] = useConfirm();
  // A new proposal starts clean: nothing of the previous one is marked as created.
  useEffect(() => {
    setDone(new Map());
    setError("");
  }, [job.startedAt]);
  const from = mine && job.monday ? job.monday : monday;
  const next = addDays(from, 7);
  // The target week as it is now: which days already have a training (replaced) or a done one (kept).
  const [target, setTarget] = useState<WeekData | null>(null);
  useEffect(() => {
    if (!draft) return;
    let live = true;
    loadWeek(team, next).then(
      (w) => live && setTarget(w),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [draft, team, next, done]);
  const stateOf = (day: number): "free" | "replace" | "done" => {
    const item = target?.items.find((i) => i.day === day && i.event.kind === "training");
    return !item ? "free" : isDone(item) ? "done" : "replace";
  };

  const accept = async (k: number) => {
    if (!draft || !proposal) return;
    // Read when accepting: the week may have changed while the AI was working.
    const [week, drills, profile] = await Promise.all([
      loadWeek(team, next),
      core.listDrills(team.orgId).catch((): Drill[] => []),
      core.getTrainProfile(team.id).catch(() => null),
    ]);
    const day = draft.days[k]!;
    const method = proposal.design.free ? null : (profile ?? DEFAULT_PROFILE);
    // «Disegni fatti dall'AI» (Train › Metodo, off by default): one more request for each new exercise.
    const draw = profile?.aiDrawings
      ? await (async () => {
          const [ctx, players] = await Promise.all([
            aiContext(team, from, { next: true }),
            core.listPlayers(team.id).catch(() => []),
          ]);
          return async (e: Exercise) =>
            withDrawing(e, await drawExercise(team.id, ctx, scrubNames(describeExercise(e), players)));
        })()
      : undefined;
    const how = await applyDraftDay(
      team,
      week,
      day,
      drills,
      timeOfDay(profile ?? DEFAULT_PROFILE, day.day),
      method,
      draw,
    );
    if (how === "match") setError(t.dayBusy(days[day.day]!));
    else setDone((s) => new Map(s).set(k, how));
  };
  /** The week's goal and notes from the proposal when the coach has not written them (TrainMind's aiApply). */
  const fillPlan = async () => {
    if (!draft) return;
    const [current] = await core.listTrainWeeks(team.id, next, next);
    const plan = current?.plan ?? EMPTY_WEEK_PLAN;
    const patch: Partial<WeekPlan> = {};
    if (!plan.goal && draft.goal) patch.goal = draft.goal;
    if (!plan.notes && draft.observations.length) patch.notes = draft.observations.join("\n");
    if (Object.keys(patch).length) await patchWeekPlan(team.id, next, patch);
  };
  const acceptMany = async (ks: number[]) => {
    if (!draft) return;
    const replacing = ks.filter((k) => stateOf(draft.days[k]!.day) === "replace").map((k) => draft.days[k]!.day);
    if (
      replacing.length &&
      !(await ask(t.confirmReplace(replacing.map((d) => daysLong[d]).join(" e ")), { action: t.replaceAction }))
    )
      return;
    setError("");
    try {
      for (const k of ks) if (!done.has(k)) await accept(k);
      await fillPlan();
    } catch (e) {
      setError((e as Error).message);
    }
    onApplied();
  };

  return (
    <>
      <button className="ai-button" onClick={() => setDesigning(true)} disabled={busy}>
        {busy ? t.thinkingFor(elapsed) : t.proposeWeek}
      </button>
      {designing && <DesignDialog team={team} monday={monday} onClose={() => setDesigning(false)} />}
      {busy && <p className="muted small">{t.thinkingNote}</p>}
      {(error || (mine && job.status === "error" && job.error)) && (
        <p className="error" role="alert">
          {error || job.error}
        </p>
      )}
      {draft && proposal && (
        <Section
          title={t.draftTitle}
          label={t.draftTitle}
          actions={
            <>
              <button className="ghost" onClick={() => clearWeekJob()}>
                {it.modules.train.close}
              </button>
            </>
          }
          className="ai-draft"
        >
          <p className="muted small">{t.draftNote(next)}</p>
          {draft.goal && (
            <p>
              <b>{t.goal(draft.goal)}</b>
            </p>
          )}
          <ul>
            {draft.observations.map((o, k) => (
              <li key={k}>{o}</li>
            ))}
          </ul>
          {draft.principles.length > 0 && (
            <p>
              <b>{t.principles}:</b> {draft.principles.join(" · ")}
            </p>
          )}
          {proposal.retried.length > 0 && !proposal.violations.length && (
            <p className="muted small">{t.retryNote(proposal.retried.join("; "))}</p>
          )}
          {proposal.violations.length > 0 && (
            <p className="warn-text small">⚠ {t.stillOff(proposal.violations.join("; "))}</p>
          )}
          <div className="ai-days">
            {draft.days.map((d, k) => {
              const state = stateOf(d.day);
              return (
                <article key={k} className="ai-day stack tight">
                  <div className="row between">
                    <b>
                      {days[d.day]} · {target?.md[d.day] ?? d.md}
                    </b>
                    <span className="muted">
                      {d.minutes}′ · RPE {d.plannedRpe}
                    </span>
                  </div>
                  <span>{d.title}</span>
                  {d.focus && <span className="muted small">{d.focus}</span>}
                  <ol className="small">
                    {d.exercises.map((e, i) => (
                      <li key={i}>
                        {e.name} <span className="muted">{e.minutes}′</span>
                      </li>
                    ))}
                  </ol>
                  {state === "done" ? (
                    <span className="muted small">{t.keptDone}</span>
                  ) : (
                    <>
                      {state === "replace" && !done.has(k) && <span className="muted small">{t.replacesSession}</span>}
                      <button disabled={done.has(k)} onClick={() => void acceptMany([k])}>
                        {done.get(k) === "replaced" ? t.replaced : done.has(k) ? t.accepted : t.accept}
                      </button>
                    </>
                  )}
                </article>
              );
            })}
          </div>
          <div className="row end">
            <button onClick={() => setDesigning(true)}>{t.regenerate}</button>
            <button
              className="primary"
              onClick={() =>
                void acceptMany(
                  draft.days.map((_, k) => k).filter((k) => !done.has(k) && stateOf(draft.days[k]!.day) !== "done"),
                )
              }
            >
              {t.acceptAll}
            </button>
          </div>
        </Section>
      )}
      {confirmDialog}
    </>
  );
}
