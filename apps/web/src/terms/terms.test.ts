import { describe, expect, it } from "vitest";
import { accepted, termsLinks, TERMS_VERSION } from "./terms";

describe("terms of the beta", () => {
  it("the version is a date, as the database accepts it", () => {
    expect(TERMS_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("only the current version opens the app", () => {
    expect(accepted(null)).toBe(false);
    expect(accepted({ version: TERMS_VERSION, acceptedAt: "2026-12-03T10:00:00Z" })).toBe(true);
    expect(accepted({ version: "2026-11-01", acceptedAt: "2026-11-01T10:00:00Z" })).toBe(false);
  });

  it("links to the site's pages, with or without VITE_SITE_URL", () => {
    expect(termsLinks("")).toEqual({
      terms: "https://tramafootball.com/termini-beta",
      privacy: "https://tramafootball.com/privacy",
    });
    expect(termsLinks("https://esempio.test/").terms).toBe("https://esempio.test/termini-beta");
  });
});
