/** Small 2D helpers in metres. Pure, allocation-light. */

export interface Vec {
  x: number;
  y: number;
}

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

export const lerp = (a: number, b: number, s: number): number => a + (b - a) * s;

export const lerpVec = (a: Vec, b: Vec, s: number): Vec => ({ x: lerp(a.x, b.x, s), y: lerp(a.y, b.y, s) });

/** Point at `s` on the quadratic Bézier a → b with control point c. */
export function quadPoint(a: Vec, c: Vec, b: Vec, s: number): Vec {
  const u = 1 - s;
  return { x: u * u * a.x + 2 * u * s * c.x + s * s * b.x, y: u * u * a.y + 2 * u * s * c.y + s * s * b.y };
}

/** Derivative (direction of travel) at `s` on the quadratic Bézier. */
export function quadTangent(a: Vec, c: Vec, b: Vec, s: number): Vec {
  return { x: 2 * (1 - s) * (c.x - a.x) + 2 * s * (b.x - c.x), y: 2 * (1 - s) * (c.y - a.y) + 2 * s * (b.y - c.y) };
}

/** Normalised vector, or null if (almost) zero. */
export function unit(v: Vec): Vec | null {
  const len = Math.hypot(v.x, v.y);
  return len < 1e-9 ? null : { x: v.x / len, y: v.y / len };
}

/** Interpolates two angles in radians along the shortest arc. */
export function lerpAngle(a: number, b: number, s: number): number {
  let d = (b - a) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return a + d * s;
}

/** Same as `lerpAngle`, in degrees. */
export const lerpDegrees = (a: number, b: number, s: number): number =>
  (lerpAngle((a * Math.PI) / 180, (b * Math.PI) / 180, s) * 180) / Math.PI;
