/** Geometry for the draw list: partial paths (draw-in reveal) and hatching clipped to a shape. */
import type { Vec } from "@trama/board-core";

/** Points of a straight or quadratic path, densely sampled, with cumulative lengths. */
export function samplePath(points: readonly Vec[], via?: Vec): { pts: Vec[]; cum: number[] } {
  const pts: Vec[] = [];
  if (via && points.length === 2) {
    const [from, to] = points as [Vec, Vec];
    const N = 48;
    for (let k = 0; k <= N; k++) {
      const s = k / N;
      const u = 1 - s;
      pts.push({
        x: u * u * from.x + 2 * u * s * via.x + s * s * to.x,
        y: u * u * from.y + 2 * u * s * via.y + s * s * to.y,
      });
    }
  } else {
    pts.push(...points.map((p) => ({ x: p.x, y: p.y })));
  }
  const cum = [0];
  for (let k = 1; k < pts.length; k++)
    cum.push(cum[k - 1]! + Math.hypot(pts[k]!.x - pts[k - 1]!.x, pts[k]!.y - pts[k - 1]!.y));
  return { pts, cum };
}

/** The first `fraction` (0–1) of a polyline, by length. */
export function truncate(points: readonly Vec[], fraction: number): Vec[] {
  if (fraction >= 1) return points.map((p) => ({ x: p.x, y: p.y }));
  const { pts, cum } = samplePath(points);
  const target = Math.max(0, fraction) * cum[cum.length - 1]!;
  const out: Vec[] = [pts[0]!];
  for (let k = 1; k < pts.length; k++) {
    if (cum[k]! < target) {
      out.push(pts[k]!);
      continue;
    }
    const seg = cum[k]! - cum[k - 1]!;
    const s = seg > 0 ? (target - cum[k - 1]!) / seg : 0;
    out.push({
      x: pts[k - 1]!.x + (pts[k]!.x - pts[k - 1]!.x) * s,
      y: pts[k - 1]!.y + (pts[k]!.y - pts[k - 1]!.y) * s,
    });
    break;
  }
  return out;
}

/** Ellipse inscribed in the box p–q, as a polygon. */
export function ellipsePolygon(p: Vec, q: Vec, n = 48): Vec[] {
  const cx = (p.x + q.x) / 2;
  const cy = (p.y + q.y) / 2;
  const rx = Math.abs(p.x - q.x) / 2;
  const ry = Math.abs(p.y - q.y) / 2;
  return Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2;
    return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) };
  });
}

export function rectPolygon(p: Vec, q: Vec): Vec[] {
  return [
    { x: p.x, y: p.y },
    { x: q.x, y: p.y },
    { x: q.x, y: q.y },
    { x: p.x, y: q.y },
  ];
}

/**
 * Diagonal hatching (45°) inside any polygon, convex or not: each hatch line is cut where it
 * crosses the edges, and the inside pieces (even-odd) are kept. Returns segments.
 */
export function hatch(polygon: readonly Vec[], gap: number): Array<[Vec, Vec]> {
  if (polygon.length < 3 || gap <= 0) return [];
  // Lines x − y = c, i.e. points (t + c, t). Range of c over the polygon:
  const cs = polygon.map((p) => p.x - p.y);
  const cMin = Math.min(...cs);
  const cMax = Math.max(...cs);
  const out: Array<[Vec, Vec]> = [];
  const first = Math.ceil(cMin / gap) * gap;
  for (let c = first; c <= cMax; c += gap) {
    const ts: number[] = [];
    for (let k = 0; k < polygon.length; k++) {
      const a = polygon[k]!;
      const b = polygon[(k + 1) % polygon.length]!;
      const fa = a.x - a.y - c;
      const fb = b.x - b.y - c;
      // Half-open rule: an edge counts if its ends lie on different sides (vertices once).
      if (fa > 0 === fb > 0) continue;
      const s = fa / (fa - fb);
      ts.push(a.y + (b.y - a.y) * s);
    }
    ts.sort((u, v) => u - v);
    for (let k = 0; k + 1 < ts.length; k += 2) {
      const t0 = ts[k]!;
      const t1 = ts[k + 1]!;
      if (t1 - t0 > 1e-6)
        out.push([
          { x: t0 + c, y: t0 },
          { x: t1 + c, y: t1 },
        ]);
    }
  }
  return out;
}

/**
 * Cuts a polyline where it leaves the circle (`center`, `r`) at its start, or where it enters it at
 * its end: arrows and links then stop at a player's edge instead of under the disc.
 */
export function cutAtCircle(points: readonly Vec[], center: Vec, r: number, end: "start" | "end"): Vec[] {
  const pts = end === "start" ? [...points] : [...points].reverse();
  const inside = (p: Vec) => Math.hypot(p.x - center.x, p.y - center.y) < r;
  if (!pts.length || !inside(pts[0]!)) return end === "start" ? pts : pts.reverse();
  let k = 1;
  while (k < pts.length && inside(pts[k]!)) k++;
  if (k >= pts.length) return [];
  // Crossing on the segment pts[k-1] → pts[k] (inside → outside): solve |a + t(b−a) − c| = r.
  const a = pts[k - 1]!;
  const b = pts[k]!;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const fx = a.x - center.x;
  const fy = a.y - center.y;
  const A = dx * dx + dy * dy;
  const B = 2 * (fx * dx + fy * dy);
  const C = fx * fx + fy * fy - r * r;
  const t = A > 0 ? (-B + Math.sqrt(Math.max(0, B * B - 4 * A * C))) / (2 * A) : 0;
  const cut = [{ x: a.x + dx * t, y: a.y + dy * t }, ...pts.slice(k)];
  return end === "start" ? cut : cut.reverse();
}

/** Length of a polyline. */
export const pathLength = (pts: readonly Vec[]): number => {
  let l = 0;
  for (let k = 1; k < pts.length; k++) l += Math.hypot(pts[k]!.x - pts[k - 1]!.x, pts[k]!.y - pts[k - 1]!.y);
  return l;
};
