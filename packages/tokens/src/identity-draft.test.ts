/** I1: every candidate atmosphere and pitch passes the suite's contrast rules (≥ 4.5:1) before it is drawn. */
import { describe, expect, it } from "vitest";
import { contrast } from "./contrast";
import { atmosphere, pitch } from "./identity-draft";

describe("identity draft (I1)", () => {
  for (const [name, p] of Object.entries(atmosphere)) {
    it(`atmosphere ${name}: text, secondary text and amber text ≥ 4.5:1 on background and surfaces`, () => {
      for (const surface of [p.bg, p.surface1, p.surface2, p.surface3]) {
        expect(contrast(p.text, surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.textMuted, surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.accentText, surface)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(p.accentInk, p.accent)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.fieldBorder, p.surface1)).toBeGreaterThanOrEqual(3);
    });
  }
  // «erba» is today's pitch, drawn as reference: it fails both checks (the board shows the measures).
  for (const [name, p] of Object.entries(pitch).filter(([n]) => n !== "erba")) {
    it(`pitch ${name}: numbers ≥ 4.5:1 on the discs, teams A and B apart`, () => {
      expect(contrast(p.teamA.text, p.teamA.primary)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.teamB.text, p.teamB.primary)).toBeGreaterThanOrEqual(4.5);
      // Hollow discs are told apart by fill, the others by colour: in grey the two fills still differ.
      expect(contrast(p.teamA.primary, p.teamB.primary)).toBeGreaterThanOrEqual(1.5);
    });
  }
});
