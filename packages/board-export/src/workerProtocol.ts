/** Messages between the page and the video export worker (§8: «canvas offscreen in un worker»). */
import type { BoardDoc } from "@trama/board-core";
import type { FontSource } from "./fonts";
import type { VideoExport, VideoExportOptions } from "./video";

/** The options that cross to the worker: everything but the signal and the callback. */
export type WorkerVideoOptions = Omit<VideoExportOptions, "signal" | "onProgress">;

export type ToWorker =
  { type: "start"; doc: BoardDoc; options: WorkerVideoOptions; fonts: FontSource[] } | { type: "abort" };

export type FromWorker =
  | { type: "progress"; done: number }
  | { type: "done"; result: VideoExport }
  | { type: "error"; name: string; message: string; code?: string };
