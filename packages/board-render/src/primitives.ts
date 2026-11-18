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
    });

export interface DrawList {
  /** Visible area in metres: the pitch plus a margin. */
  view: { x: number; y: number; w: number; h: number };
  /** Background of the whole view (the margin around the pitch). */
  background: string;
  primitives: Primitive[];
}
