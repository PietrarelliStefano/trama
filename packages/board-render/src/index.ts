/** BoardMind rendering: Scene → draw list → SVG or Canvas2D (docs/BOARDMIND_PROGETTAZIONE.md §6). */
export {
  arrowHeadAreas,
  buildDrawList,
  FOCUS_PULSE,
  hasLightEffects,
  layoutTags,
  SELECTION_COLOR,
  STADIUM,
  TAG_FILL,
} from "./draw";
export { contrast, luminance, readableOn } from "./color";
export { cutAtCircle, ellipsePolygon, hatch, pathLength, rectPolygon, truncate } from "./geometry";
export { rotatePrimitives, rotateScene } from "./rotate";
export type { Circle, DrawOptions, TagBox } from "./draw";
export { cropSquare } from "./primitives";
export type { DrawList, Paint, PathCmd, PhotoCrop, PhotoLookup, PhotoSource, Primitive } from "./primitives";
export { COLORS, FONT_FAMILY, metrics, SURFACES } from "./style";
export type { Metrics } from "./style";
export { drawListToSvg, fmt, pathData, renderSvg } from "./svg";
export type { SvgOptions } from "./svg";
export { drawListToCanvas, fitView, renderCanvas, toMetres } from "./canvas";
export type { Camera, CanvasOptions, Ctx2D, Viewport } from "./canvas";
