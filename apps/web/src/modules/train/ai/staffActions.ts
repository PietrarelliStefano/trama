/**
 * The assistant as a member of the staff (22/11): the actions it proposes at the end of an answer
 * (`readStaffActions` in the AI contract), described for the coach and applied to the week only when they say so.
 * A day has one training here (the first by time); the match day is never touched.
 */
import type { Drill, SessionInput, Team } from "@trama/core-data";
import { addDays, mainOf, readSessionDoc, sessionDoc, sessionDocOf, type MdLabel, type Weekday } from "@trama/method";
import type { StaffAction } from "../../../../api/_ai/contract";
import { it } from "../../../it";
import { core } from "../../../store";
import { localIso, localParts } from "../../../team/dates";
import { loadWeek, patchWeekPlan, writeSession, type WeekData, type WeekItem } from "../week";
import { draftExercise } from "./drafts";

const t = it.modules.train.ai.staff;
const day = (d: number) => it.modules.train.days[d] ?? "";

/** One line per action, as the card in the chat shows it. */
export function actionLabel(a: StaffAction, withWeek = true): string {
  return withWeek && a.week === "next" ? `${t.nextWeek} · ${labelOf(a)}` : labelOf(a);
}

function labelOf(a: StaffAction): string {
  switch (a.type) {
    case "new_session":
      return t.newSession(day(a.day), a.title, a.exercises.length);
    case "edit_session":
      return t.editSession(
        day(a.day),
        [
          a.title && `«${a.title}»`,
          a.focus && t.focus(a.focus),
          a.minutes && `${a.minutes}′`,
          a.plannedRpe && `RPE ${a.plannedRpe}`,
        ]
          .filter(Boolean)
          .join(", "),
      );
    case "move_session":
      return t.moveSession(day(a.day), day(a.to));
    case "remove_session":
      return t.removeSession(day(a.day));
    case "replace_exercise":
      return t.replaceExercise(day(a.day), a.index + 1, a.exercise.name);
    case "add_exercise":
      return t.addExercise(day(a.day), a.exercise.name);
    case "remove_exercise":
      return t.removeExercise(day(a.day), a.index + 1);
    case "week_goal":
      return t.weekGoal(a.text);
    case "match_idea":
      return t.matchIdea(a.text);
  }
}

const trainingOf = (week: WeekData, d: number): WeekItem | undefined =>
  week.items
    .filter((i) => i.day === d && i.event.kind === "training")
    .sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt))[0];
const hasMatch = (week: WeekData, d: number) => week.items.some((i) => i.day === d && i.event.kind === "match");

/** The result of applying: how many actions went through, and why the others did not. */
export interface StaffResult {
  done: number;
  skipped: string[];
}

/**
 * Applies the actions to the week of `monday`, in order, reading the week again before each one (an action may
 * build on the previous). Exercise indexes refer to the week as the assistant saw it: removals in one session
 * go from the last index back, so the ones before keep their place.
 */
export async function applyStaffActions(
  team: Team,
  monday: string,
  actions: readonly StaffAction[],
  drills: readonly Drill[],
): Promise<StaffResult> {
  const result: StaffResult = { done: 0, skipped: [] };
  const ordered = [...actions].sort((a, b) =>
    a.type === "remove_exercise" && b.type === "remove_exercise" && a.day === b.day && a.week === b.week
      ? b.index - a.index
      : 0,
  );
  for (const a of ordered) {
    const week = await loadWeek(team, a.week === "next" ? addDays(monday, 7) : monday);
    const why = await applyOne(team, week, a, drills);
    if (why) result.skipped.push(`${actionLabel(a)}: ${why}`);
    else result.done++;
  }
  return result;
}

/** The version of the session as read with the week (C2): null when it has none yet. */
const versionOf = (item: WeekItem) => (item.session ? item.session.version : null);

async function saveDoc(item: WeekItem, change: (items: ReturnType<typeof mainOf>["items"]) => void): Promise<void> {
  const doc = readSessionDoc(item.session?.doc) ?? sessionDoc([]);
  const main = mainOf(doc);
  const items = main.items.map((e) => ({ ...e }));
  change(items);
  const next = sessionDocOf(
    doc.groups.map((g) => (g.id === main.id ? { ...g, items } : g)),
    doc.notes,
    doc.teams,
  );
  await core.saveSession(
    item.event.id,
    {
      md: (item.session?.md ?? null) as SessionInput["md"],
      plannedRpe: item.session?.plannedRpe ?? null,
      focus: item.session?.focus ?? "",
      doc: next as unknown as SessionInput["doc"],
    },
    versionOf(item),
  );
}

