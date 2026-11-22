/**
 * Geometry of the sign-in arrow (docs/BRAND.md §11): one big tactical run that goes round the texts,
 * from bottom left to top right (on a phone it stays in the room under the button). Pure, in pixels.
 */
export interface Pt {
  x: number;
  y: number;
}

type Cubic = [Pt, Pt, Pt, Pt];

/** Two cubic Bézier segments, in fractions of the screen: landscape and portrait. */
const WIDE: Cubic[] = [
  [
    { x: 0.07, y: 0.86 },
    { x: 0.3, y: 1.02 },
    { x: 0.62, y: 0.98 },
    { x: 0.8, y: 0.74 },
  ],
  [
    { x: 0.8, y: 0.74 },
    { x: 0.92, y: 0.58 },
    { x: 0.91, y: 0.36 },
    { x: 0.86, y: 0.2 },
  ],
];
const TALL: Cubic[] = [
  [
    { x: 0.08, y: 0.96 },
    { x: 0.35, y: 1.0 },
    { x: 0.62, y: 0.96 },
    { x: 0.8, y: 0.9 },
  ],
  [
    { x: 0.8, y: 0.9 },
    { x: 0.94, y: 0.87 },
    { x: 0.95, y: 0.84 },
    { x: 0.87, y: 0.81 },
  ],
];

const bezier = ([a, b, c, d]: Cubic, t: number): Pt => {
  const u = 1 - t;
  return {
    x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x,
    y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y,
  };
};

export interface ArrowPath {
  /** SVG path data. */
  d: string;
  /** Points along the path, evenly spaced by parameter, with their distance from the start. */
  samples: (Pt & { at: number })[];
  /** Total length in pixels. */
  length: number;
}

/** The arrow for a `w × h` screen. */
export function arrowPath(w: number, h: number, n = 240): ArrowPath {
  const segs = (w >= h * 1.1 ? WIDE : TALL).map((c) => c.map((p) => ({ x: p.x * w, y: p.y * h })) as Cubic);
  const f = (p: Pt) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  const d = `M ${f(segs[0]![0])} ` + segs.map(([, b, c, e]) => `C ${f(b)} ${f(c)} ${f(e)}`).join(" ");
  const samples: (Pt & { at: number })[] = [];
  let at = 0;
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * segs.length;
    const k = Math.min(segs.length - 1, Math.floor(t));
    const p = bezier(segs[k]!, t - k);
    if (samples.length) at += Math.hypot(p.x - samples[samples.length - 1]!.x, p.y - samples[samples.length - 1]!.y);
    samples.push({ ...p, at });
  }
  return { d, samples, length: at };
}

/**
 * How far along the arrow (0–1) the point nearest to `p` is, if `p` is within `reach` pixels of the
 * path; otherwise null (the mouse is elsewhere: the arrow stays as it is).
 */
export function progressAt(path: ArrowPath, p: Pt, reach: number): number | null {
  let best = -1;
  let dist = reach;
  path.samples.forEach((s, i) => {
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    if (d < dist) {
      dist = d;
      best = i;
    }
  });
  return best < 0 ? null : path.samples[best]!.at / path.length;
}

/** The tip of the arrow drawn up to `f` (0–1) and its direction, for the arrowhead. */
export function tipAt(path: ArrowPath, f: number): { at: Pt; angle: number } {
  const target = Math.max(0, Math.min(1, f)) * path.length;
  const i = Math.max(
    1,
    path.samples.findIndex((s) => s.at >= target),
  );
  const a = path.samples[i - 1]!;
  const b = path.samples[i]!;
  const k = b.at > a.at ? (target - a.at) / (b.at - a.at) : 0;
  return {
    at: { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k },
    angle: Math.atan2(b.y - a.y, b.x - a.x),
  };
}
