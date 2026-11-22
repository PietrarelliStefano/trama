/** Hit testing in metres on a resolved scene (entities above annotations, like the drawing). */
import type { Scene, SceneAnnotation, SceneEntity, Vec } from "@trama/board-core";
import { metrics } from "@trama/board-render";

export type Hit = { kind: "entity"; id: string } | { kind: "annotation"; id: string; part: "body" | "from" | "to" };

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

function segDist(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Samples a straight or quadratic path. */
export function pathPoints(from: Vec, to: Vec, via?: Vec): Vec[] {
  if (!via) return [from, to];
  const out: Vec[] = [];
  for (let k = 0; k <= 24; k++) {
    const s = k / 24;
    const u = 1 - s;
    out.push({
      x: u * u * from.x + 2 * u * s * via.x + s * s * to.x,
      y: u * u * from.y + 2 * u * s * via.y + s * s * to.y,
    });
  }
  return out;
}

function polylineDist(p: Vec, pts: Vec[], closed = false): number {
  let d = Infinity;
  for (let k = 1; k < pts.length; k++) d = Math.min(d, segDist(p, pts[k - 1]!, pts[k]!));
  if (closed && pts.length > 2) d = Math.min(d, segDist(p, pts.at(-1)!, pts[0]!));
  return d;
}

function insidePolygon(p: Vec, pts: Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]!;
    const b = pts[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Radius within which a tap selects the entity. */
export function entityRadius(e: Pick<SceneEntity, "kind">, pr: number): number {
  switch (e.kind) {
    case "player":
    case "goalkeeper":
      return pr * 1.35;
    case "ball":
      return pr * 0.9;
    case "goal":
      return 3.8;
    case "ladder":
      return 2.2;
    case "minigoal":
      return Math.max(1.2, pr * 1.4);
    default:
      return Math.max(0.8, pr);
  }
}

export function hitEntity(scene: Scene, p: Vec, pr: number, exclude?: ReadonlySet<string>): SceneEntity | undefined {
  let best: SceneEntity | undefined;
  let bestD = Infinity;
  for (const e of scene.entities) {
    if (exclude?.has(e.id)) continue;
    const d = dist(e, p);
    if (d <= entityRadius(e, pr) && d < bestD) {
      best = e;
      bestD = d;
    }
  }
  return best;
}

/**
 * `interior: false` only looks at edges and points, `true` also at the inside of zones: hitTest
 * tries edges first, so a line under a rectangle stays selectable (criterion 12).
 */
function hitAnnotation(a: SceneAnnotation, p: Vec, pr: number, interior = true): Hit | undefined {
  const near = pr * 0.7;
  switch (a.type) {
    case "arrow": {
      if (dist(p, a.to) <= near * 1.2) return { kind: "annotation", id: a.id, part: "to" };
      if (dist(p, a.from) <= near * 1.2) return { kind: "annotation", id: a.id, part: "from" };
      return polylineDist(p, pathPoints(a.from, a.to, a.via)) <= near
        ? { kind: "annotation", id: a.id, part: "body" }
        : undefined;
    }
    case "line": {
      if (a.points.length === 2) {
        if (dist(p, a.points[1]!) <= near * 1.2) return { kind: "annotation", id: a.id, part: "to" };
        if (dist(p, a.points[0]!) <= near * 1.2) return { kind: "annotation", id: a.id, part: "from" };
      }
      return polylineDist(p, a.points) <= near ? { kind: "annotation", id: a.id, part: "body" } : undefined;
    }
    case "connect": {
      const closed = a.mode === "closed" && a.points.length > 2;
      if (polylineDist(p, a.points, closed) <= near) return { kind: "annotation", id: a.id, part: "body" };
      return interior && closed && insidePolygon(p, a.points)
        ? { kind: "annotation", id: a.id, part: "body" }
        : undefined;
    }
    case "zone": {
      if (a.shape === "polygon") {
        // Ray casting (criterion 12): a click inside the polygon selects it.
        return (interior && insidePolygon(p, a.points)) || polylineDist(p, a.points, true) <= near
          ? { kind: "annotation", id: a.id, part: "body" }
          : undefined;
      }
      const [q, r] = a.points as [Vec, Vec];
      const x0 = Math.min(q.x, r.x);
      const x1 = Math.max(q.x, r.x);
      const y0 = Math.min(q.y, r.y);
      const y1 = Math.max(q.y, r.y);
      if (a.shape === "rect") {
        const inOuter = p.x >= x0 - near && p.x <= x1 + near && p.y >= y0 - near && p.y <= y1 + near;
        const inInner = p.x > x0 + near && p.x < x1 - near && p.y > y0 + near && p.y < y1 - near;
        return inOuter && (interior || !inInner) ? { kind: "annotation", id: a.id, part: "body" } : undefined;
      }
      const norm = (grow: number) => {
        const nx = (p.x - (x0 + x1) / 2) / ((x1 - x0) / 2 + grow);
        const ny = (p.y - (y0 + y1) / 2) / ((y1 - y0) / 2 + grow);
        return nx * nx + ny * ny;
      };
      const onEdge = norm(near) <= 1 && norm(-near) >= 1;
      return norm(near) <= 1 && (interior || onEdge) ? { kind: "annotation", id: a.id, part: "body" } : undefined;
    }
    case "text": {
      const size = { s: pr * 1.1, m: pr * 1.6, l: pr * 2.4 }[a.size];
      const half = Math.max(size, (a.text.length * size * 0.55) / 2);
      return Math.abs(p.x - a.at.x) <= half && Math.abs(p.y - a.at.y) <= size * 0.7
        ? { kind: "annotation", id: a.id, part: "body" }
        : undefined;
    }
    case "spotlight": {
      const d = dist(p, a);
      const r = pr * 2.2;
      return d <= r + near && d >= r - near ? { kind: "annotation", id: a.id, part: "body" } : undefined;
    }
  }
}

/** What is under `p`: entities first (drawn above), then annotations from the top. */
export function hitTest(scene: Scene, p: Vec): Hit | undefined {
  const { pr } = metrics(scene.pitch, scene.settings.playerSize);
  // Texts and spotlights are drawn above the entities.
  const over = scene.annotations.filter((a) => a.layer === "over");
  for (let k = over.length - 1; k >= 0; k--) {
    const h = hitAnnotation(over[k]!, p, pr);
    if (h && over[k]!.type === "text") return h;
  }
  const e = hitEntity(scene, p, pr);
  if (e) return { kind: "entity", id: e.id };
  // Edges and points first, from the top; then the inside of zones (criterion 12).
  for (const interior of [false, true]) {
    for (let k = scene.annotations.length - 1; k >= 0; k--) {
      const h = hitAnnotation(scene.annotations[k]!, p, pr, interior);
      if (h) return h;
    }
  }
  return undefined;
}

/** Entities whose centre lies in the box between two corners. */
export function entitiesInBox(scene: Scene, a: Vec, b: Vec): string[] {
  const x0 = Math.min(a.x, b.x);
  const x1 = Math.max(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const y1 = Math.max(a.y, b.y);
  return scene.entities.filter((e) => e.x >= x0 && e.x <= x1 && e.y >= y0 && e.y <= y1).map((e) => e.id);
}
