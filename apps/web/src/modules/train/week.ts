/**
 * Data of one week of Train for a team: events of the calendar (Monday to Sunday, local time), Train's
 * sessions and the RPE of who was there; plus the actions that create sessions from @trama/method.
 */
import type { CalendarEvent, SessionInput, SessionTimer, Team, TrainSession } from "@trama/core-data";
import {
  addDays,
  calendarWeekMd,
  groupMinutes,
  readSessionDoc,
  compressedType,
  templateSessionFor,
  fromIsoWeekday,
  sessionDoc,
  templateSession,
  templateWeek,
  weekMdLabels,
  type MdLabel,
  type PlannedSession,
  type Weekday,
  type WeekEvent,
} from "@trama/method";
import { core } from "../../store";
import { localIso, localParts } from "../../team/dates";

export interface WeekItem {
  event: CalendarEvent;
  day: Weekday;
  session: TrainSession | null;
  /** RPE of the players who were there (present or late). */
  rpes: number[];
  present: number;
  /** Minutes really trained by the main group, when the field mode timed the exercises; otherwise null. */
  realMinutes: number | null;
  /** Minutes played by each player of a match (Trama Squad), empty for trainings. */
  played: number[];
}

export interface WeekData {
  monday: string;
  items: WeekItem[];
  md: (MdLabel | null)[];
  /** Match day used for the MD labels (0 = Monday), or null. */
  matchDay: number | null;
  /** Two matches less than 5 days apart around this week (F10): the compressed model applies. */
  compressed: boolean;
}

/** Day of the week (0 = Monday) of an event, in local time. */
export const dayOf = (iso: string): Weekday => {
  const [y, m, d] = localParts(iso).date.split("-").map(Number) as [number, number, number];
  return ((new Date(y, m - 1, d).getDay() + 6) % 7) as Weekday;
};

/** Seconds timed in the field, by "group:item", for one session. */
export const timersOf = (eventId: string, timers: readonly SessionTimer[]) =>
  new Map(timers.filter((t) => t.eventId === eventId).map((t) => [`${t.groupId}:${t.itemId}`, t.seconds]));

function realMinutesOf(eventId: string, doc: unknown, timers: readonly SessionTimer[]): number | null {
  const map = timersOf(eventId, timers);
  const d = readSessionDoc(doc);
  return map.size && d ? groupMinutes(d, "main", map) : null;
}

export const toWeekEvents = (items: readonly WeekItem[]): WeekEvent[] =>
  items.map((i) => ({
    day: i.day,
    kind: i.event.kind,
    minutes: i.event.durationMin,
    realMinutes: i.realMinutes,
    plannedRpe: i.session?.plannedRpe ?? null,
    rpes: i.rpes,
  }));

export async function loadWeek(team: Team, monday: string): Promise<WeekData> {
  const events = await core.listEvents(team.id, localIso(monday, "00:00"), localIso(addDays(monday, 7), "00:00"));
  const trainings = events.filter((e) => e.kind === "training").map((e) => e.id);
  const [sessions, attendance, timers] = await Promise.all([
    core.listSessions(trainings),
    Promise.all(events.map((e) => core.listAttendance(e.id))),
    Promise.all(trainings.map((id) => core.listTimers(id).catch(() => []))).then((x) => x.flat()),
  ]);
  const items = events.map((event, k) => {
    const here = attendance[k]!.filter((a) => a.status === "present" || a.status === "late");
    return {
      event,
      day: dayOf(event.startsAt),
      session: sessions.find((s) => s.eventId === event.id) ?? null,
      rpes: here.map((a) => a.rpe).filter((r): r is number => r !== null),
      present: here.length,
      realMinutes: realMinutesOf(event.id, sessions.find((s) => s.eventId === event.id)?.doc, timers),
      played: event.kind === "match" ? attendance[k]!.map((a) => a.minutes ?? 0) : [],
    };
  });
  const teamMatchDay = team.matchWeekday ? fromIsoWeekday(team.matchWeekday) : null;
  const match = items.filter((i) => i.event.kind === "match").sort((a, b) => a.day - b.day)[0];
  // F10: MD days from the matches before and after (also in the weeks around), when the calendar has them.
  const around = await core.listEvents(
    team.id,
    localIso(addDays(monday, -7), "00:00"),
    localIso(addDays(monday, 14), "00:00"),
  );
  const matchDates = around.filter((e) => e.kind === "match").map((e) => localParts(e.startsAt).date);
  if (matchDates.length) {
    const cal = calendarWeekMd(monday, matchDates);
    return { monday, items, md: cal.md, matchDay: match ? match.day : teamMatchDay, compressed: cal.compressed };
  }
  const md = weekMdLabels(
    items.map((i) => ({ day: i.day, kind: i.event.kind })),
    teamMatchDay,
  );
  return { monday, items, md, matchDay: match ? match.day : teamMatchDay, compressed: false };
}

