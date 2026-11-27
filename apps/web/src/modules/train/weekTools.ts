/**
 * Faster weeks (23/11, «come TrainMind, ma più veloce»): copy the previous week or a saved model of a week,
 * move a session to another day, duplicate it. The plan of what to write is pure (tested); `apply…` writes it.
 */
import type { CalendarEvent, SessionInput, Team, TrainSession, WeekModel, WeekModelSession } from "@trama/core-data";
import { addDays, readSessionDoc, sessionDocOf, type Weekday } from "@trama/method";
import { core } from "../../store";
import { localIso, localParts } from "../../team/dates";
import type { WeekData, WeekItem } from "./week";

/** A session as it is copied: day, time and length, title, Train's fields and the document without the teams. */
export function sessionCopy(item: WeekItem): WeekModelSession {
  const doc = readSessionDoc(item.session?.doc);
  return {
    day: item.day,
    time: localParts(item.event.startsAt).time,
    minutes: item.event.durationMin,
    title: item.event.title,
    md: item.session?.md ?? null,
    plannedRpe: item.session?.plannedRpe ?? null,
    focus: item.session?.focus ?? null,
    // The teams of the day depend on who was there: a copy starts without them.
    doc: doc ? sessionDocOf(doc.groups, doc.notes) : null,
  };
}

/** The trainings of a week as a model (or as what «copy the previous week» brings). */
export const weekSessions = (week: WeekData): WeekModelSession[] =>
  week.items
    .filter((i) => i.event.kind === "training")
    .sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt))
    .map(sessionCopy);

const done = (i: WeekItem) => i.present > 0 || i.rpes.length > 0;

export interface CopyPlan {
  /** Sessions to create in the target week. */
  create: WeekModelSession[];
  /** Trainings of the target week to delete first (replace mode, never one already held). */
  remove: CalendarEvent[];
  /** Days left as they are: a match, or a training already there (held, or not replaced). */
  skipped: number[];
}

/**
 * What copying `sessions` into `target` does: days with a match are skipped; a day that has a training keeps it,
 * unless `replace` (then it goes, if it was not held).
 */
export function planCopy(sessions: readonly WeekModelSession[], target: WeekData, replace: boolean): CopyPlan {
  const plan: CopyPlan = { create: [], remove: [], skipped: [] };
  for (const s of sessions) {
    if (target.items.some((i) => i.day === s.day && i.event.kind === "match")) {
      plan.skipped.push(s.day);
      continue;
    }
    const there = target.items.filter((i) => i.day === s.day && i.event.kind === "training");
    if (there.length && (!replace || there.some(done))) {
      plan.skipped.push(s.day);
      continue;
    }
    for (const i of there) if (!plan.remove.includes(i.event)) plan.remove.push(i.event);
    plan.create.push(s);
  }
  return plan;
}

/** Writes one session in the week of `monday` (the MD label of the target day when the week has one). */
export async function writeCopy(team: Team, target: WeekData, s: WeekModelSession): Promise<string> {
  const event = await core.createEvent(team.id, {
    kind: "training",
    startsAt: localIso(addDays(target.monday, s.day), s.time || "18:00"),
    durationMin: s.minutes,
    title: s.title,
  });
  const md = target.md[s.day] && target.md[s.day] !== "MD" ? target.md[s.day] : s.md;
  await core.saveSession(
    event.id,
    {
      md: (md ?? null) as SessionInput["md"],
      plannedRpe: s.plannedRpe,
      focus: s.focus ?? "",
      doc: (s.doc ?? sessionDocOf([])) as unknown as SessionInput["doc"],
    },
    null,
  );
  return event.id;
}

/** Copies sessions (the previous week, or a model) into `target`; returns how many were created and skipped. */
export async function applyCopy(
  team: Team,
  sessions: readonly WeekModelSession[],
  target: WeekData,
  replace: boolean,
): Promise<{ created: number; skipped: number }> {
  const plan = planCopy(sessions, target, replace);
  for (const e of plan.remove) await core.deleteEvent(e.id);
  for (const s of plan.create) await writeCopy(team, target, s);
  return { created: plan.create.length, skipped: plan.skipped.length };
}

/** Moves a session to another day of its week, at the same time; the MD label follows the day. */
export async function moveSession(item: WeekItem, week: WeekData, day: Weekday): Promise<void> {
  const e = item.event;
  await core.updateEvent(e.id, {
    kind: e.kind,
    startsAt: localIso(addDays(week.monday, day), localParts(e.startsAt).time),
    durationMin: e.durationMin,
    title: e.title,
    location: e.location,
    match: e.match,
  });
  const md = week.md[day];
  if (item.session && md && md !== "MD")
    await core.saveSession(
      e.id,
      {
        md: md as SessionInput["md"],
        plannedRpe: item.session.plannedRpe,
        focus: item.session.focus ?? "",
        doc: item.session.doc as SessionInput["doc"],
      },
      item.session.version,
    );
}

/** A copy of a session on another day of the same week (or the same day, as a second session). */
export async function duplicateSession(team: Team, item: WeekItem, week: WeekData, day: Weekday): Promise<string> {
  return writeCopy(team, week, { ...sessionCopy(item), day });
}

export type { TrainSession, WeekModel };
