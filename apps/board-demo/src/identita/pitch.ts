/**
 * The board engine's drawing, restyled with a candidate pitch of the identity board (I1). The engine
 * (`board-render`, lane 2) is not touched: the draw list it builds is repainted here, colour by colour.
 */
import { stillScene, type BoardDoc } from "@trama/board-core";
import { buildDrawList, drawListToSvg, luminance, type Primitive } from "@trama/board-render";
import { field, pitchObjects } from "@trama/tokens";
import type { PitchStyle } from "@trama/tokens/identity-draft";

/** The board with the style's teams (fill, ring, number) and today's stripes for the reference pitch. */
function styledDoc(doc: BoardDoc, style: PitchStyle): BoardDoc {
  return {
    ...doc,
    pitch: { ...doc.pitch, surface: style.stripe ? "stripes" : "grass" },
    teams: doc.teams.map((t) =>
      t.id === "A" ? { ...t, ...style.teamA } : t.id === "B" ? { ...t, ...style.teamB } : t,
    ),
  };
}

function repaint(p: Primitive, style: PitchStyle, light: boolean): Primitive | null {
  // Player photos (board-render's `image`) have no paint to restyle.
  if (p.t === "image") return p;
  const out = { ...p };
  if (p.fill === field.grassStripe) {
    if (!style.stripe) return null;
    out.fill = style.stripe;
  } else if (p.fill === field.grass) out.fill = style.base;
  if (p.stroke === field.line) {
    out.stroke = style.line;
    if (p.lw) out.lw = p.lw * style.lineWeight;
  }
  // Arrows and texts drawn on the pitch: white on dark pitches, ink on paper.
  if (p.t === "path" && p.stroke === pitchObjects.white && !p.fill) out.stroke = style.ink;
  if (p.t === "text" && p.fill === pitchObjects.white) out.fill = style.ink;
  if (p.stroke === pitchObjects.textOutline) out.stroke = style.halo;
  // On paper the arrows' drop shadow reads as dirt.
  if (p.stroke === pitchObjects.arrowShadow && light) return null;
  return out;
}

export interface PitchOptions {
  phase?: number;
  /** Portrait (9:16): team A attacks upwards. */
  rotate?: boolean;
  label: string;
}

export function pitchSvg(doc: BoardDoc, style: PitchStyle, { phase = 0, rotate = false, label }: PitchOptions): string {
  const list = buildDrawList(stillScene(styledDoc(doc, style), phase), { rotate });
  const light = luminance(style.base) > 0.4;
  const primitives = list.primitives.map((p) => repaint(p, style, light)).filter((p): p is Primitive => p !== null);
  return drawListToSvg({ ...list, background: style.base, primitives }, { label });
}
