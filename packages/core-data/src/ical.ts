/**
 * Import of a calendar in iCalendar format (`.ics`, RFC 5545: the league's fixtures, the club's calendar), docs
 * TRAINMIND_SCORPORO.md §5 (`events.source = "ical"`, `source_uid`): importing the same file again updates the events
 * instead of duplicating them. Pure: parsing, local times in Europe/Rome, and what each event becomes.
 */
import type { CalendarEvent } from "./types";
import type { EventInput } from "./validate";

export interface IcsEvent {
  uid: string;
  /** ISO 8601 with offset. */
  startsAt: string;
  durationMin: number | null;
  summary: string;
  location: string;
  /** Only a date, no time (all-day event). */
  allDay: boolean;
}

/** Joins folded lines (a line starting with a space or tab continues the previous one). */
function unfold(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\n[ \t]/g, "")
    .split("\n");
}

const unescape = (v: string) =>
  v.replace(/\\n/gi, " ").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\").trim();

/** Offset of Europe/Rome on a day, as «+01:00» or «+02:00» (last Sunday of March / October at 01:00 UTC). */
export function romeOffset(utc: Date): string {
  const y = utc.getUTCFullYear();
  const lastSunday = (month: number) => {
    const d = new Date(Date.UTC(y, month + 1, 0, 1));
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return d.getTime();
  };
  const t = utc.getTime();
  return t >= lastSunday(2) && t < lastSunday(9) ? "+02:00" : "+01:00";
}

/** DTSTART / DTEND value → ISO with the Rome offset (UTC «Z», floating or TZID local times, or a bare date). */
function toIso(value: string): { iso: string; allDay: boolean; ms: number } | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, hh, mi, ss, z] = m;
  if (hh === undefined) {
    // All-day: noon in Rome, so that the day never moves.
    const noon = new Date(Date.UTC(+y!, +mo! - 1, +d!, 11));
    return { iso: `${y}-${mo}-${d}T12:00:00${romeOffset(noon)}`, allDay: true, ms: noon.getTime() };
  }
  if (z) {
    const utc = new Date(Date.UTC(+y!, +mo! - 1, +d!, +hh, +mi!, +(ss ?? 0)));
    const off = romeOffset(utc);
    const local = new Date(utc.getTime() + (off === "+02:00" ? 2 : 1) * 3_600_000);
    const p = (n: number) => String(n).padStart(2, "0");
    return {
      iso: `${local.getUTCFullYear()}-${p(local.getUTCMonth() + 1)}-${p(local.getUTCDate())}T${p(local.getUTCHours())}:${p(local.getUTCMinutes())}:00${off}`,
      allDay: false,
      ms: utc.getTime(),
    };
  }
  // Local time (TZID or floating): read as Rome's.
  const guess = new Date(Date.UTC(+y!, +mo! - 1, +d!, +hh - 1, +mi!));
  const off = romeOffset(guess);
  const ms = Date.UTC(+y!, +mo! - 1, +d!, +hh - (off === "+02:00" ? 2 : 1), +mi!, +(ss ?? 0));
  return { iso: `${y}-${mo}-${d}T${hh}:${mi}:00${off}`, allDay: false, ms };
}

/** The events of an .ics file (cancelled ones left out). Throws on a file that is not a calendar. */
export function parseIcs(text: string): IcsEvent[] {
  const lines = unfold(text);
  if (!lines.some((l) => l.trim().toUpperCase() === "BEGIN:VCALENDAR")) throw new Error("not a calendar");
  const out: IcsEvent[] = [];
  let cur: Record<string, string> | null = null;
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.toUpperCase() === "BEGIN:VEVENT") cur = {};
    else if (line.toUpperCase() === "END:VEVENT" && cur) {
      const start = cur.DTSTART ? toIso(cur.DTSTART) : null;
      const end = cur.DTEND ? toIso(cur.DTEND) : null;
      if (start && cur.UID && (cur.STATUS ?? "").toUpperCase() !== "CANCELLED") {
        const minutes = end && !start.allDay ? Math.round((end.ms - start.ms) / 60_000) : null;
        out.push({
          uid: cur.UID.slice(0, 500),
          startsAt: start.iso,
          durationMin: minutes && minutes >= 1 && minutes <= 600 ? minutes : null,
          summary: unescape(cur.SUMMARY ?? ""),
          location: unescape(cur.LOCATION ?? ""),
          allDay: start.allDay,
        });
      }
      cur = null;
    } else if (cur) {
      const colon = line.indexOf(":");
      if (colon < 0) continue;
      const name = line.slice(0, colon).split(";")[0]!.toUpperCase();
      if (!(name in cur)) cur[name] = line.slice(colon + 1);
    }
  }
  return out.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

const fold = (s: string) =>
  s
    .toLocaleLowerCase("it")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * What an event of the file becomes: a match when the summary has our team on one side of «-» / «vs» (first = at
 * home), a training when it says so, otherwise a generic event. `teamNames`: how the file may call us.
 */
export function icsToEvent(e: IcsEvent, teamNames: readonly string[]): EventInput {
  const base = {
    startsAt: e.startsAt,
    durationMin: e.durationMin,
    location: e.location.slice(0, 200) || null,
    source: "ical",
    sourceUid: e.uid,
  };
  const ours = teamNames.map(fold).filter(Boolean);
  const sides = e.summary.split(/\s+(?:-|–|—|vs\.?|v)\s+/i);
  if (sides.length === 2 && ours.length) {
    const [a, b] = sides.map((s) => s.trim()) as [string, string];
    const isUs = (s: string) => ours.some((n) => fold(s).includes(n) || n.includes(fold(s)));
    if (isUs(a) !== isUs(b)) {
      const home = isUs(a);
      const opponent = (home ? b : a).slice(0, 120);
      return { ...base, kind: "match", title: null, match: { opponent, home } };
    }
  }
  if (/allenament|training|seduta/i.test(e.summary))
    return { ...base, kind: "training", title: e.summary.slice(0, 200) || null, match: null };
  return { ...base, kind: "other", title: e.summary.slice(0, 200) || null, match: null };
}

export interface IcsPlan {
  create: EventInput[];
  update: { id: string; input: EventInput }[];
  matches: number;
  trainings: number;
  others: number;
}

/** Splits the file's events into new ones and updates of events imported before (same uid). */
export function planIcsImport(
  events: readonly IcsEvent[],
  existing: readonly CalendarEvent[],
  teamNames: readonly string[],
): IcsPlan {
  const known = new Map(existing.filter((e) => e.source === "ical" && e.sourceUid).map((e) => [e.sourceUid!, e]));
  const plan: IcsPlan = { create: [], update: [], matches: 0, trainings: 0, others: 0 };
  for (const e of events) {
    const input = icsToEvent(e, teamNames);
    if (input.kind === "match") plan.matches++;
    else if (input.kind === "training") plan.trainings++;
    else plan.others++;
    const prev = known.get(e.uid);
    if (prev) {
      // A result already entered stays: the file knows the fixture, not the score.
      const match = input.kind === "match" && prev.match ? { ...prev.match, ...input.match } : input.match;
      plan.update.push({ id: prev.id, input: { ...input, match } });
    } else plan.create.push(input);
  }
  return plan;
}