async function applyOne(team: Team, week: WeekData, a: StaffAction, drills: readonly Drill[]): Promise<string | null> {
  if (a.type === "week_goal" || a.type === "match_idea") {
    // On top of what is stored now, the other fields untouched (C2: `patchWeekPlan`).
    await patchWeekPlan(team.id, week.monday, a.type === "week_goal" ? { goal: a.text } : { idea: a.text });
    return null;
  }
  if (a.type === "new_session") {
    if (hasMatch(week, a.day)) return t.matchDay;
    const md = (week.md[a.day] ?? "MD-3") as MdLabel;
    const exercises = a.exercises.map((e) => draftExercise(e, drills));
    const existing = trainingOf(week, a.day);
    if (existing) {
      const e = existing.event;
      await core.updateEvent(e.id, {
        kind: e.kind,
        startsAt: e.startsAt,
        durationMin: a.minutes,
        title: a.title,
        location: e.location,
        match: e.match,
      });
      await core.saveSession(
        e.id,
        {
          md,
          plannedRpe: a.plannedRpe,
          focus: a.focus,
          doc: sessionDoc(exercises) as unknown as SessionInput["doc"],
        },
        versionOf(existing),
      );
      return null;
    }
    // The time of the week's other sessions, or the usual 18:00.
    const time = week.items.find((i) => i.event.kind === "training")
      ? localParts(week.items.find((i) => i.event.kind === "training")!.event.startsAt).time
      : "18:00";
    await writeSession(
      team,
      week.monday,
      {
        id: `staff-${a.day}`,
        day: a.day as Weekday,
        md,
        type: a.title,
        title: a.title,
        focus: a.focus,
        minutes: a.minutes,
        rpe: a.plannedRpe,
        exercises,
      },
      time,
    );
    return null;
  }
  const item = trainingOf(week, a.day);
  if (!item) return t.noSession;
  const e = item.event;
  switch (a.type) {
    case "edit_session":
      if (a.title !== undefined || a.minutes !== undefined)
        await core.updateEvent(e.id, {
          kind: e.kind,
          startsAt: e.startsAt,
          durationMin: a.minutes ?? e.durationMin,
          title: a.title ?? e.title,
          location: e.location,
          match: e.match,
        });
      if (a.focus !== undefined || a.plannedRpe !== undefined)
        await core.saveSession(
          e.id,
          {
            md: (item.session?.md ?? null) as SessionInput["md"],
            plannedRpe: a.plannedRpe ?? item.session?.plannedRpe ?? null,
            focus: a.focus ?? item.session?.focus ?? "",
            doc: (item.session?.doc ?? sessionDoc([])) as SessionInput["doc"],
          },
          versionOf(item),
        );
      return null;
    case "move_session": {
      if (hasMatch(week, a.to)) return t.matchDay;
      if (trainingOf(week, a.to)) return t.dayTaken(day(a.to));
      const { time } = localParts(e.startsAt);
      await core.updateEvent(e.id, {
        kind: e.kind,
        startsAt: localIso(addDays(week.monday, a.to), time),
        durationMin: e.durationMin,
        title: e.title,
        location: e.location,
        match: e.match,
      });
      // The MD label follows the day.
      const md = week.md[a.to];
      if (item.session && md && md !== "MD")
        await core.saveSession(
          e.id,
          {
            md: md as SessionInput["md"],
            plannedRpe: item.session.plannedRpe,
            focus: item.session.focus ?? "",
            doc: item.session.doc as SessionInput["doc"],
          },
          versionOf(item),
        );
      return null;
    }
    case "remove_session":
      // A session already done (attendance or RPE) stays: its data are the players' load.
      if (item.present > 0 || item.rpes.length) return t.alreadyDone;
      await core.deleteEvent(e.id);
      return null;
    case "replace_exercise":
    case "remove_exercise": {
      const count = mainOf(readSessionDoc(item.session?.doc) ?? sessionDoc([])).items.length;
      if (a.index >= count) return t.noExercise(a.index + 1);
      await saveDoc(item, (items) => {
        if (a.type === "remove_exercise") items.splice(a.index, 1);
        else items[a.index] = draftExercise(a.exercise, drills);
      });
      return null;
    }
    case "add_exercise":
      await saveDoc(item, (items) => {
        const at = a.position === null ? items.length : Math.min(items.length, a.position);
        items.splice(at, 0, draftExercise(a.exercise, drills));
      });
      return null;
  }
}
