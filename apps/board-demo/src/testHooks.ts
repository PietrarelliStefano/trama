/** Hooks for the browser checks of the export (apps/board-demo/e2e): not used by the UI. */
import { sceneAt, totalDuration } from "@trama/board-core";
import {
  CALLUP_FONTS,
  CARD_FONTS,
  drawCallupCard,
  drawFrame,
  drawLineupCard,
  drawTitleCard,
  exportPng,
  frameSize,
  layoutFor,
  lineupOf,
  lookFrom,
  titleCardOf,
} from "@trama/board-export";
import { exportVideo, videoPlan } from "@trama/board-export/video";
import { exportVideoInWorker } from "@trama/board-export/video-worker";
import { demoBoard } from "./demoBoard";
import { socialBoards } from "./socialBoards";

(globalThis as { boardmind?: unknown }).boardmind = {
  demoBoard,
  socialBoards,
  exportPng,
  sceneAt,
  totalDuration,
  drawFrame,
  drawTitleCard,
  drawLineupCard,
  drawCallupCard,
  titleCardOf,
  lineupOf,
  lookFrom,
  CARD_FONTS,
  CALLUP_FONTS,
  exportVideo,
  exportVideoInWorker,
  frameSize,
  layoutFor,
  videoPlan,
};
