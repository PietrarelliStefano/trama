import { describe, expect, it } from "vitest";
import { matchHref, readMatchHref, readReviewHref, readSessionHref, reviewHref, sessionHref } from "./links";

describe("addresses that open one thing", () => {
  it("a match on one of its steps", () => {
    expect(readMatchHref(matchHref("e-1", "risultato"))).toEqual({ eventId: "e-1", step: "result" });
    expect(readMatchHref(matchHref("e-1", "distinta"))).toEqual({ eventId: "e-1", step: "lineup" });
    expect(readMatchHref("#/partite/partita/e-1")).toEqual({ eventId: "e-1", step: "callup" });
    expect(readMatchHref("#/partite/classifica")).toBeNull();
  });

  it("a session, on a tab or not", () => {
    expect(readSessionHref(sessionHref("2026-11-23", "s-1", "dopo"))).toEqual({
      monday: "2026-11-23",
      eventId: "s-1",
      tab: "after",
    });
    expect(readSessionHref(sessionHref("2026-11-23", "s-1"))).toMatchObject({ tab: null });
    expect(readSessionHref("#/settimana/seduta/s-1")).toBeNull();
  });

  it("the review of a week", () => {
    expect(readReviewHref(reviewHref("2026-11-16"))).toBe("2026-11-16");
    expect(readReviewHref("#/settimana")).toBeNull();
  });
});
