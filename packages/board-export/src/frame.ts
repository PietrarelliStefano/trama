/** One export frame: board, caption, title and watermark, on any 2D canvas context. */
import { moveDuration, stillScene, type BoardDoc, type Scene } from "@trama/board-core";
import { buildDrawList, drawListToCanvas, FONT_FAMILY, type Ctx2D, type PhotoLookup } from "@trama/board-render";
import { card, font, pitchObjects } from "@trama/tokens";
import { fitText } from "./caption";
import { drawBanner, drawPhaseStrip, drawWordmark, teamName } from "./cards";
import { it } from "./it";
import { frameLayout, type FrameLayout } from "./layout";
import { lookFrom, type ExportLook } from "./theme";

/** Seconds of phase `i` (movement and pause), for the phase box of the banner. */
const phaseLength = (doc: BoardDoc, i: number) => (doc.phases[i] ? moveDuration(doc, i) + doc.phases[i]!.hold : 0);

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
  /** Numbered banner per phase along the bottom, with title and caption (STATO block B). */
  banner?: boolean;
  /**
   * Club theme (`theme.ts`, `lookOf`): colours of the banner and the crest. Without it, the
   * board's brand colour (or the brand amber) and no crest.
   */
  look?: ExportLook;
  /** Decoded player photos (the editor's `photoLookup`): the players with one show it in the disc. */
  photos?: PhotoLookup;
}

/** Whether the pitch is turned for a frame of this size (9:16 and taller, unless overridden). */
export function rotatesFor(width: number, height: number, options: FrameOptions = {}): boolean {
  return options.rotate ?? height / width >= 1.6;
}

const drawOptions = (layout: FrameLayout, options: FrameOptions) => ({
  rotate: rotatesFor(layout.width, layout.height, options),
  stadium: options.stadium === true,
  ...(options.photos ? { photos: options.photos } : {}),
});

const ink = (surface: BoardDoc["pitch"]["surface"], stadium: boolean) =>
  surface === "print" && !stadium ? pitchObjects.ink : pitchObjects.white;

/**
 * Whether a board is exported in the e1 frame (BRAND e1, identity 3.0): boards on the Trama pitch, unless the stands
 * are drawn around it. The older surfaces keep the full-bleed frame with the bottom banner.
 */
export const framedFor = (doc: Pick<BoardDoc, "pitch">, options: FrameOptions = {}) =>
  doc.pitch.surface === "trama" && options.stadium !== true;

/**
 * The caption of a phase split for the e1 frame: the first line goes on the phase strip, the rest under it. A single
 * line too long for the strip goes under it whole, and the strip shows «Fase n».
 */
export function splitCaption(
  caption: string,
  phase: number,
  fits: (text: string) => boolean,
): { strip: string; rest: string } {
  const [head = "", ...more] = caption.split("\n").map((l) => l.trim());
  const rest = more.filter(Boolean).join(" ");
  if (rest || fits(head)) return { strip: head, rest };
  return { strip: head ? it.frame.phase(phase) : "", rest: head };
}

