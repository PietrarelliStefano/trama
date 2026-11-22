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
import type { WeekData } from "../week";
import { aiContext } from "./context";
import { proposeWeek } from "./aiClient";
import { applyDraftDay } from "./drafts";
import { loadWeek } from "../week";

export const WEEK_DRAFT_EVENT = "trama:week-draft";

const t = it.modules.train.ai;
const days = it.modules.train.days;

export function WeekDraftButton({ team, monday, onApplied }: { team: Team; monday: string; onApplied: () => void }) {
  const [draft, setDraft] = useState<WeekDraft | null>(null);
  const [target, setTarget] = useState<WeekData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Set<number>>(new Set());
  const [drills, setDrills] = useState<Drill[]>([]);
  const next = addDays(monday, 7);

  const ask = async (request = "") => {
    setBusy(true);
    setError("");
    setDone(new Set());
    try {
      const [ctx, w, d] = await Promise.all([
        aiContext(team, monday),
        loadWeek(team, next),
        core.listDrills(team.orgId).catch(() => []),
      ]);
      setTarget(w);
      setDrills(d);
      setDraft(await proposeWeek(team.id, ctx, request));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    const on = (e: Event) => void ask(String((e as CustomEvent<string>).detail ?? ""));
    addEventListener(WEEK_DRAFT_EVENT, on);
    return () => removeEventListener(WEEK_DRAFT_EVENT, on);
  });
  const accept = async (k: number) => {
    if (!draft || !target) return;
    const ok = await applyDraftDay(team, target, draft.days[k]!, drills);
    setDone((s) => new Set(s).add(k));
    if (!ok) setError(t.dayBusy(days[draft.days[k]!.day]!));
    onApplied();
  };

  return (
    <>
      <button className="ai-button" onClick={() => void ask()} disabled={busy}>
        {busy ? t.thinking : t.proposeWeek}
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {draft && (
        <section className="panel stack ai-draft" aria-label={t.draftTitle}>
          <div className="row between">
            <h2>{t.draftTitle}</h2>
            <button className="ghost" onClick={() => setDraft(null)}>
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
                <button disabled={done.has(k)} onClick={() => void accept(k)}>
                  {done.has(k) ? t.accepted : t.accept}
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
