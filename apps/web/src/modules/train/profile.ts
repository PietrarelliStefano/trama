/**
 * The week as the suite's signature drawing (MicrocycleProfile of @trama/ui, plan 2.0 T5): for each day
 * the planned load as the outline and the load really done as the bar inside it, from @trama/method's
 * `weekLoads`. Days after today have no «done» yet; the match day is the amber mark.
 */
import { addDays, type MdLabel } from "@trama/method";
import type { CalendarEvent } from "@trama/core-data";
import type { ProfileDay } from "@trama/ui";
import type { WeekItem } from "./week";

export function weekProfile(
  md: readonly (MdLabel | null)[],
  planned: readonly number[],
  real: readonly number[],
  monday: string,
  today: string,
  dayNames: readonly string[],
): ProfileDay[] {
  return Array.from({ length: 7 }, (_, d) => {
    const date = addDays(monday, d);
    const label = md[d] ?? dayNames[d] ?? "";
    return {
      label,
      planned: Math.round(planned[d] ?? 0),
      real: date <= today ? Math.round(real[d] ?? 0) : null,
      ...(md[d] === "MD" ? { match: true } : {}),
      ...(date === today ? { today: true } : {}),
    };
  });
}

/** What a day of the thread shows under its knot and where it leads (Oggi and Settimana, identity 3.0 I5). */
export interface ThreadText {
  /** Short weekday names, Monday first («Lun»…). */
  dayNames: readonly string[];
  session: string;
  match: string;
  /** Accessible name of a day that opens its session. */
  openSession: (title: string) => string;
  sessionHref: (event: CalendarEvent) => string;
  matchHref: (event: CalendarEvent) => string;
}

/**
 * The thread's days with their date («gio 3»), what they hold (the session's title, «Partita · opponent») and a link
 * to it. A day with a session and a match leads to the match.
 */
export function threadDays(
  profile: readonly ProfileDay[],
  items: readonly Pick<WeekItem, "day" | "event">[],
  monday: string,
  text: ThreadText,
): ProfileDay[] {
  return profile.map((p, d) => {
    const date = addDays(monday, d);
    const out: ProfileDay = { ...p, date: `${(text.dayNames[d] ?? "").toLowerCase()} ${Number(date.slice(8))}` };
    const here = items.filter((i) => i.day === d);
    const match = here.find((i) => i.event.kind === "match");
    const training = here.find((i) => i.event.kind === "training");
    if (match) {
      const opponent = match.event.match?.opponent;
      out.name = opponent ? `${text.match} · ${opponent}` : text.match;
      out.href = text.matchHref(match.event);
    } else if (training) {
      const title = training.event.title ?? text.session;
      // «Durata · MD-3»: the MD is already the day's label.
      out.name = p.label && title.endsWith(` · ${p.label}`) ? title.slice(0, -` · ${p.label}`.length) : title;
      out.href = text.sessionHref(training.event);
      out.linkLabel = text.openSession(title);
    }
    return out;
  });
}
