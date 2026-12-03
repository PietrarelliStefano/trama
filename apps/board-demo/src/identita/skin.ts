/**
 * A candidate look applied to a block of the board: the atmosphere's colours as the suite's own CSS variables
 * (so the real @trama/ui components inside take them) plus the title and figure faces of the board.
 */
import type { CSSProperties } from "react";
import { contrast, cssVar } from "@trama/tokens";
import { atmosphere, titles, type Atmosphere, type PitchStyle, type TitleName } from "@trama/tokens/identity-draft";

export function skin(atm: Atmosphere, title: TitleName): CSSProperties {
  const palette = atmosphere[atm];
  const t = titles[title];
  const vars: Record<string, string | number> = Object.fromEntries(
    Object.entries(palette).map(([role, value]) => [cssVar(role), value]),
  );
  vars["--id-title-family"] = t.family;
  vars["--id-title-weight"] = t.weight;
  vars["--id-title-stretch"] = t.stretch;
  vars["--id-title-tracking"] = t.tracking;
  vars["--id-title-opsz"] = t.opsz === null ? "normal" : `"opsz" ${t.opsz}`;
  vars["--id-fig-family"] = t.figures;
  vars["--id-fig-stretch"] = t.figuresStretch;
  return vars as CSSProperties;
}

const fmt = (n: number) => n.toFixed(1).replace(".", ",");

/** Measured contrast of an atmosphere: text, secondary text and amber text on the background. */
export function atmosphereMeasures(atm: Atmosphere) {
  const p = atmosphere[atm];
  const worst = (fg: string) => Math.min(...[p.bg, p.surface1, p.surface2, p.surface3].map((s) => contrast(fg, s)));
  return { text: fmt(worst(p.text)), muted: fmt(worst(p.textMuted)), amber: fmt(worst(p.accentText)) };
}

/** Measured contrast of a pitch: numbers on each team's discs and the two teams' fills against each other (grey). */
export function pitchMeasures(style: PitchStyle) {
  return {
    a: fmt(contrast(style.teamA.text, style.teamA.primary)),
    b: fmt(contrast(style.teamB.text, style.teamB.primary)),
    grey: fmt(contrast(style.teamA.primary, style.teamB.primary)),
    ok:
      contrast(style.teamA.text, style.teamA.primary) >= 4.5 &&
      contrast(style.teamB.text, style.teamB.primary) >= 4.5 &&
      contrast(style.teamA.primary, style.teamB.primary) >= 1.5,
  };
}
