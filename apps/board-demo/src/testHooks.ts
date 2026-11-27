/** Hooks for the browser checks of the export (apps/board-demo/e2e): not used by the UI. */
import { sceneAt, totalDuration } from "@trama/board-core";
import { drawFrame, frameSize, layoutFor } from "@trama/board-export";
import { exportVideo, videoPlan } from "@trama/board-export/video";
import { demoBoard } from "./demoBoard";

(globalThis as { boardmind?: unknown }).boardmind = {
  demoBoard,
  sceneAt,
  totalDuration,
  drawFrame,
  exportVideo,
  frameSize,
  layoutFor,
  videoPlan,
};
