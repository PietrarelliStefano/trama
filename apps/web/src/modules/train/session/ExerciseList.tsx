/**
 * The exercises of a session group (plan 2.0, T6: out of SessionPanel, same behaviour): drawing, phase,
 * minutes, real time from the field, «Dettagli», how it went after the session, and the edit buttons.
 */
import type { Drill, ExerciseOutcome, SessionOutcome } from "@trama/core-data";
import type { Exercise } from "@trama/method";
import { useState } from "react";
import { it } from "../../../it";
import { newerInLibrary } from "../exercises";
import { ExerciseDetails, ExerciseFullscreen } from "../ExerciseView";
import { Preview } from "./parts";

const t = it.modules.train;
const s = it.modules.train.sessionEdit;
const phaseName = (p: string) => t.phases[p as keyof typeof t.phases] ?? p;

export function ExerciseList({
  items,
  groupId,
  timed,
  drills,
  held,
  outcome,
  canRate,
  canEdit,
  onRate,
  onMove,
  onEdit,
  onReplace,
  onRemove,
}: {
  items: readonly Exercise[];
  groupId: string;
  /** Seconds timed in the field, by "group:item". */
  timed: ReadonlyMap<string, number>;
  drills: readonly Drill[];
  /** From the session's day on: done or skipped, and how it went. */
  held: boolean;
  outcome: SessionOutcome;
  canRate: boolean;
  canEdit: boolean;
  onRate: (key: string, o: ExerciseOutcome) => void;
  onMove: (index: number, by: -1 | 1) => void;
  onEdit: (index: number) => void;
  /** TrainMind's «Sostituisci… dalla libreria». */
  onReplace?: (index: number) => void;
  onRemove: (index: number) => void;
}) {
  const [details, setDetails] = useState<ReadonlySet<number>>(new Set());
  const [full, setFull] = useState<number | null>(null);
  return (
    <>
      <ol className="exercise-list">
        {items.map((e, k) => (
          <li key={k} className={`exercise-row${details.has(k) ? " tu-wrap" : ""}`}>
            <Preview exercise={e} onOpen={() => setFull(k)} />
            <div className="stack tight grow">
              <span>
                <span className="muted">{phaseName(String(e.phase))}</span> <b>{e.name}</b>{" "}
                <span className="muted">{t.minutes(e.minutes)}</span>
                {e.id && timed.has(`${groupId}:${e.id}`) && (
                  <span className="badge">{s.realTime(Math.round(timed.get(`${groupId}:${e.id}`)! / 60))}</span>
                )}
                {newerInLibrary(e, drills) && <span className="badge">{s.updated}</span>}
              </span>
              {e.players && <span className="muted small">{e.players}</span>}
              {e.description && !details.has(k) && <span className="small clamp">{e.description}</span>}
              <button
                className="ghost small tu-self-start"
                aria-expanded={details.has(k)}
                onClick={() =>
                  setDetails((d) => {
                    const n = new Set(d);
                    if (!n.delete(k)) n.add(k);
                    return n;
                  })
                }
              >
                {details.has(k) ? s.hideDetails : s.details}
              </button>
              {held &&
                e.id &&
                (() => {
                  // After the session (TrainMind's «Dopo»): done or skipped, and how it went.
                  const key = `${groupId}:${e.id}`;
                  const o = outcome.items[key] ?? {};
                  return (
                    <div className="row tight exercise-outcome">
                      <label className="row tight small">
                        <input
                          type="checkbox"
                          checked={o.done !== false}
                          disabled={!canRate}
                          onChange={(x) => onRate(key, { ...o, done: x.target.checked })}
                        />
                        {s.done}
                      </label>
                      {(["good", "review"] as const).map((r) => (
                        <button
                          key={r}
                          className={`ghost small${o.rating === r ? " on" : ""}`}
                          aria-pressed={o.rating === r}
                          disabled={!canRate}
                          onClick={() => {
                            const { rating: _r, ...rest } = o;
                            onRate(key, o.rating === r ? rest : { ...o, rating: r });
                          }}
                        >
                          {s.ratings[r]}
                        </button>
                      ))}
                    </div>
                  );
                })()}
            </div>
            {canEdit && (
              <div className="row tight">
                <button className="ghost" aria-label={s.up} disabled={k === 0} onClick={() => onMove(k, -1)}>
                  ↑
                </button>
                <button
                  className="ghost"
                  aria-label={s.down}
                  disabled={k === items.length - 1}
                  onClick={() => onMove(k, 1)}
                >
                  ↓
                </button>
                <button onClick={() => onEdit(k)}>{s.edit}</button>
                {onReplace && (
                  <button className="ghost" aria-label={s.replaceOf(e.name)} onClick={() => onReplace(k)}>
                    {s.replaceFromLibrary}
                  </button>
                )}
                <button className="ghost danger" aria-label={s.remove(e.name)} onClick={() => onRemove(k)}>
                  ✕
                </button>
              </div>
            )}
            {details.has(k) && <ExerciseDetails exercise={e} onFullscreen={() => setFull(k)} />}
          </li>
        ))}
      </ol>
      {full !== null && items[full] && (
        <ExerciseFullscreen exercises={items} start={full} onClose={() => setFull(null)} />
      )}
    </>
  );
}
