/** E3: the card of a day does not repeat the MD label the day already shows. */
import { describe, expect, it, vi } from "vitest";

vi.mock("../../store", () => ({ core: {} }));
const { cardTitle } = await import("./week");

describe("title of a day's card", () => {
  it("drops the MD label at the end, whatever the separator", () => {
    expect(cardTitle("Attivazione · MD-1", "MD-1")).toBe("Attivazione");
    expect(cardTitle("Recupero - MD+1", "MD+1")).toBe("Recupero");
    expect(cardTitle("Forza: MD-4", "MD-4")).toBe("Forza");
  });

  it("keeps the rest: another label, a title that is only the label, no label", () => {
    expect(cardTitle("Attivazione · MD-1", "MD-2")).toBe("Attivazione · MD-1");
    expect(cardTitle("MD-3", "MD-3")).toBe("MD-3");
    expect(cardTitle("Tattica", null)).toBe("Tattica");
  });
});
