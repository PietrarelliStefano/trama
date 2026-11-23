import type { CalendarEvent } from "@trama/core-data";
import { describe, expect, it, vi } from "vitest";
import { localParts } from "../../team/dates";
import type { WeekData, WeekItem } from "./week";

vi.mock("../../store", () => ({ core: {} }));
const { planCopy, sessionCopy, weekSessions } = await import("./weekTools");

const event = (id: string, kind: CalendarEvent["kind"], startsAt: string): CalendarEvent => ({
  id,
  teamId: "t",
  kind,
  startsAt,
  durationMin: 90,
  title: kind === "training" ? `Seduta ${id}` : null,
  location: null,
  match: kind === "match" ? { opponent: "Avversaria" } : null,
  source: null,
  sourceUid: null,
});
const item = (e: CalendarEvent, day: number, extra: Partial<WeekItem> = {}): WeekItem => ({
  event: e,
  day: day as WeekItem["day"],
  session: e.kind === "training" ? { eventId: e.id, md: "MD-3", plannedRpe: 7, focus: "Durata", doc: null } : null,
  rpes: [],
  present: 0,
  realMinutes: null,
  played: [],
  ...extra,
});
const week = (monday: string, items: WeekItem[]): WeekData => ({
  monday,
  items,
  md: [null, "MD+2", "MD+3", "MD-3", "MD-2", "MD-1", "MD"],
  matchDay: 6,
  compressed: false,
  matchChoice: null,
  teamMatchDay: 6,
});

describe("faster weeks", () => {
  it("copies a session with its time, Train's fields and the document without the teams", () => {
    const e = event("a", "training", "2026-11-17T18:30:00+01:00");
    const doc = {
      schema: "session/2",
      groups: [
        { id: "main", name: "Principale", kind: "main", playerIds: "rest", items: [{ id: "e1", name: "Rondo" }] },
      ],
      teams: [{ ids: ["p1"], sub: { A: ["p1"], B: [] }, goalkeepers: [] }],
    };
    const copy = sessionCopy(
      item(e, 1, { session: { eventId: "a", md: "MD+2", plannedRpe: 6, focus: "Ripresa", doc } }),
    );
    // The time of the device's time zone, as the week shows it.
    expect(copy).toMatchObject({
      day: 1,
      time: localParts(e.startsAt).time,
      minutes: 90,
      title: "Seduta a",
      md: "MD+2",
      plannedRpe: 6,
    });
    expect((copy.doc as { teams?: unknown }).teams).toBeUndefined();
    expect((copy.doc as { groups: { items: unknown[] }[] }).groups[0]!.items).toHaveLength(1);
  });

  it("plans the copy: match days skipped, sessions there kept unless replaced, a held one always kept", () => {
    const prev = week("2026-11-16", [
      item(event("a", "training", "2026-11-17T18:00:00+01:00"), 1),
      item(event("b", "training", "2026-11-19T18:00:00+01:00"), 3),
      item(event("c", "training", "2026-11-21T18:00:00+01:00"), 5),
      item(event("m", "match", "2026-11-22T15:00:00+01:00"), 6),
    ]);
    const sessions = [...weekSessions(prev), { ...weekSessions(prev)[0]!, day: 6 }];
    expect(sessions.map((s) => s.day)).toEqual([1, 3, 5, 6]);
    const target = week("2026-11-23", [
      item(event("x", "training", "2026-11-24T18:00:00+01:00"), 1),
      item(event("y", "training", "2026-11-26T18:00:00+01:00"), 3, { present: 12, rpes: [6] }),
      item(event("z", "match", "2026-11-29T15:00:00+01:00"), 6),
    ]);
    const keep = planCopy(sessions, target, false);
    expect(keep.create.map((s) => s.day)).toEqual([5]);
    expect(keep.remove).toEqual([]);
    expect(keep.skipped).toEqual([1, 3, 6]);
    const replace = planCopy(sessions, target, true);
    expect(replace.create.map((s) => s.day)).toEqual([1, 5]);
    expect(replace.remove.map((e) => e.id)).toEqual(["x"]);
    expect(replace.skipped).toEqual([3, 6]);
  });
});