/** Layout for a document: the caption band exists if any phase has a caption. */
export function layoutFor(doc: BoardDoc, width: number, height: number, options: FrameOptions = {}): FrameLayout {
  // The real drawing decides the aspect: margin, stands and rotation included.
  const probe = {
    width,
    height,
    board: { x: 0, y: 0, w: width, h: height },
    caption: null,
    title: null,
    banner: null,
    unit: 1,
    framed: false,
    mark: null,
  };
  // The box of the board is sized on the whole pitch; the camera then zooms inside it.
  const { view } = buildDrawList(stillScene(doc, 0), { ...drawOptions(probe, options), followCamera: false });
  return frameLayout(width, height, {
    caption: doc.phases.some((p) => p.caption),
    title: Boolean(options.title && doc.title),
    banner: options.banner === true,
    boardAspect: view.w / view.h,
    framed: framedFor(doc, options),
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
  if (layout.framed) {
    drawFramed(ctx, doc, scene, layout, list, options);
    return;
  }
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
  ctx.restore();

  const look = options.look ?? lookFrom(doc.settings.brand?.color);
  if (layout.banner) {
    drawBanner(
      ctx,
      {
        number: scene.phaseIndex,
        title: doc.title,
        text: scene.caption ?? "",
        team: teamName(doc, "A"),
        seconds: phaseLength(doc, scene.phaseIndex),
      },
      layout.banner,
      look,
    );
  }
  // The club's crest in the corner of the board (`brand.watermark`).
  if (doc.settings.brand?.watermark && look.logo && look.logoSize) {
    const size = layout.unit * 9;
    const fit = Math.min(size / look.logoSize.width, size / look.logoSize.height);
    const [w, h] = [look.logoSize.width * fit, look.logoSize.height * fit];
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.85;
    ctx.drawImage(look.logo, board.x + board.w - w - layout.unit * 2, board.y + layout.unit * 2, w, h);
    ctx.restore();
  }

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = color;
  if (options.watermark) {
    const size = layout.unit * 2.6;
    ctx.font = `600 ${size}px ${FONT_FAMILY}`;
    ctx.globalAlpha = 0.7;
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    // Above the banner when there is one.
    const bottom = layout.banner ? layout.banner.y : layout.height;
    ctx.fillText(options.watermark, layout.width - layout.unit * 2, bottom - layout.unit * 1.2);
  }
  ctx.restore();
}

/** Archivo for the e1 titles and phase strip, Inter for the eyebrow and caption. */
const TITLE = (size: number) => `700 ${size}px ${font.title}`;
const TEXT = (size: number) => `400 ${size}px ${font.text}`;
const LABEL = (size: number) => `600 ${size}px ${font.text}`;

/** The e1 frame (BRAND e1): graphite, the pitch inset, title above, phase strip and caption below, the wordmark. */
function drawFramed(
  ctx: Ctx2D,
  doc: BoardDoc,
  scene: Scene,
  layout: FrameLayout,
  list: ReturnType<typeof buildDrawList>,
  options: FrameOptions,
): void {
  const look = options.look ?? lookFrom(doc.settings.brand?.color);
  const u = layout.unit;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = look.background;
  ctx.fillRect(0, 0, layout.width, layout.height);
  ctx.restore();

  const { board } = layout;
  drawListToCanvas(ctx, list, board.w, board.h, undefined, { x: board.x, y: board.y });

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const measure = (style: (size: number) => string) => (text: string, size: number) => {
    ctx.font = style(size);
    return ctx.measureText(text).width;
  };
  if (layout.title) {
    const t = layout.title;
    const eyebrowSize = t.h * 0.2;
    ctx.fillStyle = card.eyebrow;
    ctx.font = LABEL(eyebrowSize);
    ctx.fillText(teamName(doc, "A") || it.frame.eyebrow, t.x, t.y + eyebrowSize);
    if (options.watermark) {
      ctx.textAlign = "right";
      ctx.fillStyle = card.faint;
      ctx.fillText(options.watermark, t.x + t.w, t.y + eyebrowSize);
      ctx.textAlign = "left";
    }
    const fit = fitText(doc.title, t.w, t.h * 0.5, measure(TITLE), 1, 0.6);
    ctx.fillStyle = card.title;
    ctx.font = TITLE(fit.fontSize);
    if (fit.lines[0]) ctx.fillText(fit.lines[0], t.x, t.y + t.h - t.h * 0.1);
  } else if (options.watermark) {
    ctx.textAlign = "right";
    ctx.fillStyle = card.faint;
    ctx.font = LABEL(u * 2.2);
    ctx.fillText(options.watermark, board.x + board.w, board.y - u * 1.2);
    ctx.textAlign = "left";
  }

  const caption = scene.caption?.trim() ?? "";
  let rest = caption;
  if (layout.banner) {
    const b = layout.banner;
    // The strip's text in Archivo at 42 % of its height, beside the number block and inside the cut.
    const room = b.w - b.h * 1.3 - b.h * 0.72 - b.h * 0.38;
    const split = splitCaption(caption, scene.phaseIndex, (text) => measure(TITLE)(text, b.h * 0.42 * 0.75) <= room);
    rest = split.rest;
    drawPhaseStrip(ctx, { number: scene.phaseIndex, text: split.strip }, b);
  }
  if (layout.caption && rest) {
    const c = layout.caption;
    const fit = fitText(rest, c.w, Math.min(c.h * 0.36, u * 2.8), measure(TEXT), 2, 0.7);
    ctx.fillStyle = card.body;
    ctx.font = TEXT(fit.fontSize);
    const lh = fit.fontSize * 1.3;
    fit.lines.forEach((line, k) => ctx.fillText(line, c.x, c.y + fit.fontSize + k * lh));
  }
  ctx.restore();

  // The club's crest in the corner of the board (`brand.watermark`).
  if (doc.settings.brand?.watermark && look.logo && look.logoSize) {
    const size = u * 9;
    const fit = Math.min(size / look.logoSize.width, size / look.logoSize.height);
    const [w, h] = [look.logoSize.width * fit, look.logoSize.height * fit];
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.85;
    ctx.drawImage(look.logo, board.x + board.w - w - u * 2, board.y + u * 2, w, h);
    ctx.restore();
  }
  if (layout.mark) drawWordmark(ctx, layout.mark.x, layout.mark.y, layout.mark.h);
}
