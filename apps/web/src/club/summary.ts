/**
 * Summary of one team for the view of the sporting director (docs/PIANO_CLUB.md §3): attendance of the trainings,
 * weekly loads with the same functions as the team's week (@trama/method weekLoads), number of evaluations.
 * The minutes are the event's: field timers are not read here.
 */
import type { ClubTeam } from "@trama/core-data";
import { addDays, fromIsoWeekday, mondayOf, weekLoads, type WeekEvent } from "@trama/method";

export interface TeamSummary {
  teamId: string;
  name: string;
  category: string | null;
  players: number;
  evaluations: number;
  trainings: number;
  matches: number;
  /** Present or late over the attendance recorded in the trainings, in percent; null without records. */
  attendance: number | null;
  weeks: { monday: string; planned: number; real: number }[];
  /** Mean of the real weekly loads of the weeks with at least one RPE; null without. */
  meanReal: number | null;
}

/** Day (YYYY-MM-DD) of an instant in Europe/Rome. */
export const romeDate = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date(iso));

const weekday = (date: string) => {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
};

/** Mondays from the week of `from` to the week of `to`. */
export function mondaysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let m = mondayOf(from); m <= to; m = addDays(m, 7)) out.push(m);
  return out;
}

export function summarize(team: ClubTeam, mondays: readonly string[]): TeamSummary {
  const trainings = team.events.filter((e) => e.kind === "training");
  const recorded = trainings.reduce((a, e) => a + e.recorded, 0);
  const present = trainings.reduce((a, e) => a + e.present, 0);
  const teamMatchDay = team.matchWeekday ? fromIsoWeekday(team.matchWeekday) : null;
  const weeks = mondays.map((monday) => {
    const events: WeekEvent[] = team.events
      .filter((e) => mondayOf(romeDate(e.startsAt)) === monday)
      .map((e) => ({
        day: weekday(romeDate(e.startsAt)),
        kind: e.kind,
        minutes: e.minutes,
        plannedRpe: e.plannedRpe,
        rpes: e.rpes,
      }));
    const loads = weekLoads(events, teamMatchDay);
    return {
      monday,
      planned: Math.round(loads.plannedWeek.load),
      real: Math.round(loads.realWeek.load),
      withRpe: events.some((e) => e.rpes.length > 0),
    };
  });
  const withRpe = weeks.filter((w) => w.withRpe);
  return {
    teamId: team.teamId,
    name: team.name,
    category: team.category,
    players: team.players,
    evaluations: team.evaluations,
    trainings: trainings.length,
    matches: team.events.length - trainings.length,
    attendance: recorded ? Math.round((present / recorded) * 100) : null,
    weeks: weeks.map(({ monday, planned, real }) => ({ monday, planned, real })),
    meanReal: withRpe.length ? Math.round(withRpe.reduce((a, w) => a + w.real, 0) / withRpe.length) : null,
  };
}
