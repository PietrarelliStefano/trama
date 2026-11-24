import { describe, expect, it } from "vitest";
import { maskHm, parseHm } from "./time";

describe("TimeField text", () => {
  it("puts the colon in while typing digits", () => {
    expect(maskHm("1")).toBe("1");
    expect(maskHm("18")).toBe("18:");
    expect(maskHm("183")).toBe("18:3");
    expect(maskHm("1830")).toBe("18:30");
    expect(maskHm("18301")).toBe("18:30");
    expect(maskHm("18.30")).toBe("18:30");
  });

  it("does not put the colon back while deleting", () => {
    expect(maskHm("18", false)).toBe("18");
  });

  it("closes the hour early on a typed colon", () => {
    expect(maskHm("9:")).toBe("09:");
    expect(maskHm("9:5")).toBe("09:5");
    expect(maskHm(":")).toBe("");
  });

  it("reads short and full forms on 24 hours", () => {
    expect(parseHm("18:30")).toBe("18:30");
    expect(parseHm("9")).toBe("09:00");
    expect(parseHm("18:")).toBe("18:00");
    expect(parseHm("9:5")).toBe("09:05");
    expect(parseHm("930")).toBe("09:30");
    expect(parseHm("1830")).toBe("18:30");
    expect(parseHm("00:00")).toBe("00:00");
    expect(parseHm("23:59")).toBe("23:59");
  });

  it("refuses what is not a time of day", () => {
    expect(parseHm("")).toBeNull();
    expect(parseHm("24:00")).toBeNull();
    expect(parseHm("18:60")).toBeNull();
    expect(parseHm("6:00 PM")).toBeNull();
    expect(parseHm("abc")).toBeNull();
  });
});