/** Writes one planned session: a training event plus Train's part (MD, planned RPE, focus, exercises). */
export async function writeSession(team: Team, monday: string, s: PlannedSession, time: string): Promise<void> {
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
  /** Time of each day (the team's, Train › Metodo); `time` where missing. */
  times?: Partial<Record<number, string>>;
  /**
   * Replace the sessions already planned on the chosen days (TrainMind's «Morfociclo di base»); a session already
   * done (attendance or RPE) always stays.
   */
  replace?: boolean;
  minutes: number;
  warmUp: number;
  finalGame: number;
}

/**
 * The template week of TrainMind on the chosen days; days that already have a session are left alone, unless
 * `replace` (then only sessions already done stay).
 */
export async function createTemplateWeek(team: Team, week: WeekData, o: TemplateOptions): Promise<number> {
  let trainings = week.items.filter((i) => i.event.kind === "training");
  if (o.replace) {
    const gone = trainings.filter((i) => o.days.includes(i.day) && !i.present && !i.rpes.length);
    for (const i of gone) await core.deleteEvent(i.event.id);
    trainings = trainings.filter((i) => !gone.includes(i));
  }
  const timeOf = (d: number) => o.times?.[d] ?? o.time;
  const busy = new Set(trainings.map((i) => i.day));
  const days = o.days.filter((d) => !busy.has(d));
  // templateWeek falls back to the default slots without days: nothing chosen, nothing created.
  if (!days.length) return 0;
  if (week.compressed) {
    // Compressed week (F10): the type of each day from its MD label, without high-load days.
    const free = days.filter((d) => week.md[d] !== "MD");
    for (const d of free) await writeSession(team, week.monday, compressedSession(week, d, o), timeOf(d));
    return free.length;
  }
  const plan = templateWeek({
    matchDay: week.matchDay,
    days,
    minutes: o.minutes,
    warmUp: o.warmUp,
    finalGame: o.finalGame,
  });
  for (const s of plan) await writeSession(team, week.monday, s, timeOf(s.day));
  return plan.length;
}

function compressedSession(week: WeekData, day: Weekday, o: Omit<TemplateOptions, "days">): PlannedSession {
  const md = week.md[day] ?? "MD-2";
  const s = templateSessionFor(day, compressedType(md === "MD" ? "MD-2" : md), {
    minutes: o.minutes,
    warmUp: o.warmUp,
    finalGame: o.finalGame,
  });
  // The day keeps its own label; the content is the lighter type.
  return md === "MD" ? s : { ...s, md, title: `${s.type} · ${md}` };
}

/** One template session on a day. */
export async function addSession(team: Team, week: WeekData, day: Weekday, o: Omit<TemplateOptions, "days">) {
  if (week.compressed) return writeSession(team, week.monday, compressedSession(week, day, o), o.time);
  const s = templateSession(day, week.matchDay, { minutes: o.minutes, warmUp: o.warmUp, finalGame: o.finalGame });
  await writeSession(team, week.monday, s, o.time);
}
