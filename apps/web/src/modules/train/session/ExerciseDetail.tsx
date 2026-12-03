/** One exercise of the session, edited in a dialog: name, phase, minutes, players, text, drawing, AI. */
import { AiButton, Select } from "@trama/ui";
import { type Drill } from "@trama/core-data";
import { type Exercise } from "@trama/method";
import { useState } from "react";
import { it } from "../../../it";
import { core } from "../../../store";
import {
  blankBoard,
  boardSvg,
  exerciseBoard,
  exerciseText,
  fromDrill,
  newerInLibrary,
  sameNameDrill,
  stepBoard,
  stepsOf,
  toDrillInput,
  type ExerciseStep,
} from "../exercises";
import { DrawDialog } from "./DrawDialog";
import { Preview, useDialog } from "./parts";

const t = it.modules.train;
const s = it.modules.train.sessionEdit;
const ai = it.modules.train.ai;
const PHASES = ["attivazione", "iniziale", "centrale", "finale", "condizionale"] as const;
const phaseName = (p: string) => t.phases[p as keyof typeof t.phases] ?? p;

export function ExerciseDialog({
  exercise,
  drills,
  orgId,
  onSave,
  onLibrary,
  onClose,
  aiTools,
  inLibrary = false,
}: {
  /** Opened from the library: «Salva» stores the exercise there, no separate «Salva in libreria». */
  inLibrary?: boolean;
  exercise: Exercise;
  drills: readonly Drill[];
  orgId: string;
  onSave: (e: Exercise) => void;
  onLibrary: () => void;
  onClose: () => void;
  /** The AI on this exercise (TrainMind's «sostituisci» and drawing), when the user can plan. */
  aiTools?: { replace: (e: Exercise, change: string) => Promise<Exercise>; draw: (e: Exercise) => Promise<Exercise> };
}) {
  const ref = useDialog();
  const [e, setE] = useState<Exercise>(exercise);
  const [change, setChange] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const runAi = async (fn: () => Promise<Exercise>) => {
    setAiBusy(true);
    setError("");
    try {
      setE(await fn());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAiBusy(false);
    }
  };
  const [drawing, setDrawing] = useState(false);
  // The step whose drawing is open (TrainMind: each progression step has its own drawing).
  const [drawingStep, setDrawingStep] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const newer = newerInLibrary(e, drills);
  const set = (patch: Partial<Exercise>) => setE({ ...e, ...patch });
  const text = (key: "space" | "players" | "principle", label: string) => (
    <label className="field grow">
      <span>{label}</span>
      <input value={(e[key] as string) ?? ""} onChange={(x) => set({ [key]: x.target.value })} />
    </label>
  );
  return (
    // The drawing dialog lives inside this one: its close event reaches here too (React bubbles it).
    <dialog
      ref={ref}
      onClose={(x) => x.target === x.currentTarget && onClose()}
      className="wide"
      aria-labelledby="exercise-title"
    >
      <form
        className="stack"
        onSubmit={(x) => {
          x.preventDefault();
          onSave(e);
          ref.current?.close();
        }}
      >
        <h2 id="exercise-title">{s.editTitle}</h2>
        {newer && (
          <p className="notice">
            {s.newer}{" "}
            <button type="button" className="link" onClick={() => setE({ ...fromDrill(newer), minutes: e.minutes })}>
              {s.takeNewer}
            </button>
          </p>
        )}
        <div className="exercise-edit">
          <div className="stack">
            <Preview exercise={e} className="drawing" />
            <div className="row">
              <button type="button" onClick={() => setDrawing(true)}>
                {exerciseBoard(e) ? s.editDrawing : s.newDrawing}
              </button>
              {(e.board !== undefined || e.schema !== undefined) && (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    const { board: _b, schema: _s, ...rest } = e;
                    setE(rest);
                  }}
                >
                  {s.removeDrawing}
                </button>
              )}
            </div>
          </div>
          <div className="stack">
            <label className="field">
              <span>{s.name}</span>
              <input required maxLength={120} value={e.name} onChange={(x) => set({ name: x.target.value })} />
            </label>
            <div className="row">
              <label className="field small">
                <span>{s.phase}</span>
                <Select value={String(e.phase)} onChange={(x) => set({ phase: x.target.value })}>
                  {PHASES.map((p) => (
                    <option key={p} value={p}>
                      {phaseName(p)}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="field small">
                <span>{s.minutes}</span>
                <input
                  inputMode="numeric"
                  value={e.minutes}
                  onChange={(x) => set({ minutes: Number(x.target.value.replace(/\D/g, "")) || 0 })}
                />
              </label>
            </div>
            <div className="row">
              {text("space", s.space)}
              {text("players", s.players)}
              {/* TrainMind's «Squadre / Sottogruppi A/B / Nessuna divisione» for this exercise (session/3). */}
              <label className="field small">
                <span>{s.teamsMode}</span>
                <Select
                  value={e.teams ?? "auto"}
                  onChange={(x) => {
                    const { teams: _t, ...rest } = e;
                    setE(
                      x.target.value === "auto" ? rest : { ...rest, teams: x.target.value as "teams" | "sub" | "none" },
                    );
                  }}
                >
                  {(["auto", "teams", "sub", "none"] as const).map((m) => (
                    <option key={m} value={m}>
                      {s.teamsModes[m]}
                    </option>
                  ))}
                </Select>
              </label>
            </div>
            {text("principle", s.principle)}
            <label className="field">
              <span>{s.description}</span>
              <textarea rows={3} value={e.description} onChange={(x) => set({ description: x.target.value })} />
            </label>
            <label className="field">
              <span>{s.coaching}</span>
              <textarea rows={2} value={e.coaching} onChange={(x) => set({ coaching: x.target.value })} />
            </label>
            <label className="field">
              <span>{s.system}</span>
              <input value={e.system ?? ""} onChange={(x) => set({ system: x.target.value })} />
            </label>
            {(
              [
                ["constraints", s.constraints],
                ["setup", s.setup],
                ["conditional", s.conditional],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="field">
                <span>{label}</span>
                <textarea rows={2} value={exerciseText(e[key])} onChange={(x) => set({ [key]: x.target.value })} />
              </label>
            ))}
            <fieldset className="stack tight">
              <legend className="muted small">{s.steps}</legend>
              {stepsOf(e).map((st, i, all) => {
                const put = (patch: Partial<ExerciseStep>) =>
                  set({ steps: all.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
                return (
                  <div key={i} className="stack tight">
                    <div className="row tight">
                      <input
                        aria-label={s.stepTitle(i + 1)}
                        placeholder={s.stepTitle(i + 1)}
                        value={st.title}
                        onChange={(x) => put({ title: x.target.value })}
                      />
                      <input
                        aria-label={s.stepPlayers(i + 1)}
                        placeholder={s.stepPlayers(i + 1)}
                        value={st.players}
                        onChange={(x) => put({ players: x.target.value })}
                      />
                      <button
                        type="button"
                        className="ghost danger"
                        aria-label={s.removeStep(i + 1)}
                        onClick={() => set({ steps: all.filter((_, k) => k !== i) })}
                      >
                        ×
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      aria-label={s.stepDescription(i + 1)}
                      value={st.description}
                      onChange={(x) => put({ description: x.target.value })}
                    />
                    <div className="row tight">
                      {(() => {
                        const b = stepBoard(st, st.title || e.name);
                        return b ? (
                          <div
                            className="thumb"
                            dangerouslySetInnerHTML={{ __html: boardSvg(b, st.title || e.name) }}
                          />
                        ) : null;
                      })()}
                      <button type="button" className="ghost" onClick={() => setDrawingStep(i)}>
                        {stepBoard(st, e.name) ? s.editStepDrawing(i + 1) : s.drawStep(i + 1)}
                      </button>
                    </div>
                  </div>
                );
              })}
              <div>
                <button
                  type="button"
                  onClick={() => set({ steps: [...stepsOf(e), { title: "", players: "", description: "" }] })}
                >
                  + {s.addStep}
                </button>
              </div>
            </fieldset>
          </div>
        </div>
        {aiTools && (
          <div className="row ai-tools">
            <label className="field grow">
              <span>{ai.change}</span>
              <input value={change} placeholder={ai.changeHint} onChange={(x) => setChange(x.target.value)} />
            </label>
            <AiButton
              type="button"

              disabled={aiBusy}
              onClick={() => void runAi(() => aiTools.replace(e, change))}
            >
              {aiBusy ? ai.thinking : ai.replace}
            </AiButton>
            <button type="button" disabled={aiBusy} onClick={() => void runAi(() => aiTools.draw(e))}>
              {ai.drawAi}
            </button>
          </div>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {message && <p className="muted">{message}</p>}
        <div className="row spread">
          {inLibrary ? (
            <span />
          ) : (
            <button
              type="button"
              className="ghost"
              onClick={async () => {
                setError("");
                try {
                  // Not from the library but one with the same name is there: that one is updated, not doubled.
                  const d = await core.saveDrill(
                    orgId,
                    toDrillInput(e),
                    e.drillId ?? sameNameDrill(drills, e.name)?.id,
                  );
                  setE({ ...e, drillId: d.id, drillVersion: d.version });
                  setMessage(s.savedInLibrary);
                  onLibrary();
                } catch (err) {
                  setError((err as Error).message);
                }
              }}
            >
              {e.drillId ? s.updateLibrary : s.saveLibrary}
            </button>
          )}
          <div className="row">
            <button type="button" onClick={() => ref.current?.close()}>
              {it.cancel}
            </button>
            <button type="submit" className="primary">
              {inLibrary ? s.save : s.apply}
            </button>
          </div>
        </div>
      </form>
      {drawingStep !== null && stepsOf(e)[drawingStep] && (
        <DrawDialog
          board={
            stepBoard(stepsOf(e)[drawingStep]!, e.name) ??
            exerciseBoard(e) ??
            blankBoard(stepsOf(e)[drawingStep]!.title || e.name)
          }
          onSave={(b) =>
            setE({
              ...e,
              steps: stepsOf(e).map((x, k) => {
                if (k !== drawingStep) return x;
                const { schema: _s, ...rest } = x;
                return { ...rest, board: b };
              }),
            })
          }
          onClose={() => setDrawingStep(null)}
        />
      )}
      {drawing && (
        <DrawDialog
          board={exerciseBoard(e) ?? blankBoard(e.name)}
          onSave={(b) => {
            const { schema: _s, ...rest } = e;
            setE({ ...rest, board: b });
          }}
          onClose={() => setDrawing(false)}
        />
      )}
    </dialog>
  );
}
