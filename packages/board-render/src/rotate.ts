/**
 * Portrait pitch for 9:16 videos (decision of 19/11/2026, §16.3): the pitch is turned so that
 * team A attacks upwards. Rotation is a quarter turn counter-clockwise on screen:
 * (x, y) → (y, W − x), where W is the pitch length.
 *
 * The pitch lines are drawn landscape and their primitives rotated; entities and annotations are
 * rotated in the scene *before* drawing, so labels, pills and texts stay upright and above or
 * below their player.
 */
import type { Scene, SceneAnnotation, SceneEntity, Vec } from "@trama/board-core";
import type { PathCmd, Primitive } from "./primitives";

const turn =
  (W: number) =>
  (p: Vec): Vec => ({ x: p.y, y: W - p.x });

export function rotateScene(scene: Scene): Scene {
  const W = scene.pitch.w;
  const r = turn(W);
  const entities = scene.entities.map((e): SceneEntity => {
    const at = r(e);
    const out: SceneEntity = { ...e, x: at.x, y: at.y, rotation: e.rotation - 90 };
    if (e.trail) {
      out.trail = {
        from: r(e.trail.from),
        to: r(e.trail.to),
        ...(e.trail.via ? { via: r(e.trail.via) } : {}),
      };
    }
    return out;
  });
  const annotations = scene.annotations.map((a): SceneAnnotation => {
    switch (a.type) {
      case "arrow":
        return { ...a, from: r(a.from), to: r(a.to), ...(a.via ? { via: r(a.via) } : {}) };
      case "zone":
      case "line":
      case "connect":
        return { ...a, points: a.points.map(r) };
      case "text":
        return { ...a, at: r(a.at) };
      case "spotlight": {
        const at = r(a);
        return { ...a, x: at.x, y: at.y };
      }
    }
  });
  // The camera's rectangle turns with the pitch: (x, y, w, h) → (y, W − x − w, h, w).
  const camera = scene.camera
    ? { x: scene.camera.y, y: W - scene.camera.x - scene.camera.w, w: scene.camera.h, h: scene.camera.w }
    : undefined;
  return {
    ...scene,
    pitch: { ...scene.pitch, w: scene.pitch.h, h: scene.pitch.w },
    entities,
    annotations,
    ...(camera ? { camera } : {}),
  };
}

function rotateCmd(c: PathCmd, W: number): PathCmd {
  switch (c.c) {
    case "M":
    case "L":
      return { c: c.c, x: c.y, y: W - c.x };
    case "Q":
      return { c: "Q", cx: c.cy, cy: W - c.cx, x: c.y, y: W - c.x };
    case "A":
      // A rotation keeps the direction of travel: only the angles shift by −90°.
      return { ...c, cx: c.cy, cy: W - c.cx, a0: c.a0 - Math.PI / 2, a1: c.a1 - Math.PI / 2 };
    case "Z":
      return c;
  }
}

/** Rotates primitives drawn in the landscape frame of a pitch of length `W`. */
export function rotatePrimitives(list: readonly Primitive[], W: number): Primitive[] {
  return list.map((p): Primitive => {
    switch (p.t) {
      case "rect":
        return { ...p, x: p.y, y: W - (p.x + p.w), w: p.h, h: p.w };
      case "circle":
        return { ...p, cx: p.cy, cy: W - p.cx };
      case "ellipse":
        return { ...p, cx: p.cy, cy: W - p.cx, rx: p.ry, ry: p.rx };
      case "path":
        return { ...p, d: p.d.map((c) => rotateCmd(c, W)) };
      case "text":
        return { ...p, x: p.y, y: W - p.x };
      case "image":
        // Photos stay upright, like texts.
        return { ...p, cx: p.cy, cy: W - p.cx };
    }
  });
}
