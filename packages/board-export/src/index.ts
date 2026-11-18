/** BoardMind export (§8): MP4/WebM video, PNG, SVG and JSON. */
export { fitText } from "./caption";
export type { FittedText, Measure } from "./caption";
export { drawFrame, layoutFor } from "./frame";
export type { FrameOptions } from "./frame";
export { it as exportStrings } from "./it";
export { frameLayout, frameSize } from "./layout";
export type { Aspect, Box, FrameLayout, LayoutOptions, Resolution } from "./layout";
export { exportJson, exportPng, exportSvg, fileName, slug } from "./still";
export type { PngOptions } from "./still";
export { chooseCodec, exportVideo, ExportUnsupportedError, videoPlan } from "./video";
export type { VideoChoice, VideoCodec, VideoExport, VideoExportOptions, VideoPlan } from "./video";
