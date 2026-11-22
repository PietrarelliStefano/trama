import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrast } from "./contrast";
import { tokensCss } from "./css";
import { field, ui } from "./tokens";

describe("tokens.css", () => {
  it("is exactly what the constants generate (run build:css after changing tokens.ts)", () => {
    expect(readFileSync(join(import.meta.dirname, "../tokens.css"), "utf8")).toBe(tokensCss());
  });

  it("has every interface role in both themes", () => {
    const css = tokensCss();
    for (const role of Object.keys(ui.dark))
      expect(css).toContain(`--trama-${role.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}:`);
    expect(Object.keys(ui.light)).toEqual(Object.keys(ui.dark));
  });
});

describe("contrast (BRAND §3: WCAG AA)", () => {
  it.each(["dark", "light"] as const)("%s theme: texts ≥ 4.5:1, borders and focus ≥ 3:1", (theme) => {
    const t = ui[theme];
    expect(contrast(t.accentInk, t.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.text, t.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.text, t.panel)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.textMuted, t.panel)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.accentText, t.panel)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.dangerInk, t.dangerFill)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.fieldBorder, t.panel)).toBeGreaterThanOrEqual(3);
    expect(contrast(t.focus, t.panel)).toBeGreaterThanOrEqual(3);
    expect(contrast(t.select, t.panel)).toBeGreaterThanOrEqual(3);
  });

  it("never white text on amber", () => {
    expect(contrast("#FFFFFF", ui.dark.accent)).toBeLessThan(4.5);
  });

  it("team colours are not amber; the label pill takes dark text", () => {
    for (const c of [field.teamA, field.teamB, field.teamN]) expect(c).not.toBe(ui.dark.accent);
    expect(contrast(field.tagPill, "#1D1503")).toBeGreaterThanOrEqual(4.5);
  });
});
