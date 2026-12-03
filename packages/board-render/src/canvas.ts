/**
 * Canvas2D backend: draw list → canvas (editor, player, PNG and MP4 frames).
 * Works with on-screen and offscreen canvases. No `ctx.filter`, no `ctx.letterSpacing`:
 * both are missing in Safari/WKWebView.
 */
import type { Scene } from "@trama/board-core";
import { buildDrawList, type DrawOptions } from "./draw";
import { cropSquare, type DrawList, type Primitive } from "./primitives";

export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Metres → device pixels: `px = ox + x · scale`. */
export interface Viewport {
  scale: number;
  ox: number;
  oy: number;
}

/** Editor zoom: `zoom` × the fitted scale, centred on (`cx`, `cy`) metres. */
export interface Camera {
  zoom: number;
  cx: number;
  cy: number;
}

/** Fits the view inside a canvas of `width × height` device pixels, centred (then zoomed). */
export function fitView(view: DrawList["view"], width: number, height: number, camera?: Camera): Viewport {
  const fit = Math.min(width / view.w, height / view.h);
  if (!camera || camera.zoom === 1) {
    return {
      scale: fit,
      ox: (width - view.w * fit) / 2 - view.x * fit,
      oy: (height - view.h * fit) / 2 - view.y * fit,
    };
  }
  const scale = fit * camera.zoom;
  return { scale, ox: width / 2 - camera.cx * scale, oy: height / 2 - camera.cy * scale };
}

/** Device pixels → metres, for pointer input. */
export const toMetres = (vp: Viewport, px: number, py: number) => ({
  x: (px - vp.ox) / vp.scale,
  y: (py - vp.oy) / vp.scale,
});

function trace(ctx: Ctx2D, p: Exclude<Primitive, { t: "text" | "image" }>): void {
  ctx.beginPath();
  switch (p.t) {
    case "rect":
      ctx.rect(p.x, p.y, p.w, p.h);
      break;
    case "circle":
      ctx.arc(p.cx, p.cy, p.r, 0, Math.PI * 2);
      break;
    case "ellipse":
      ctx.ellipse(p.cx, p.cy, p.rx, p.ry, 0, 0, Math.PI * 2);
      break;
    case "path":
      for (const c of p.d) {
        if (c.c === "M") ctx.moveTo(c.x, c.y);
        else if (c.c === "L") ctx.lineTo(c.x, c.y);
        else if (c.c === "Q") ctx.quadraticCurveTo(c.cx, c.cy, c.x, c.y);
        else if (c.c === "A") ctx.arc(c.cx, c.cy, c.r, c.a0, c.a1, c.ccw ?? false);
        else ctx.closePath();
      }
      break;
  }
}

function draw(ctx: Ctx2D, p: Primitive, vp: Viewport): void {
  ctx.globalAlpha = p.opacity ?? 1;
  if (p.t === "image") {
    if (!p.src.image) return;
    const { sx, sy, side } = cropSquare(p.src, p.crop);
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.cx, p.cy, p.r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(p.src.image, sx, sy, side, side, p.cx - p.r, p.cy - p.r, 2 * p.r, 2 * p.r);
    ctx.restore();
    return;
  }
  if (p.t === "text") {
    // Text is drawn in device pixels: tiny fractional font sizes under a transform are unreliable.
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.font = `${p.weight} ${p.size * vp.scale}px ${p.family}`;
    ctx.textAlign = p.anchor === "middle" ? "center" : p.anchor === "start" ? "left" : "right";
    ctx.textBaseline = "middle";
    // Criterion 14: text anchored on whole device pixels stays crisp at every zoom.
    const x = Math.round(vp.ox + p.x * vp.scale);
    const y = Math.round(vp.oy + p.y * vp.scale);
    if (p.stroke) {
      ctx.strokeStyle = p.stroke;
      ctx.lineWidth = (p.lw ?? 0.1) * vp.scale;
      ctx.lineJoin = p.join ?? "miter";
      ctx.setLineDash([]);
      ctx.strokeText(p.text, x, y);
    }
    if (p.fill && p.fill !== "none") {
      ctx.fillStyle = p.fill;
      ctx.fillText(p.text, x, y);
    }
    ctx.restore();
    return;
  }
  trace(ctx, p);
  if (p.fill && p.fill !== "none") {
    ctx.fillStyle = p.fill;
    ctx.fill(p.fillRule ?? "nonzero");
  }
  if (p.stroke) {
    ctx.strokeStyle = p.stroke;
    ctx.lineWidth = p.lw ?? 1;
    ctx.setLineDash(p.dash ?? []);
    ctx.lineJoin = p.join ?? "miter";
    ctx.lineCap = p.cap ?? "butt";
    ctx.stroke();
  }
}

/** Draws a draw list filling the whole canvas (letterbox in the background colour). */
export function drawListToCanvas(
  ctx: Ctx2D,
  list: DrawList,
  width: number,
  height: number,
  camera?: Camera,
  /** Top-left corner of the area to draw in, in device pixels (an export frame's board box). */
  offset: { x: number; y: number } = { x: 0, y: 0 },
): Viewport {
  const fit = fitView(list.view, width, height, camera);
  const vp = { scale: fit.scale, ox: fit.ox + offset.x, oy: fit.oy + offset.y };
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = list.background;
  ctx.fillRect(offset.x, offset.y, width, height);
  // Nothing (e.g. the spotlight veil) spills out of the area.
  ctx.beginPath();
  ctx.rect(offset.x, offset.y, width, height);
  ctx.clip();
  ctx.setTransform(vp.scale, 0, 0, vp.scale, vp.ox, vp.oy);
  for (const p of list.primitives) draw(ctx, p, vp);
  ctx.restore();
  return vp;
}

export interface CanvasOptions extends DrawOptions {
  /** Canvas size in device pixels. */
  width: number;
  height: number;
  camera?: Camera;
}

/** Draws the scene; returns the viewport, for hit testing. */
export function renderCanvas(ctx: Ctx2D, scene: Scene, options: CanvasOptions): Viewport {
  return drawListToCanvas(ctx, buildDrawList(scene, options), options.width, options.height, options.camera);
}
