import { describe, expect, it } from "vitest";
import { parseEmails, validCohort } from "./access";

describe("parseEmails", () => {
  it("splits on commas, semicolons, spaces and new lines, lowercases and drops doubles", () => {
    expect(parseEmails(" Mister@Esempio.test, vice@esempio.test;\nmister@esempio.test  prep@esempio.test ")).toEqual({
      valid: ["mister@esempio.test", "vice@esempio.test", "prep@esempio.test"],
      invalid: [],
    });
  });
  it("keeps the addresses that are not valid apart", () => {
    expect(parseEmails("ok@esempio.test, senza-chiocciola, a@b, @esempio.test")).toEqual({
      valid: ["ok@esempio.test"],
      invalid: ["senza-chiocciola", "a@b", "@esempio.test"],
    });
  });
  it("gives nothing for an empty text", () => {
    expect(parseEmails("  \n ,; ")).toEqual({ valid: [], invalid: [] });
  });
});

describe("validCohort", () => {
  it("accepts lowercase letters, digits and dashes up to 30 characters", () => {
    expect(validCohort("ondata-1")).toBe(true);
    expect(validCohort("a".repeat(30))).toBe(true);
  });
  it("refuses capitals, spaces, a leading dash and long names", () => {
    for (const c of ["Ondata-1", "ondata 1", "-ondata", "", "a".repeat(31)]) expect(validCohort(c)).toBe(false);
  });
});
