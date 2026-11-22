/** iCal import: invented, anonymous calendars. */
import { describe, expect, it } from "vitest";
import { icsToEvent, parseIcs, planIcsImport, romeOffset } from "./ical";
import type { CalendarEvent } from "./types";

const ICS = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "BEGIN:VEVENT",
  "UID:g11@lega.example",
  "DTSTART:20261128T140000Z",
  "DTEND:20261128T155000Z",
  "SUMMARY:Juniores Prova - Squadra Alfa",
  "LOCATION:Campo comunale\\, via Roma 1",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:g12@lega.example",
  "DTSTART;TZID=Europe/Rome:20261206T103000",
  "SUMMARY:Squadra Beta vs Junio",
  " res Prova",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:all@club.example",
  "DTSTART;VALUE=DATE:20260715",
  "SUMMARY:Raduno",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:t1@club.example",
  "DTSTART;TZID=Europe/Rome:20261124T183000",
  "DTEND;TZID=Europe/Rome:20261124T200000",
  "SUMMARY:Allenamento",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:x@club.example",
  "DTSTART:20261130T180000",
  "SUMMARY:Rinviata",
  "STATUS:CANCELLED",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

describe("import iCal", () => {
  it("legge eventi, righe spezzate, ore UTC e locali, giorni interi; salta gli annullati", () => {
    const events = parseIcs(ICS);
    expect(events.map((e) => e.uid)).toEqual([
      "all@club.example",
      "t1@club.example",
      "g11@lega.example",
      "g12@lega.example",
    ]);
    const g11 = events.find((e) => e.uid === "g11@lega.example")!;
    expect(g11).toMatchObject({
      startsAt: "2026-11-28T15:00:00+01:00",
      durationMin: 110,
      location: "Campo comunale, via Roma 1",
    });
    expect(events.find((e) => e.uid === "g12@lega.example")!.summary).toBe("Squadra Beta vs Juniores Prova");
    expect(events.find((e) => e.uid === "all@club.example")).toMatchObject({
      allDay: true,
      startsAt: "2026-07-15T12:00:00+02:00",
    });
    expect(events.find((e) => e.uid === "t1@club.example")!.durationMin).toBe(90);
    expect(() => parseIcs("non è un calendario")).toThrow();
  });

  it("ora legale di Roma", () => {
    expect(romeOffset(new Date(Date.UTC(2026, 6, 1)))).toBe("+02:00");
    expect(romeOffset(new Date(Date.UTC(2026, 11, 1)))).toBe("+01:00");
    expect(romeOffset(new Date(Date.UTC(2026, 2, 29, 0, 30)))).toBe("+01:00");
    expect(romeOffset(new Date(Date.UTC(2026, 2, 29, 1, 30)))).toBe("+02:00");
  });

  it("partita con la nostra squadra da un lato (prima = in casa), allenamento, altro", () => {
    const [raduno, allenamento, casa, trasferta] = parseIcs(ICS);
    expect(icsToEvent(casa!, ["Juniores Prova"])).toMatchObject({
      kind: "match",
      match: { opponent: "Squadra Alfa", home: true },
      source: "ical",
    });
    expect(icsToEvent(trasferta!, ["juniores prova"])).toMatchObject({
      kind: "match",
      match: { opponent: "Squadra Beta", home: false },
    });
    expect(icsToEvent(allenamento!, ["Juniores Prova"]).kind).toBe("training");
    expect(icsToEvent(raduno!, ["Juniores Prova"])).toMatchObject({ kind: "other", title: "Raduno" });
  });

  it("reimportare aggiorna senza doppioni e tiene il risultato già inserito", () => {
    const events = parseIcs(ICS);
    const existing = [
      {
        id: "e1",
        source: "ical",
        sourceUid: "g11@lega.example",
        kind: "match",
        match: { opponent: "Squadra Alfa", home: true, goalsFor: 2, goalsAgainst: 1 },
      },
    ] as unknown as CalendarEvent[];
    const plan = planIcsImport(events, existing, ["Juniores Prova"]);
    expect(plan.create).toHaveLength(3);
    expect(plan.update).toEqual([
      expect.objectContaining({
        id: "e1",
        input: expect.objectContaining({ match: expect.objectContaining({ goalsFor: 2, goalsAgainst: 1 }) }),
      }),
    ]);
    expect([plan.matches, plan.trainings, plan.others]).toEqual([2, 1, 1]);
  });
});
