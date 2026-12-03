import { describe, expect, it } from "vitest";
import { threadDays, weekProfile } from "./profile";

const DAYS = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

describe("weekProfile", () => {
  it("planned for every day, done only up to today, MD labels and the match marked", () => {
    const days = weekProfile(
      [null, "MD+2", null, "MD-3", "MD-2", "MD-1", "MD"],
      [0, 412.4, 0, 600, 480, 300, 0],
      [0, 380.6, 0, 0, 0, 0, 0],
      "2026-11-23",
      "2026-11-25",
      DAYS,
    );
    expect(days.map((d) => d.label)).toEqual(["Lun", "MD+2", "Mer", "MD-3", "MD-2", "MD-1", "MD"]);
    expect(days[1]).toEqual({ label: "MD+2", planned: 412, real: 381 });
    expect(days[2]).toEqual({ label: "Mer", planned: 0, real: 0, today: true });
    expect(days[3]!.real).toBeNull();
    expect(days[6]).toMatchObject({ label: "MD", match: true, real: null });
  });
});

describe("threadDays", () => {
  const event = (id: string, kind: "training" | "match", title: string | null, opponent?: string) =>
    ({ id, kind, title, ...(opponent ? { match: { opponent } } : {}) }) as never;
  const text = {
    dayNames: DAYS,
    session: "Seduta",
    match: "Partita",
    openSession: (t: string) => `Apri la seduta: ${t}`,
    sessionHref: (e: { id: string }) => `#/s/${e.id}`,
    matchHref: (e: { id: string }) => `#/p/${e.id}`,
  };

  it("adds date, what the day holds and its link; the MD is not repeated in the name", () => {
    const profile = weekProfile(
      [null, "MD-3", null, null, null, null, "MD"],
      [0, 600, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
      "2026-11-30",
      "2026-11-30",
      DAYS,
    );
    const days = threadDays(
      profile,
      [
        { day: 1, event: event("t1", "training", "Durata · MD-3") },
        { day: 6, event: event("m1", "match", null, "Avversaria") },
      ],
      "2026-11-30",
      text,
    );
    expect(days[0]).toMatchObject({ date: "lun 30" });
    expect(days[0]!.href).toBeUndefined();
    expect(days[1]).toMatchObject({
      date: "mar 1",
      name: "Durata",
      href: "#/s/t1",
      linkLabel: "Apri la seduta: Durata · MD-3",
    });
    expect(days[6]).toMatchObject({ date: "dom 6", name: "Partita · Avversaria", href: "#/p/m1" });
  });
});
