/**
 * Export frame layout (§8): the board, the phase caption below it (§12: two lines at most) and
 * an optional title above, inside a frame of the board's aspect ratio. In 9:16 the pitch is
 * turned upright (frame.ts, `rotatesFor`), between the title and the caption.
 */
import type { BoardSettings } from "@trama/board-core";

export type Aspect = BoardSettings["aspect"];
export type Resolution = 1080 | 2160;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Frame size in pixels: 1080p means the short side is 1080 px (2160 for 4K). */
export function frameSize(aspect: Aspect, resolution: Resolution = 1080): { width: number; height: number } {
  const s = resolution;
  switch (aspect) {
    case "16:9":
      return { width: (s * 16) / 9, height: s };
    case "9:16":
      return { width: s, height: (s * 16) / 9 };
    case "1:1":
      return { width: s, height: s };
    case "4:5":
      return { width: s, height: (s * 5) / 4 };
  }
}

export interface FrameLayout {
  width: number;
  height: number;
  board: Box;
  caption: Box | null;
  title: Box | null;
  /** The numbered banner along the bottom edge (it carries the caption instead of `caption`). */
  banner: Box | null;
  /** Font size unit for texts: 1% of the frame's short side. */
  unit: number;
  /** The e1 frame (`LayoutOptions.framed`): the banner is the phase strip under the board, and the wordmark has a box. */
  framed: boolean;
  /** The wordmark's box (e1 frame only). */
  mark: Box | null;
}

export interface LayoutOptions {
  caption?: boolean;
  title?: boolean;
  /** Numbered banner per phase along the bottom (MatchMind's band): replaces the caption band. */
  banner?: boolean;
  /** Width / height of the board drawing: the board then takes only the height it needs, and
   * title, board and caption are centred together (no empty bands in tall frames). */
  boardAspect?: number;
  /**
   * The e1 frame (BRAND e1, identity 3.0): graphite around the pitch, eyebrow and title above on the left, the phase
   * strip and the caption under the pitch, the wordmark in the bottom-right corner. Texts align to the pitch.
   */
  framed?: boolean;
}

/** Width / height of the wordmark block (`@trama/tokens` `wordmarkPaths`). */
const MARK_RATIO = 387.3 / 126;

function framedLayout(width: number, height: number, options: LayoutOptions): FrameLayout {
  const unit = Math.min(width, height) / 100;
  const portrait = height > width * 1.05;
  const pad = Math.round(unit * (portrait ? 6 : 4));
  const gap = Math.round(unit * 2.4);
  const titleH = options.title ? Math.round(unit * (portrait ? 12 : 9)) : 0;
  const bannerH = options.banner ? Math.round(unit * (portrait ? 6.4 : 5.4)) : 0;
  const captionH = options.caption ? Math.round(unit * (portrait ? 7.5 : 5.6)) : 0;
  const markH = Math.round(unit * (portrait ? 3.6 : 3));
  const footH = Math.max(captionH, markH);
  const stack = (titleH ? titleH + gap : 0) + (bannerH ? gap + bannerH : 0) + gap + footH;
  const availW = width - 2 * pad;
  const availH = Math.max(1, height - 2 * pad - stack);
  const aspect = options.boardAspect;
  const boardH = aspect ? Math.min(availH, availW / aspect) : availH;
  const boardW = aspect ? Math.min(availW, boardH * aspect) : availW;
  const x = Math.round((width - boardW) / 2);
  let y = Math.round((height - stack - boardH) / 2);
  const title = titleH ? { x, y, w: boardW, h: titleH } : null;
  if (titleH) y += titleH + gap;
  const board = { x, y, w: boardW, h: boardH };
  y += boardH;
  let banner: Box | null = null;
  if (bannerH) {
    y += gap;
    banner = { x, y, w: boardW, h: bannerH };
    y += bannerH;
  }
  y += gap;
  const markW = Math.round(markH * MARK_RATIO);
  const caption = captionH ? { x, y, w: Math.max(1, boardW - markW - gap), h: captionH } : null;
  const mark = { x: x + boardW - markW, y: y + footH - markH, w: markW, h: markH };
  return { width, height, board, caption, title, banner, unit, framed: true, mark };
}

/** Where everything goes in a `width × height` frame. */
export function frameLayout(width: number, height: number, options: LayoutOptions = {}): FrameLayout {
  if (options.framed) return framedLayout(width, height, options);
  const unit = Math.min(width, height) / 100;
  const pad = Math.round(unit * 2.5);
  const portrait = height > width * 1.05;
  const titleH = options.title ? Math.round(unit * (portrait ? 9 : 7)) : 0;
  // The banner is 120 px at 1080p in 16:9, as in MatchMind; a little taller in tall frames.
  const bannerH = options.banner ? Math.round(unit * (portrait ? 12 : 11.1)) : 0;
  const captionH = options.caption && !bannerH ? Math.round(unit * (portrait ? 14 : 11)) : 0;
  const available = Math.max(1, height - 2 * pad - titleH - captionH - bannerH);
  const boardH = options.boardAspect ? Math.min(available, width / options.boardAspect) : available;
  // Title, board and caption as one block, centred vertically.
  let y = Math.round((height - bannerH - (titleH + boardH + captionH)) / 2);
  const title = titleH ? { x: pad, y, w: width - 2 * pad, h: titleH } : null;
  y += titleH;
  const board = { x: 0, y, w: width, h: boardH };
  const caption = captionH ? { x: pad, y: y + boardH, w: width - 2 * pad, h: captionH } : null;
  const banner = bannerH ? { x: 0, y: height - bannerH, w: width, h: bannerH } : null;
  return { width, height, board, caption, title, banner, unit, framed: false, mark: null };
}
