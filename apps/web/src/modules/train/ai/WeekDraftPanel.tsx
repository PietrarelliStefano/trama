/**
 * The week proposed by the AI (F12): observations, principles, one card per day to accept or leave. The
 * assistant can ask for it with what was agreed in the chat (event `trama:week-draft`, TrainMind's applyPlan).
 */
import type { Drill, Team } from "@trama/core-data";
import { addDays } from "@trama/method";
import { useEffect, useState } from "react";
import type { WeekDraft } from "../../../../api/_ai/contract";
import { it } from "../../../it";
import { core } from "../../../store";
import { aiContext } from "./context";
import { proposeWeek } from "./aiClient";
import { applyDraftDay } from "./drafts";
import { loadWeek } from "../week";
import { clearWeekJob, startWeekJob, useElapsed, useWeekJob } from "./weekJob";

export const WEEK_DRAFT_EVENT = "trama:week-draft";

const t = it.modules.train.ai;
const days = it.modules.train.days;

export function WeekDraftButton({ team, monday, onApplied }: { team: Team; monday: string; onApplied: () => void }) {
  // The request runs outside the page (weekJob): changing section does not stop it, the draft waits here.
  const job = useWeekJob<WeekDraft>();
  const elapsed = useElapsed(job);
  const mine = job.teamId === team.id;
  const draft = mine && job.status === "done" ? job.draft : null;
  const busy = job.status === "running";
  const [error, setError] = useState("");
  const [done, setDone] = useState<Map<number, "created" | "replaced">>(new Map());
  const from = mine && job.monday ? job.monday : monday;
  const next = addDays(from, 7);
  // Days of the target week that already have a training: the proposal takes their place.
  const [existing, setExisting] = useState<Set<number>>(new Set());
  useEffect(() => {
    if (!draft) return;
    let live = true;
    loadWeek(team, next).then(
      (w) => live && setExisting(new Set(w.items.filter((i) => i.event.kind === "training").map((i) => i.day))),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [draft, team, next, done]);

  // Which week the proposal is for: the one on screen, as in TrainMind (22/11: «non riesco a sostituire la
  // seduta»: it used to be always the week after), or the week after it.
  const [target, setTarget] = useState<"this" | "next">("this");
  const ask = (request = "") => {
    setError("");
    setDone(new Map());
    // The AI proposes «the week after» the one in its context: the context is the week before the target, with
    // the target's sessions and match in `nextWeek` (and the last match's feedback in the context's week).
    const base = target === "this" ? addDays(monday, -7) : monday;
    startWeekJob(team.id, base, async () => proposeWeek(team.id, await aiContext(team, base, { next: true }), request));
  };
  const accept = async (k: number) => {
    if (!draft) return;
    // Read when accepting: the week may have changed while the AI was working.
    const [target, drills] = await Promise.all([
      loadWeek(team, next),
      core.listDrills(team.orgId).catch((): Drill[] => []),
    ]);
    const how = await applyDraftDay(team, target, draft.days[k]!, drills);
    if (how === "match") setError(t.dayBusy(days[draft.days[k]!.day]!));
    else setDone((s) => new Map(s).set(k, how));
    onApplied();
  };

  return (
    <>
      <div className="row tight">
        <button className="ai-button" onClick={() => void ask()} disabled={busy}>
          {busy ? t.thinkingFor(elapsed) : t.proposeWeek}
        </button>
        <select
          aria-label={t.proposeFor}
          value={target}
          disabled={busy}
          onChange={(e) => setTarget(e.target.value as "this" | "next")}
        >
          <option value="this">{t.forThisWeek}</option>
          <option value="next">{t.forNextWeek}</option>
        </select>
      </div>
      {busy && <p className="muted small">{t.thinkingNote}</p>}
      {(error || (mine && job.status === "error" && job.error)) && (
        <p className="error" role="alert">
          {error || job.error}
        </p>
      )}
      {draft && (
        <section className="panel stack ai-draft" aria-label={t.draftTitle}>
          <div className="row between">
            <h2>{t.draftTitle}</h2>
            <button className="ghost" onClick={() => clearWeekJob()}>
              {it.modules.train.close}
            </button>
          </div>
          <p className="muted small">{t.draftNote(next)}</p>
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
          <div className="ai-days">
            {draft.days.map((d, k) => (
              <article key={k} className="ai-day stack tight">
                <div className="row between">
                  <b>
                    {days[d.day]} · {d.md}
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
                {existing.has(d.day) && !done.has(k) && <span className="muted small">{t.replacesSession}</span>}
                <button disabled={done.has(k)} onClick={() => void accept(k)}>
                  {done.get(k) === "replaced" ? t.replaced : done.has(k) ? t.accepted : t.accept}
                </button>
              </article>
            ))}
          </div>
          <div className="row end">
            <button
              className="primary"
              onClick={async () => {
                for (let k = 0; k < draft.days.length; k++) if (!done.has(k)) await accept(k);
              }}
            >
              {t.acceptAll}
            </button>
          </div>
        </section>
      )}
    </>
  );
}
