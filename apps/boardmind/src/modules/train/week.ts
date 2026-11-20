/**
 * Data of one week of Train for a team: events of the calendar (Monday to Sunday, local time), Train's
 * sessions and the RPE of who was there; plus the actions that create sessions from @mind/method.
 */
import type { CalendarEvent, SessionInput, Team, TrainSession } from "@mind/core-data";
import {
  addDays,
  fromIsoWeekday,
  sessionDoc,
  templateSession,
  templateWeek,
  weekMdLabels,
  type MdLabel,
  type PlannedSession,
  type Weekday,
  type WeekEvent,
} from "@mind/method";
import { core } from "../../store";
import { localIso, localParts } from "../../team/dates";

export interface WeekItem {
  event: CalendarEvent;
  day: Weekday;
  session: TrainSession | null;
  /** RPE of the players who were there (present or late). */
  rpes: number[];
  present: number;
}

export interface WeekData {
  monday: string;
  items: WeekItem[];
  md: (MdLabel | null)[];
  /** Match day used for the MD labels (0 = Monday), or null. */
  matchDay: number | null;
}

/** Day of the week (0 = Monday) of an event, in local time. */
export const dayOf = (iso: string): Weekday => {
  const [y, m, d] = localParts(iso).date.split("-").map(Number) as [number, number, number];
  return ((new Date(y, m - 1, d).getDay() + 6) % 7) as Weekday;
};

export const toWeekEvents = (items: readonly WeekItem[]): WeekEvent[] =>
  items.map((i) => ({
    day: i.day,
    kind: i.event.kind,
    minutes: i.event.durationMin,
    plannedRpe: i.session?.plannedRpe ?? null,
    rpes: i.rpes,
  }));

export async function loadWeek(team: Team, monday: string): Promise<WeekData> {
  const events = await core.listEvents(team.id, localIso(monday, "00:00"), localIso(addDays(monday, 7), "00:00"));
  const trainings = events.filter((e) => e.kind === "training").map((e) => e.id);
  const [sessions, attendance] = await Promise.all([
    core.listSessions(trainings),
    Promise.all(events.map((e) => core.listAttendance(e.id))),
  ]);
  const items = events.map((event, k) => {
    const here = attendance[k]!.filter((a) => a.status === "present" || a.status === "late");
    return {
      event,
      day: dayOf(event.startsAt),
      session: sessions.find((s) => s.eventId === event.id) ?? null,
      rpes: here.map((a) => a.rpe).filter((r): r is number => r !== null),
      present: here.length,
    };
  });
  const teamMatchDay = team.matchWeekday ? fromIsoWeekday(team.matchWeekday) : null;
  const md = weekMdLabels(
    items.map((i) => ({ day: i.day, kind: i.event.kind })),
    teamMatchDay,
  );
  const match = items.filter((i) => i.event.kind === "match").sort((a, b) => a.day - b.day)[0];
  return { monday, items, md, matchDay: match ? match.day : teamMatchDay };
}

/** Writes one planned session: a training event plus Train's part (MD, planned RPE, focus, exercises). */
async function writeSession(team: Team, monday: string, s: PlannedSession, time: string): Promise<void> {
  const event = await core.createEvent(team.id, {
    kind: "training",
    startsAt: localIso(addDays(monday, s.day), time),
    durationMin: s.minutes,
    title: s.title,
  });
  await core.saveSession(event.id, {
    md: s.md,
    plannedRpe: s.rpe,
    focus: s.focus,
    doc: sessionDoc(s.exercises) as unknown as SessionInput["doc"],
  });
}

export interface TemplateOptions {
  days: Weekday[];
  time: string;
  minutes: number;
  warmUp: number;
  finalGame: number;
}

/** The template week of TrainMind on the chosen days; days that already have a session are left alone. */
export async function createTemplateWeek(team: Team, week: WeekData, o: TemplateOptions): Promise<number> {
  const busy = new Set(week.items.filter((i) => i.event.kind === "training").map((i) => i.day));
  const days = o.days.filter((d) => !busy.has(d));
  // templateWeek falls back to the default slots without days: nothing chosen, nothing created.
  if (!days.length) return 0;
  const plan = templateWeek({
    matchDay: week.matchDay,
    days,
    minutes: o.minutes,
    warmUp: o.warmUp,
    finalGame: o.finalGame,
  });
  for (const s of plan) await writeSession(team, week.monday, s, o.time);
  return plan.length;
}

/** One template session on a day. */
export async function addSession(team: Team, week: WeekData, day: Weekday, o: Omit<TemplateOptions, "days">) {
  const s = templateSession(day, week.matchDay, { minutes: o.minutes, warmUp: o.warmUp, finalGame: o.finalGame });
  await writeSession(team, week.monday, s, o.time);
}
