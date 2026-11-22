/** From the AI's drafts to Trama Train: exercises copied from the library when the AI chose one, sessions created. */
import type { Drill, Team } from "@trama/core-data";
import type { Exercise, MdLabel, Weekday } from "@trama/method";
import type { AiDraftExercise, AiDrawing, WeekDraft } from "../../../../api/_ai/contract";
import { exerciseText, stepsOf } from "../exercises";
import { libraryEntries } from "../exercises";
import { writeSession, type WeekData } from "../week";

export function draftExercise(d: AiDraftExercise, drills: readonly Drill[]): Exercise {
  const entry = d.libraryId ? libraryEntries(drills).find((e) => e.key === d.libraryId) : undefined;
  if (entry) return { ...structuredClone(entry.exercise), minutes: d.minutes };
  const e: Exercise = {
    name: d.name,
    phase: d.phase,
    minutes: d.minutes,
    space: d.space,
    players: d.players,
    description: d.description,
    principle: d.principle,
    coaching: d.coaching,
  };
  if (d.constraints) e.constraints = d.constraints;
  if (d.setup) e.setup = d.setup;
  if (d.conditional) e.conditional = d.conditional;
  if (d.system) e.system = d.system;
  if (d.steps?.length) e.steps = d.steps;
  return d.drawing?.el.length ? withDrawing(e, d.drawing) : e;
}

/** The AI's drawing on an exercise, in TrainMind's schema (the app converts it to a board when shown). */
export function withDrawing(e: Exercise, d: AiDrawing): Exercise {
  const { board: _b, ...rest } = e;
  return {
    ...rest,
    schema: {
      campo: d.campo,
      w: d.w,
      h: d.h,
      el: d.el.map(({ x2, y2, ...x }) => (x2 === null || y2 === null ? x : { ...x, x2, y2 })),
    },
  };
}

/** An exercise as text for the AI (the caller removes the squad's names). */
export function describeExercise(e: Exercise): string {
  const steps = stepsOf(e)
    .map((s, i) => `step ${i + 1}: ${[s.title, s.players, s.description].filter(Boolean).join(", ")}`)
    .join("; ");
  return [
    `«${e.name}»`,
    `fase ${e.phase}`,
    `${e.minutes} minuti`,
    e.space && `spazio ${e.space}`,
    e.players && `giocatori ${e.players}`,
    e.principle && `principio: ${e.principle}`,
    e.description && `descrizione: ${e.description}`,
    e.coaching && `coaching: ${e.coaching}`,
    exerciseText(e.constraints) && `vincoli: ${exerciseText(e.constraints)}`,
    exerciseText(e.setup) && `organizzazione: ${exerciseText(e.setup)}`,
    exerciseText(e.conditional) && `condizionale: ${exerciseText(e.conditional)}`,
    e.system && `sistema: ${e.system}`,
    steps,
  ]
    .filter(Boolean)
    .join("; ");
}

const MD = new Set(["MD+1", "MD+2", "MD+3", "MD-3", "MD-2", "MD-1"]);

/** Creates the session of one day of the AI's week (days that already have a training are left alone). */
export async function applyDraftDay(
  team: Team,
  week: WeekData,
  day: WeekDraft["days"][number],
  drills: readonly Drill[],
  time = "18:00",
): Promise<boolean> {
  if (week.items.some((i) => i.day === day.day && i.event.kind !== "other")) return false;
  const md = (MD.has(day.md) ? day.md : (week.md[day.day] ?? "MD-3")) as MdLabel;
  await writeSession(
    team,
    week.monday,
    {
      id: `ai-${day.day}`,
      day: day.day as Weekday,
      md,
      type: day.title,
      title: day.title,
      focus: day.focus,
      minutes: day.minutes,
      rpe: day.plannedRpe,
      exercises: day.exercises.map((e) => draftExercise(e, drills)),
    },
    time,
  );
  return true;
}
