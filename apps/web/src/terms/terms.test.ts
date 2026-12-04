import { describe, expect, it } from "vitest";
import { accepted, mayEnter, termsLinks, TERMS_VERSION } from "./terms";

describe("terms of the beta", () => {
  it("the version is a date, as the database accepts it", () => {
    expect(TERMS_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("only the current version opens the app", () => {
    expect(accepted(null)).toBe(false);
    expect(accepted({ version: TERMS_VERSION, acceptedAt: "2026-12-03T10:00:00Z" })).toBe(true);
    expect(accepted({ version: "2026-11-01", acceptedAt: "2026-11-01T10:00:00Z" })).toBe(false);
  });

  it("the admin enters without accepting, testers only with the current version", () => {
    expect(mayEnter(null, true)).toBe(true);
    expect(mayEnter({ version: "2026-11-01", acceptedAt: "2026-11-01T10:00:00Z" }, true)).toBe(true);
    expect(mayEnter(null, false)).toBe(false);
    expect(mayEnter({ version: TERMS_VERSION, acceptedAt: "2026-12-04T10:00:00Z" }, false)).toBe(true);
  });

  it("links to the site's pages, with or without VITE_SITE_URL", () => {
    expect(termsLinks("")).toEqual({
      terms: "https://tramafootball.com/termini-beta",
      privacy: "https://tramafootball.com/privacy",
    });
    expect(termsLinks("https://esempio.test/").terms).toBe("https://esempio.test/termini-beta");
  });
});
