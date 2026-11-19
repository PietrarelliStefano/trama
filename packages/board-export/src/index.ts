/** BoardMind export (§8): MP4/WebM video, PNG, SVG and JSON. */
export { fitText } from "./caption";
export {
  CARD_FONTS,
  drawBanner,
  drawLineupCard,
  drawTitleCard,
  formationOf,
  lineupOf,
  lineupPitch,
  teamName,
  titleCardOf,
} from "./cards";
export type { BannerInfo, LineupInfo, LineupStarter, TitleCardInfo } from "./cards";
export type { FittedText, Measure } from "./caption";
export { drawFrame, layoutFor } from "./frame";
export type { FrameOptions } from "./frame";
export { it as exportStrings } from "./it";
export { frameLayout, frameSize } from "./layout";
export type { Aspect, Box, FrameLayout, LayoutOptions, Resolution } from "./layout";
export { exportJson, exportPng, exportSvg, fileName, slug } from "./still";
export type { PngOptions } from "./still";
export { darkFrom, dominantColor, loadLogo, lookFrom, lookOf, mix, visibleAccent } from "./theme";
export type { ExportLook } from "./theme";
export {
  chooseCodec,
  exportVideo,
  ExportUnsupportedError,
  introPlan,
  LINEUP_CARD_SECONDS,
  TITLE_CARD_SECONDS,
  videoPlan,
} from "./video";
export type { IntroCard, VideoChoice, VideoCodec, VideoExport, VideoExportOptions, VideoPlan } from "./video";
