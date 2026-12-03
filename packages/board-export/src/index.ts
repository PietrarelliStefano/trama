/** BoardMind export (§8): MP4/WebM video, PNG, SVG and JSON. */
export { fitText } from "./caption";
export { CALLUP_FONTS, drawCallupCard, listLayout } from "./callup";
export type { CallupCardInfo, CallupPlayer, ListLayout } from "./callup";
export {
  CARD_FONTS,
  drawBanner,
  drawLineupCard,
  drawPhaseStrip,
  drawTitleCard,
  drawWordmark,
  formationOf,
  lineupOf,
  lineupPitch,
  teamName,
  titleCardOf,
} from "./cards";
export type { BannerInfo, LineupInfo, LineupStarter, PhaseStripInfo, TitleCardInfo } from "./cards";
export type { FittedText, Measure } from "./caption";
export { drawFrame, framedFor, layoutFor, splitCaption } from "./frame";
export type { FrameOptions } from "./frame";
export { it as exportStrings } from "./it";
export { frameLayout, frameSize } from "./layout";
export type { Aspect, Box, FrameLayout, LayoutOptions, Resolution } from "./layout";
export { exportJson, exportPng, exportSvg, fileName, slug } from "./still";
export type { PngOptions } from "./still";
export { darkFrom, dominantColor, loadLogo, lookFrom, lookOf, mix, visibleAccent } from "./theme";
export type { ExportLook } from "./theme";
// The video export is its own entry, `@trama/board-export/video`: the muxers load only with it (docs/PIANO_CRITICITA.md,
// C6: out of the app's first download and of the offline cache).
