/**
 * An exercise read only: its details under the row in the session, or full screen (drawing as large as the screen,
 * animated when it has phases, details beside it; ‹ › or the arrows go through the exercises of the group).
 */
import type { Exercise } from "@trama/method";
import type { BoardPlayerElement } from "@trama/board-player";
import { useEffect, useMemo, useRef, useState } from "react";
import { it } from "../../it";
import { PlayerHost } from "../board/hosts";
import { boardSvg, exerciseBoard, exerciseText, stepBoard, stepsOf } from "./exercises";

const t = it.modules.train;
const s = it.modules.train.sessionEdit;
const phaseName = (p: string) => t.phases[p as keyof typeof t.phases] ?? p;

function Drawing({ exercise }: { exercise: Exercise }) {
  const svg = useMemo(() => {
    const b = exerciseBoard(exercise);
    return b ? boardSvg(b, exercise.name) : null;
  }, [exercise]);
  if (!svg) return <span className="muted small">{s.noDrawing}</span>;
  return <div className="drawing" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** The written part of an exercise (space, players, rules, steps…): also in the field mode (plan 2.0, T6). */
/** `large`: field mode (labels 16 px, text 18 px, read from a step away). */
export function DetailText({ exercise: e, large = false }: { exercise: Exercise; large?: boolean }) {
  const rows = (
    [
      [s.space, e.space],
      [s.players, e.players],
      [s.principle, e.principle],
      [s.description, e.description],
      [s.coaching, e.coaching],
      [s.system, e.system ?? ""],
      [s.constraints, exerciseText(e.constraints)],
      [s.setup, exerciseText(e.setup)],
      [s.conditional, exerciseText(e.conditional)],
    ] as [string, string][]
  ).filter(([, v]) => v?.trim());
  const steps = stepsOf(e).filter((st) => st.title || st.players || st.description);
  return (
    <div className="stack tight">
      <dl className={large ? "tu-details tu-details--large" : "tu-details"}>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="muted small">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {steps.length > 0 && (
        <div>
          <span className="muted small">{s.steps}</span>
          <ol>
            {steps.map((st, i) => (
              <li key={i}>
                {st.title && <b>{st.title}</b>} {st.players && <span className="muted">{st.players}</span>}
                {st.description && <div className="tu-pre-line">{st.description}</div>}
                {(() => {
                  const b = stepBoard(st, st.title || e.name);
                  return b ? (
                    <div
                      className="thumb step-drawing"
                      dangerouslySetInnerHTML={{ __html: boardSvg(b, st.title || e.name) }}
                    />
                  ) : null;
                })()}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/** Everything written on an exercise, read only, in a band under its row (TrainMind's exercise card). */
export function ExerciseDetails({ exercise, onFullscreen }: { exercise: Exercise; onFullscreen: () => void }) {
  return (
    <div className="tu-detail-band exercise-details">
      <div className="stack tight">
        <Drawing exercise={exercise} />
        <button className="ghost small tu-self-start" onClick={onFullscreen}>
          {s.fullscreen}
        </button>
      </div>
      <DetailText exercise={exercise} />
    </div>
  );
}

/** The exercises of a group full screen, starting from `start`. Esc or the button closes it. */
export function ExerciseFullscreen({
  exercises,
  start,
  onClose,
}: {
  exercises: readonly Exercise[];
  start: number;
  onClose: () => void;
}) {
  const [at, setAt] = useState(start);
  const e = exercises[Math.min(at, exercises.length - 1)]!;
  const board = useMemo(() => exerciseBoard(e), [e]);
  // One phase: the still drawing with every arrow; more phases: the player, phase by phase.
  const still = useMemo(() => (board && board.phases.length < 2 ? boardSvg(board, e.name) : null), [board, e.name]);
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<BoardPlayerElement | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const go = useRef((d: number) => setAt((i) => Math.max(0, Math.min(exercises.length - 1, i + d))));

  useEffect(() => {
    const el = box.current!;
    el.requestFullscreen?.().catch(() => undefined);
    el.focus();
    const onChange = () => {
      if (!document.fullscreenElement) close.current();
    };
    const onKey = (k: KeyboardEvent) => {
      if (k.key === "Escape" && !document.fullscreenElement) close.current();
      if (k.key === "PageDown") go.current(1);
      if (k.key === "PageUp") go.current(-1);
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("keydown", onKey);
      if (document.fullscreenElement === el) document.exitFullscreen().catch(() => undefined);
    };
  }, []);

  return (
    <div
      ref={box}
      tabIndex={-1}
      className="presentation"
      role="dialog"
      aria-modal="true"
      aria-label={s.fullscreenOf(e.name)}
    >
      <div className="presentation-bar">
        <span>
          <span className="muted">{phaseName(String(e.phase))}</span> <b>{e.name}</b>{" "}
          <span className="muted">{t.minutes(e.minutes)}</span>
        </span>
        <button className="ghost" onClick={onClose}>
          {s.fullscreenExit}
        </button>
      </div>
      <div className="tu-fullscreen-split">
        {still ? (
          <div className="tu-fullscreen-drawing" dangerouslySetInnerHTML={{ __html: still }} />
        ) : board ? (
          <PlayerHost ref={player} doc={board} autoplay={false} fill />
        ) : (
          <span className="muted">{s.noDrawing}</span>
        )}
        <div className="tu-fullscreen-side">
          <DetailText exercise={e} />
        </div>
      </div>
      {exercises.length > 1 && (
        <div className="presentation-bar">
          <button className="ghost" disabled={at === 0} onClick={() => go.current(-1)}>
            ‹ {s.prevExercise}
          </button>
          <span className="small" aria-live="polite">
            {s.exerciseOf(at + 1, exercises.length, !still && !!board)}
          </span>
          <button className="ghost" disabled={at === exercises.length - 1} onClick={() => go.current(1)}>
            {s.nextExercise} ›
          </button>
        </div>
      )}
    </div>
  );
}
