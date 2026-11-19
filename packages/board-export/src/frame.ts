/** One export frame: board, caption, title and watermark, on any 2D canvas context. */
import { stillScene, type BoardDoc, type Scene } from "@mind/board-core";
import { buildDrawList, drawListToCanvas, FONT_FAMILY, type Ctx2D } from "@mind/board-render";
import { pitchObjects } from "@mind/tokens";
import { fitText } from "./caption";
import { frameLayout, type FrameLayout } from "./layout";

export interface FrameOptions {
  /** Show the board title above the pitch. */
  title?: boolean;
  /** Text in the bottom-right corner (free plan), or null for none. */
  watermark?: string | null;
  /** Stylised stands around the pitch (videos only, optional: decision of 19/11/2026). */
  stadium?: boolean;
  /**
   * Portrait pitch (§16.3). Default: on for 9:16 frames, where team A then attacks upwards and
   * the pitch fills most of the height.
   */
  rotate?: boolean;
}

/** Whether the pitch is turned for a frame of this size (9:16 and taller, unless overridden). */
export function rotatesFor(width: number, height: number, options: FrameOptions = {}): boolean {
  return options.rotate ?? height / width >= 1.6;
}

const drawOptions = (layout: FrameLayout, options: FrameOptions) => ({
  rotate: rotatesFor(layout.width, layout.height, options),
  stadium: options.stadium === true,
});

const ink = (surface: BoardDoc["pitch"]["surface"], stadium: boolean) =>
  surface === "print" && !stadium ? pitchObjects.ink : pitchObjects.white;

/** Layout for a document: the caption band exists if any phase has a caption. */
export function layoutFor(doc: BoardDoc, width: number, height: number, options: FrameOptions = {}): FrameLayout {
  // The real drawing decides the aspect: margin, stands and rotation included.
  const probe = { width, height, board: { x: 0, y: 0, w: width, h: height }, caption: null, title: null, unit: 1 };
  const { view } = buildDrawList(stillScene(doc, 0), drawOptions(probe, options));
  return frameLayout(width, height, {
    caption: doc.phases.some((p) => p.caption),
    title: Boolean(options.title && doc.title),
    boardAspect: view.w / view.h,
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
  const list = buildDrawList(scene, drawOptions(layout, options));
  const bg = list.background;
  const color = ink(doc.pitch.surface, options.stadium === true);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, layout.width, layout.height);
  ctx.restore();

  const { board } = layout;
  drawListToCanvas(ctx, list, board.w, board.h, undefined, { x: board.x, y: board.y });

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
