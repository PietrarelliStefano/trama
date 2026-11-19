/** BoardMind rendering: Scene → draw list → SVG or Canvas2D (docs/BOARDMIND_PROGETTAZIONE.md §6). */
export { buildDrawList, SELECTION_COLOR, STADIUM, TAG_FILL } from "./draw";
export { contrast, luminance, readableOn } from "./color";
export { ellipsePolygon, hatch, rectPolygon, truncate } from "./geometry";
export { rotatePrimitives, rotateScene } from "./rotate";
export type { DrawOptions } from "./draw";
export type { DrawList, Paint, PathCmd, Primitive } from "./primitives";
export { COLORS, FONT_FAMILY, metrics, SURFACES } from "./style";
export type { Metrics } from "./style";
export { drawListToSvg, fmt, pathData, renderSvg } from "./svg";
export type { SvgOptions } from "./svg";
export { drawListToCanvas, fitView, renderCanvas, toMetres } from "./canvas";
export type { Camera, CanvasOptions, Ctx2D, Viewport } from "./canvas";
