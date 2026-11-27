/** From the AI's drafts to Trama Train: exercises copied from the library when the AI chose one, sessions created. */
import type { Drill, SessionInput, Team } from "@trama/core-data";
import {
  ensureFinalGame,
  sessionDoc,
  warmUp,
  type Exercise,
  type MdLabel,
  type TrainProfile,
  type Weekday,
} from "@trama/method";
import type { AiDraftExercise, AiDrawing, WeekDraft } from "../../../../api/_ai/contract";
import { exerciseText, stepsOf } from "../exercises";
import { libraryEntries } from "../exercises";
import { core } from "../../../store";
import { writeSession, type WeekData, type WeekItem } from "../week";

/** A training already done (attendance or RPE recorded): the AI never takes its place (TrainMind keeps it). */
export const isDone = (i: WeekItem) =>
  i.event.kind === "training" && (i.present > 0 || i.rpes.length > 0 || i.session?.outcome?.status === "done");

/**
 * Days the AI designs by default (TrainMind's `aiDefaultDays`): the team's training days and the days that already
 * have a training, without the match day, the days already gone in the current week and the sessions already done.
 */
export function defaultDesignDays(week: WeekData, trainingDays: readonly number[], today: string): number[] {
  const all = new Set([
    ...trainingDays,
    ...week.items.filter((i) => i.event.kind === "training").map((i) => i.day as number),
  ]);
  const todayIndex = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${week.monday}T00:00:00Z`)) / 864e5);
  return [...all]
    .filter((d) => d !== week.matchDay && week.md[d] !== "MD")
    .filter((d) => d >= todayIndex || todayIndex > 6 || todayIndex < 0)
    .filter((d) => !week.items.some((i) => i.day === d && isDone(i)))
    .sort((a, b) => a - b);
}

/**
 * What in an exercise goes against the coach's request (TrainMind's `checkReq`): duration and space written in the
 * request, «senza palla», «senza porte». Empty when nothing is wrong; the proposal is asked once more otherwise.
 */
export function checkRequest(request: string, e: AiDraftExercise): string[] {
  const req = request.toLowerCase();
  const out: string[] = [];
  if (!req) return out;
  const el = e.drawing?.el ?? [];
  const text = `${e.description} ${e.setup}`.toLowerCase();
  if (/senza\s+(il\s+)?pall/.test(req)) {
    if (el.some((x) => ["palla", "passaggio", "conduzione"].includes(String(x.k))))
      out.push(`«${e.name}»: il disegno contiene palla, passaggi o conduzioni`);
    const m = text.match(/(^|[^a-zà])(passaggi?o?|conduzion[ei]|conduce|tiro|tiri|calcia)(?=[^a-zà]|$)/);
    if (
      m &&
      !/(senza|niente|no|non)\s+[a-zà\s]{0,12}$/.test(text.slice(Math.max(0, (m.index ?? 0) - 20), (m.index ?? 0) + 1))
    )
      out.push(`«${e.name}»: la descrizione usa il pallone (${m[2]})`);
  }
  if (/senza\s+port[ae]/.test(req) && el.some((x) => x.k === "porta" || x.k === "porticina"))
    out.push(`«${e.name}»: il disegno contiene porte`);
  const d = req.match(/(\d{1,2})\s*(?:'|’|min)/);
  if (d && e.minutes !== Number(d[1])) out.push(`«${e.name}»: durata ${e.minutes}' invece di ${d[1]}'`);
  const sp = req.match(/(\d+)\s*[x×]\s*(\d+)/);
  if (sp && !(e.space.includes(sp[1]!) && e.space.includes(sp[2]!)))
    out.push(`«${e.name}»: spazio "${e.space}" invece di ${sp[1]}x${sp[2]}`);
  return out;
}

/** Everything in a week proposal that goes against the request, over all its exercises. */
export const checkWeekRequest = (request: string, draft: WeekDraft) =>
  draft.days.flatMap((d) => d.exercises.flatMap((e) => checkRequest(request, e)));

/**
 * A designed session always starts with the activation and ends with a game when the coach's method says so
 * (TrainMind's `ensureAtt` and `finalGame`), unless it is a free idea.
 */
export function withStartEnd(
  exercises: readonly Exercise[],
  md: string,
  minutes: number,
  method: Pick<TrainProfile, "activation" | "finalGame" | "rules">,
): Exercise[] {
  let es = [...exercises];
  if (method.rules.activation !== false && method.activation > 0 && !es.some((e) => e.phase === "attivazione"))
    es = [warmUp(md, method.activation), ...es];
  if (method.rules.finalGame !== false && method.finalGame > 0) es = ensureFinalGame(es, method.finalGame, minutes);
  return es;
}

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

/**
 * Puts the AI's session of one day in the week. A day that already has a training gets the proposal in its place
 * (same event, so time, place and attendance stay; 22/11: «viene indicato creata ma non si sostituisce»); a day
 * with a match is left alone.
 */
export async function applyDraftDay(
  team: Team,
  week: WeekData,
  day: WeekDraft["days"][number],
  drills: readonly Drill[],
  time = "18:00",
  method?: Pick<TrainProfile, "activation" | "finalGame" | "rules"> | null,
  /** With «Disegni fatti dall'AI» on: draws the new exercises without a drawing (failures keep the guessed one). */
  draw?: (e: Exercise) => Promise<Exercise>,
): Promise<"created" | "replaced" | "match" | "done"> {
  if (week.items.some((i) => i.day === day.day && i.event.kind === "match")) return "match";
  // The day's label wins over the AI's (the match day of the week is the truth).
  const md = (
    week.md[day.day] && week.md[day.day] !== "MD" ? week.md[day.day] : MD.has(day.md) ? day.md : "MD-3"
  ) as MdLabel;
  let drafted = day.exercises.map((e) => draftExercise(e, drills));
  if (draw)
    drafted = await Promise.all(drafted.map((e) => (e.board || e.schema || e.drillId ? e : draw(e).catch(() => e))));
  const exercises = method ? withStartEnd(drafted, md, day.minutes, method) : drafted;
  const existing = week.items.find((i) => i.day === day.day && i.event.kind === "training");
  if (existing && isDone(existing)) return "done";
  if (existing) {
    const e = existing.event;
    await core.updateEvent(e.id, {
      kind: e.kind,
      startsAt: e.startsAt,
      durationMin: day.minutes,
      title: day.title,
      location: e.location,
      match: e.match,
    });
    await core.saveSession(
      e.id,
      {
        md,
        plannedRpe: day.plannedRpe,
        focus: day.focus,
        doc: sessionDoc(exercises) as unknown as SessionInput["doc"],
      },
      existing.session ? existing.session.version : null,
    );
    return "replaced";
  }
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
      exercises,
    },
    time,
  );
  return "created";
}
