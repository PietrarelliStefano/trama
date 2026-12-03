import { describe, expect, it } from "vitest";
import { dmy, eventLabel, originLabel, when } from "./format";

describe("admin formats", () => {
  const now = new Date(2026, 10, 25, 20, 0); // Wednesday 25/11/2026
  it("says today, yesterday, the weekday, then the date", () => {
    expect(when(new Date(2026, 10, 25, 18, 42).toISOString(), now)).toBe("oggi 18:42");
    expect(when(new Date(2026, 10, 24, 21, 5).toISOString(), now)).toBe("ieri 21:05");
    expect(when(new Date(2026, 10, 23, 22, 14).toISOString(), now)).toBe("lun 22:14");
    expect(when(new Date(2026, 10, 17, 9, 0).toISOString(), now)).toBe("17/11");
    expect(when(null, now)).toBe("mai");
    expect(dmy(new Date(2026, 0, 5).toISOString())).toBe("05/01/2026");
  });

  it("writes events in Italian with their properties", () => {
    expect(eventLabel("attendance.saved", { with_rpe: true })).toBe("Ha segnato le presenze (con RPE)");
    expect(eventLabel("board.exported", { format: "mp4" })).toBe("Ha esportato una lavagna (mp4)");
    expect(eventLabel("ai.used", { kind: "week", ok: false })).toBe("Ha usato l'assistente (week, non riuscita)");
    expect(eventLabel("player.created", {})).toBe("Ha aggiunto un giocatore");
  });
});

describe("origin of the tester", () => {
  it("labels the values of the list, invitations and the rest", () => {
    expect(originLabel("ig-bio", null)).toBe("Instagram, bio");
    expect(originLabel("invito", "marco")).toBe("invito-marco");
    expect(originLabel("altro", "newsletter")).toBe("Altro: newsletter");
    expect(originLabel("diretto", null)).toBe("Diretto");
    expect(originLabel(null, null)).toBe("—");
  });
});
