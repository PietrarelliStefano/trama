/**
 * The phase camera (board/3): which rectangle of the pitch the frame shows at an instant. Pure, used by
 * `sceneAt`; renderers fit the rectangle in their output (what lies around it stays visible in the letterbox).
 */
import { ease } from "./easing";
import type { BoardDoc, PhaseCamera, Pitch } from "./types";

export interface CameraRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The smallest frame, in metres: closer than this the players fill the screen. */
export const MIN_FRAME = 8;

/** Each phase's camera, a phase without one keeping the previous (the whole pitch before the first). */
export function phaseCameras(doc: BoardDoc): PhaseCamera[] {
  let last: PhaseCamera = { mode: "fit" };
  return doc.phases.map((p) => (last = p.camera ?? last));
}

/** The rectangle of a camera: the pitch, a frame kept on the pitch, or the ball at the centre of a zoomed frame. */
export function cameraRect(cam: PhaseCamera, pitch: Pitch, ball: { x: number; y: number } | undefined): CameraRect {
  const full = { x: 0, y: 0, w: pitch.w, h: pitch.h };
  if (cam.mode === "fit") return full;
  const fit = (w: number, h: number, cx: number, cy: number): CameraRect => {
    const W = Math.min(pitch.w, Math.max(MIN_FRAME, w));
    const H = Math.min(pitch.h, Math.max(MIN_FRAME, h));
    return {
      x: Math.min(pitch.w - W, Math.max(0, cx - W / 2)),
      y: Math.min(pitch.h - H, Math.max(0, cy - H / 2)),
      w: W,
      h: H,
    };
  };
  if (cam.mode === "frame") return fit(cam.w, cam.h, cam.x + cam.w / 2, cam.y + cam.h / 2);
  const at = ball ?? { x: pitch.w / 2, y: pitch.h / 2 };
  return fit(pitch.w / cam.zoom, pitch.h / cam.zoom, at.x, at.y);
}

/** The camera at an instant: from the previous phase's rectangle to this phase's, with the movement. */
export function cameraAt(
  doc: BoardDoc,
  index: number,
  progress: number,
  ball: { x: number; y: number } | undefined,
): CameraRect | undefined {
  if (!doc.phases.some((p) => p.camera)) return undefined;
  const cams = phaseCameras(doc);
  const to = cameraRect(cams[index]!, doc.pitch, ball);
  if (index === 0) return to;
  const from = cameraRect(cams[index - 1]!, doc.pitch, ball);
  const q = ease("inOut", Math.min(1, Math.max(0, progress)));
  const mix = (a: number, b: number) => Math.round((a + (b - a) * q) * 100) / 100;
  return { x: mix(from.x, to.x), y: mix(from.y, to.y), w: mix(from.w, to.w), h: mix(from.h, to.h) };
}
