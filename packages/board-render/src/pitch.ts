/** Pitch drawing: surface, stripes and regulation lines (port of TrainMind's `svgBoard`). */
import type { Pitch } from "@trama/board-core";
import type { PathCmd, Primitive } from "./primitives";
import { SURFACES, type Metrics } from "./style";

/** Half-width of the penalty arc where it meets the box: √(9.15² − 5.5²). */
const ARC_HALF = 7.31;
const ARC_ANGLE = Math.atan2(ARC_HALF, 5.5);

export function pitchPrimitives(pitch: Pitch, m: Metrics): Primitive[] {
  const { w, h } = pitch;
  const surface = SURFACES[pitch.surface];
  const line = surface.line;
  const lw = m.lw * (surface.lineWeight ?? 1);
  const out: Primitive[] = [{ t: "rect", x: 0, y: 0, w, h, fill: surface.base }];

  if (surface.stripe) {
    const n = Math.max(4, Math.round(w / 7));
    if (surface.checker) {
      // Squares of about the stripe width, alternating in both directions.
      const rows = Math.max(3, Math.round(h / (w / n)));
      for (let i = 0; i < n; i++)
        for (let j = 0; j < rows; j++)
          if ((i + j) % 2)
            out.push({ t: "rect", x: (i * w) / n, y: (j * h) / rows, w: w / n, h: h / rows, fill: surface.stripe });
    } else {
      for (let i = 1; i < n; i += 2) out.push({ t: "rect", x: (i * w) / n, y: 0, w: w / n, h, fill: surface.stripe });
    }
  }
  const stroke = { stroke: line, lw };
  out.push({ t: "rect", x: 0, y: 0, w, h, fill: "none", ...stroke });
  if (pitch.marks === "none") return out;

  const cy = h / 2;
  const box = (right: boolean) => {
    const bx = right ? w - 16.5 : 0;
    const gx = right ? w - 5.5 : 0;
    const sx = right ? w - 11 : 11;
    out.push(
      { t: "rect", x: bx, y: cy - 20.16, w: 16.5, h: 40.32, fill: "none", ...stroke },
      { t: "rect", x: gx, y: cy - 9.16, w: 5.5, h: 18.32, fill: "none", ...stroke },
      { t: "circle", cx: sx, cy, r: lw * 1.6, fill: line },
    );
    const arc: PathCmd = right
      ? { c: "A", cx: sx, cy, r: 9.15, a0: ARC_ANGLE - Math.PI, a1: Math.PI - ARC_ANGLE, ccw: true }
      : { c: "A", cx: sx, cy, r: 9.15, a0: -ARC_ANGLE, a1: ARC_ANGLE };
    out.push({ t: "path", d: [arc], fill: "none", ...stroke });
  };

  switch (pitch.kind) {
    case "full":
      out.push(
        {
          t: "path",
          d: [
            { c: "M", x: w / 2, y: 0 },
            { c: "L", x: w / 2, y: h },
          ],
          fill: "none",
          ...stroke,
        },
        { t: "circle", cx: w / 2, cy, r: 9.15, fill: "none", ...stroke },
      );
      box(false);
      box(true);
      break;
    case "half":
      out.push({
        t: "path",
        d: [{ c: "A", cx: 0, cy, r: 9.15, a0: -Math.PI / 2, a1: Math.PI / 2 }],
        fill: "none",
        ...stroke,
      });
      box(true);
      break;
    case "box":
      box(true);
      break;
    case "rect":
      break;
  }
  return out;
}
