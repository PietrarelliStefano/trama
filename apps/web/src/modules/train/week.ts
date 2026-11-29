/**
 * Data of one week of Train for a team: events of the calendar (Monday to Sunday, local time), Train's
 * sessions and the RPE of who was there; plus the actions that create sessions from @trama/method.
 */
import {
  ConflictError,
  type CalendarEvent,
  type SessionInput,
  type SessionTimer,
  type Team,
  type TrainSession,
  type TrainWeek,
} from "@trama/core-data";
import { it } from "../../it";
import {
  addDays,
  EMPTY_WEEK_PLAN,
  groupMinutes,
  plannedWeekMd,
  readSessionDoc,
  compressedType,
  templateSessionFor,
  fromIsoWeekday,
  sessionDoc,
  templateSession,
  templateWeek,
  type MatchDayChoice,
  type MatchReview,
  type MdLabel,
  type PlannedSession,
  type WeekPlan,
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
  /** The week's choice of match day (TrainMind's «Giorno partita»), used when the calendar has no match. */
  matchChoice: MatchDayChoice;
  /** The team's usual match day (0 = Monday), or null. */
  teamMatchDay: number | null;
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
  // MD days from the matches of the week before, this one and the one after (F10): the calendar's where it has
  // them, otherwise each week's «Giorno partita», otherwise the team's usual day (as TrainMind).
  const [around, plans] = await Promise.all([
    core.listEvents(team.id, localIso(addDays(monday, -7), "00:00"), localIso(addDays(monday, 14), "00:00")),
    core.listTrainWeeks(team.id, addDays(monday, -7), addDays(monday, 7)).catch(() => []),
  ]);
  const choiceOf = (m: string): MatchDayChoice => plans.find((w) => w.weekStart === m)?.plan.matchDay ?? null;
  const matchDates = around.filter((e) => e.kind === "match").map((e) => localParts(e.startsAt).date);
  const matchChoice = choiceOf(monday);
  const cal = plannedWeekMd(
    monday,
    matchDates,
    { previous: choiceOf(addDays(monday, -7)), current: matchChoice, next: choiceOf(addDays(monday, 7)) },
    teamMatchDay,
  );
  return { monday, items, md: cal.md, matchDay: cal.matchDay, compressed: cal.compressed, matchChoice, teamMatchDay };
}

/** Trainings of the week whose MD label is no longer the one of their day (the match moved): to relabel. */
export const staleLabels = (week: WeekData) =>
  week.items.filter(
    (i) => i.event.kind === "training" && i.session && week.md[i.day] && i.session.md !== week.md[i.day],
  );

/**
 * Gives every training of the week the MD label of its day (TrainMind relabels the sessions when the match day
 * changes; titles stay). Returns how many changed.
 */
export async function relabelWeek(week: WeekData): Promise<number> {
  const stale = staleLabels(week);
  for (const i of stale) {
    const s = i.session!;
    await core.saveSession(
      i.event.id,
      {
        md: week.md[i.day]!,
        plannedRpe: s.plannedRpe,
        focus: s.focus,
        doc: s.doc as SessionInput["doc"],
      },
      s.version,
    );
  }
  return stale.length;
}

/** Writes one planned session: a training event plus Train's part (MD, planned RPE, focus, exercises). */
export async function writeSession(team: Team, monday: string, s: PlannedSession, time: string): Promise<string> {
  const event = await core.createEvent(team.id, {
    kind: "training",
    startsAt: localIso(addDays(monday, s.day), time),
    durationMin: s.minutes,
    title: s.title,
  });
  await core.saveSession(
    event.id,
    {
      md: s.md,
      plannedRpe: s.rpe,
      focus: s.focus,
      doc: sessionDoc(s.exercises) as unknown as SessionInput["doc"],
    },
    null,
  );
  return event.id;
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

/**
 * A new session on a free day as TrainMind's «+ Seduta»: MD, type, title and planned RPE of the day, the
 * team's length and time, and only the activation inside (the coach builds the rest). Returns the event id.
 */
export async function addBlankSession(
  team: Team,
  week: WeekData,
  day: Weekday,
  o: Omit<TemplateOptions, "days">,
): Promise<string> {
  const full = week.compressed
    ? compressedSession(week, day, o)
    : templateSession(day, week.matchDay, { minutes: o.minutes, warmUp: o.warmUp, finalGame: o.finalGame });
  const s: PlannedSession = {
    ...full,
    minutes: o.minutes,
    exercises: full.exercises.filter((e) => e.phase === "attivazione"),
  };
  return writeSession(team, week.monday, s, o.time);
}

/** What a change of the week touches, and what those fields were when it began (C2). */
export interface WeekPart {
  plan?: Partial<WeekPlan>;
  review?: MatchReview | null;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Changes some fields of the week on top of what is stored now (the goal on the page, the match day and the rest in
 * the side panel, the review are saved separately and must not overwrite each other). `base` holds those fields as
 * they were read when the change began (C2): if another device changed one of them since, to something else, the
 * change is a `ConflictError`; fields it does not touch stay as the other device left them. Without `base` (the AI's
 * proposals, «Tieni la mia») the change goes on top.
 */
export async function patchWeek(teamId: string, monday: string, change: WeekPart, base?: WeekPart): Promise<TrainWeek> {
  const [current] = await core.listTrainWeeks(teamId, monday, monday);
  const now = current?.plan ?? EMPTY_WEEK_PLAN;
  if (base) {
    const before = { ...EMPTY_WEEK_PLAN, ...base.plan };
    const keys = Object.keys(change.plan ?? {}) as (keyof WeekPlan)[];
    const planMoved = keys.some((k) => !same(before[k], now[k]) && !same(now[k], change.plan![k]));
    const reviewMoved =
      change.review !== undefined && !same(base.review, current?.review) && !same(current?.review, change.review);
    if (planMoved || reviewMoved) throw new ConflictError(it.conflicts.week);
  }
  return core.saveTrainWeek(
    teamId,
    monday,
    {
      ...(change.plan ? { plan: { ...now, ...change.plan } } : {}),
      ...(change.review !== undefined ? { review: change.review } : {}),
    },
    current?.version ?? null,
  );
}

/** Some fields of the week's plan (see `patchWeek`). */
export const patchWeekPlan = (teamId: string, monday: string, patch: Partial<WeekPlan>, base?: Partial<WeekPlan>) =>
  patchWeek(teamId, monday, { plan: patch }, base && { plan: base });

/** The title of a day's card without the MD label the day already shows («Attivazione · MD-1» → «Attivazione»). */
export const cardTitle = (title: string, md: string | null | undefined) => {
  if (!md) return title;
  const short = title.replace(new RegExp(`\\s*[·•\\-–—:]?\\s*${md.replace(/[+]/g, "\\+")}\\s*$`), "").trim();
  return short || title;
};
