/**
 * Export frame layout (§8): the board, the phase caption below it (§12: two lines at most) and
 * an optional title above, inside a frame of the board's aspect ratio. In 9:16 the pitch is
 * turned upright (frame.ts, `rotatesFor`), between the title and the caption.
 */
import type { BoardSettings } from "@mind/board-core";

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
  /** Font size unit for texts: 1% of the frame's short side. */
  unit: number;
}

export interface LayoutOptions {
  caption?: boolean;
  title?: boolean;
  /** Width / height of the board drawing: the board then takes only the height it needs, and
   * title, board and caption are centred together (no empty bands in tall frames). */
  boardAspect?: number;
}

/** Where everything goes in a `width × height` frame. */
export function frameLayout(width: number, height: number, options: LayoutOptions = {}): FrameLayout {
  const unit = Math.min(width, height) / 100;
  const pad = Math.round(unit * 2.5);
  const portrait = height > width * 1.05;
  const titleH = options.title ? Math.round(unit * (portrait ? 9 : 7)) : 0;
  const captionH = options.caption ? Math.round(unit * (portrait ? 14 : 11)) : 0;
  const available = Math.max(1, height - 2 * pad - titleH - captionH);
  const boardH = options.boardAspect ? Math.min(available, width / options.boardAspect) : available;
  // Title, board and caption as one block, centred vertically.
  let y = Math.round((height - (titleH + boardH + captionH)) / 2);
  const title = titleH ? { x: pad, y, w: width - 2 * pad, h: titleH } : null;
  y += titleH;
  const board = { x: 0, y, w: width, h: boardH };
  const caption = captionH ? { x: pad, y: y + boardH, w: width - 2 * pad, h: captionH } : null;
  return { width, height, board, caption, title, unit };
}
