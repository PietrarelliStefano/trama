/** One export frame: board, caption, title and watermark, on any 2D canvas context. */
import type { BoardDoc, Scene } from "@mind/board-core";
import { buildDrawList, drawListToCanvas, FONT_FAMILY, metrics, SURFACES, type Ctx2D } from "@mind/board-render";
import { fitText } from "./caption";
import { frameLayout, type FrameLayout } from "./layout";

export interface FrameOptions {
  /** Show the board title above the pitch. */
  title?: boolean;
  /** Text in the bottom-right corner (free plan), or null for none. */
  watermark?: string | null;
}

const ink = (surface: BoardDoc["pitch"]["surface"]) => (surface === "print" ? "#1E1E1E" : "#FFFFFF");

/** Layout for a document: the caption band exists if any phase has a caption. */
export function layoutFor(doc: BoardDoc, width: number, height: number, options: FrameOptions = {}): FrameLayout {
  const m = metrics(doc.pitch, doc.settings.playerSize);
  return frameLayout(width, height, {
    caption: doc.phases.some((p) => p.caption),
    title: Boolean(options.title && doc.title),
    boardAspect: (doc.pitch.w + 2 * m.margin) / (doc.pitch.h + 2 * m.margin),
  });
}

/** Draws `scene` as a full export frame. */
export function drawFrame(
  ctx: Ctx2D,
  doc: BoardDoc,
  scene: Scene,
  layout: FrameLayout,
  options: FrameOptions = {},
): void {
  const bg = SURFACES[doc.pitch.surface].base;
  const color = ink(doc.pitch.surface);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, layout.width, layout.height);
  ctx.restore();

  const { board } = layout;
  drawListToCanvas(ctx, buildDrawList(scene), board.w, board.h, undefined, { x: board.x, y: board.y });

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const measure = (text: string, size: number) => {
    ctx.font = `700 ${size}px ${FONT_FAMILY}`;
    return ctx.measureText(text).width;
  };
  if (layout.title) {
    const t = layout.title;
    const fit = fitText(doc.title, t.w, t.h * 0.62, measure, 1);
    ctx.font = `700 ${fit.fontSize}px ${FONT_FAMILY}`;
    if (fit.lines[0]) ctx.fillText(fit.lines[0], t.x + t.w / 2, t.y + t.h / 2);
  }
  if (layout.caption && scene.caption) {
    const c = layout.caption;
    const fit = fitText(scene.caption, c.w, c.h * 0.36, measure, 2);
    ctx.font = `700 ${fit.fontSize}px ${FONT_FAMILY}`;
    const lh = fit.fontSize * 1.18;
    const y0 = c.y + c.h / 2 - ((fit.lines.length - 1) * lh) / 2;
    fit.lines.forEach((line, k) => ctx.fillText(line, c.x + c.w / 2, y0 + k * lh));
  }
  if (options.watermark) {
    const size = layout.unit * 2.6;
    ctx.font = `600 ${size}px ${FONT_FAMILY}`;
    ctx.globalAlpha = 0.7;
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText(options.watermark, layout.width - layout.unit * 2, layout.height - layout.unit * 1.2);
  }
  ctx.restore();
}
