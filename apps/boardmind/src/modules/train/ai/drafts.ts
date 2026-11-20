/** From the AI's drafts to Trama Train: exercises copied from the library when the AI chose one, sessions created. */
import type { Drill, Team } from "@mind/core-data";
import type { Exercise, MdLabel, Weekday } from "@mind/method";
import type { AiDraftExercise, WeekDraft } from "../../../../api/_ai/contract";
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
  // The drawing in TrainMind's schema: the app converts it to a board (fromTrainMind) when shown or edited.
  if (d.drawing?.el.length)
    e.schema = {
      campo: d.drawing.campo,
      w: d.drawing.w,
      h: d.drawing.h,
      el: d.drawing.el.map(({ x2, y2, ...rest }) => (x2 === null || y2 === null ? rest : { ...rest, x2, y2 })),
    };
  return e;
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
