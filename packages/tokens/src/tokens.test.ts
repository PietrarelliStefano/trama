import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrast } from "./contrast";
import { tokensCss } from "./css";
import { app, field, font, motion, type, ui } from "./tokens";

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
    expect(contrast(t.danger, t.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.danger, t.panel)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.fieldBorder, t.panel)).toBeGreaterThanOrEqual(3);
    expect(contrast(t.focus, t.panel)).toBeGreaterThanOrEqual(3);
    expect(contrast(t.select, t.panel)).toBeGreaterThanOrEqual(3);
  });

  it.each(["dark", "light"] as const)(
    "%s theme: secondary text ≥ 4.5:1 on the background and every surface",
    (theme) => {
      const t = ui[theme];
      for (const surface of [t.bg, t.panel, t.surface1, t.surface2, t.surface3])
        expect(contrast(t.textMuted, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.slate, t.surface1)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.productBoard, t.panel)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it("tokens 2.0: secondary text 8.5:1 on the dark background, match is the amber, board the sky blue", () => {
    expect(contrast(ui.dark.textMuted, ui.dark.bg)).toBeGreaterThanOrEqual(8.4);
    expect(ui.dark.match).toBe(ui.dark.accent);
    expect(ui.light.match).toBe(ui.light.accent);
    expect(app.board).toBe("#3FB8E6");
  });

  it("never white text on amber", () => {
    expect(contrast("#FFFFFF", ui.dark.accent)).toBeLessThan(4.5);
  });

  it("team colours are not amber; the label pill takes dark text", () => {
    for (const c of [field.teamA, field.teamB, field.teamN]) expect(c).not.toBe(ui.dark.accent);
    expect(contrast(field.tagPill, "#1D1503")).toBeGreaterThanOrEqual(4.5);
  });
});

describe("type and motion (tokens 2.0)", () => {
  it("has the scale of the 2.0 plan", () => {
    expect([type.page.size, type.section.size, type.text.size, type.label.size]).toEqual([40, 16, 14, 13]);
    expect([type.dataSm.size, type.dataMd.size, type.dataLg.size]).toEqual([24, 36, 120]);
    expect(tokensCss()).toContain("--trama-type-page-size: 40px;");
    expect(tokensCss()).toContain("--trama-type-data-lg-size: 120px;");
  });

  it("has the panel and tick durations", () => {
    expect([motion.panel, motion.tick]).toEqual([240, 180]);
    expect(tokensCss()).toContain("--trama-motion-panel: 240ms;");
  });
});

describe("identity 3.0 (BRAND §13)", () => {
  it("Trama pitch: numbers ≥ 4.5:1 on both teams, teams apart in grey, never amber", () => {
    const t = field.trama;
    expect(contrast(t.teamAText, t.teamA)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.teamBText, t.teamB)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.teamNText, t.teamN)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.teamA, t.teamB)).toBeGreaterThanOrEqual(1.5);
    expect(contrast(t.teamN, t.teamA)).toBeGreaterThanOrEqual(1.5);
    expect(contrast(t.teamN, t.teamB)).toBeGreaterThanOrEqual(1.5);
    for (const c of [t.teamA, t.teamB, t.teamN]) expect(c).not.toBe(ui.dark.accent);
    expect(tokensCss()).toContain("--trama-field-trama-grass: #14281A;");
  });

  it("titles in Archivo at full width, figures in Archivo at 62 %, body in Inter", () => {
    expect([type.page.font, type.section.font]).toEqual([font.title, font.title]);
    for (const d of [type.dataSm, type.dataMd, type.dataLg]) expect([d.font, d.stretch]).toEqual([font.figures, "62%"]);
    expect(type.text.font).toBe(font.text);
    expect(tokensCss()).toContain("--trama-type-data-md-stretch: 62%;");
  });
});
