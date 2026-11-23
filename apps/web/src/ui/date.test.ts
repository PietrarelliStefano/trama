import { describe, expect, it } from "vitest";
import { dmyToIso, isoToDmy, maskDmy } from "./date";

describe("DateField text", () => {
  it("shows ISO days as gg/mm/aaaa", () => {
    expect(isoToDmy("2026-11-23")).toBe("23/11/2026");
    expect(isoToDmy("")).toBe("");
    expect(isoToDmy("23/11/2026")).toBe("");
  });

  it("puts the slashes in while typing digits", () => {
    expect(maskDmy("2")).toBe("2");
    expect(maskDmy("23")).toBe("23/");
    expect(maskDmy("2311")).toBe("23/11/");
    expect(maskDmy("23112026")).toBe("23/11/2026");
    expect(maskDmy("231120261")).toBe("23/11/2026");
    expect(maskDmy("23-11-2026")).toBe("23/11/2026");
  });

  it("does not put a slash back while deleting", () => {
    expect(maskDmy("23", false)).toBe("23");
    expect(maskDmy("23/11", false)).toBe("23/11");
  });

  it("closes a part early on a typed slash", () => {
    expect(maskDmy("1/")).toBe("01/");
    expect(maskDmy("1/2/")).toBe("01/02/");
    expect(maskDmy("1/2/2026")).toBe("01/02/2026");
    expect(maskDmy("23//")).toBe("23/");
  });

  it("reads real days only", () => {
    expect(dmyToIso("23/11/2026")).toBe("2026-11-23");
    expect(dmyToIso("1/2/2026")).toBe("2026-02-01");
    expect(dmyToIso("01/02/26")).toBe("2026-02-01");
    expect(dmyToIso("29/02/2028")).toBe("2028-02-29");
    expect(dmyToIso("29/02/2026")).toBeNull();
    expect(dmyToIso("31/04/2026")).toBeNull();
    expect(dmyToIso("00/01/2026")).toBeNull();
    expect(dmyToIso("12/13/2026")).toBeNull();
    expect(dmyToIso("23/11")).toBeNull();
    expect(dmyToIso("")).toBeNull();
  });
});
