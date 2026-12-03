/**
 * The draw list: flat shapes in metres, shared by the SVG and Canvas2D backends.
 * Both backends only translate these primitives, so what the editor shows on canvas and what
 * the PDF/ebook gets in SVG cannot drift apart (criterion 6 of §13).
 */

export type PathCmd =
  | { c: "M"; x: number; y: number }
  | { c: "L"; x: number; y: number }
  | { c: "Q"; cx: number; cy: number; x: number; y: number }
  /** Circular arc in centre form, angles in radians, clockwise on screen (y down) unless `ccw`. */
  | { c: "A"; cx: number; cy: number; r: number; a0: number; a1: number; ccw?: boolean }
  | { c: "Z" };

export interface Paint {
  fill?: string;
  stroke?: string;
  /** Stroke width, in metres. */
  lw?: number;
  /** Dash pattern, in metres. */
  dash?: number[];
  /** 0–1, multiplied with the colour's own alpha. */
  opacity?: number;
  join?: "round" | "miter";
  cap?: "round" | "butt";
  fillRule?: "nonzero" | "evenodd";
}

/**
 * A decoded player photo (§4.1 `photo`): `image` for the canvas backend, `href` (URL) for the SVG one, and the
 * picture's size in pixels for the crop. Where photos come from is the host's business (board-store).
 */
export interface PhotoSource {
  width: number;
  height: number;
  image?: CanvasImageSource;
  href?: string;
}

/** Photos by `photo.asset`: only those present are drawn, the others show the number as before. */
export type PhotoLookup = ReadonlyMap<string, PhotoSource>;

/** Crop of a photo (§4.1): centre of the square as a share of width and height, zoom ≥ 1. */
export interface PhotoCrop {
  x: number;
  y: number;
  scale: number;
}

export type Primitive =
  | (Paint & { t: "rect"; x: number; y: number; w: number; h: number; rx?: number })
  | (Paint & { t: "circle"; cx: number; cy: number; r: number })
  | (Paint & { t: "ellipse"; cx: number; cy: number; rx: number; ry: number })
  | (Paint & { t: "path"; d: PathCmd[] })
  | (Paint & {
      t: "text";
      x: number;
      y: number;
      text: string;
      /** Font size, in metres. */
      size: number;
      weight: 400 | 700;
      family: string;
      anchor: "start" | "middle" | "end";
    })
  /** A photo cropped to a square and clipped to the circle (`cx`, `cy`, `r`). */
  | { t: "image"; cx: number; cy: number; r: number; src: PhotoSource; crop: PhotoCrop; opacity?: number };

/** The square of the picture shown in the disc, in pixels of the picture. */
export function cropSquare(
  src: Pick<PhotoSource, "width" | "height">,
  crop: PhotoCrop,
): { sx: number; sy: number; side: number } {
  const side = Math.min(src.width, src.height) / Math.max(1, crop.scale);
  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), Math.max(0, max));
  return {
    sx: clamp(crop.x * src.width - side / 2, src.width - side),
    sy: clamp(crop.y * src.height - side / 2, src.height - side),
    side,
  };
}

export interface DrawList {
  /** Visible area in metres: the pitch plus a margin. */
  view: { x: number; y: number; w: number; h: number };
  /** Background of the whole view (the margin around the pitch). */
  background: string;
  primitives: Primitive[];
}
