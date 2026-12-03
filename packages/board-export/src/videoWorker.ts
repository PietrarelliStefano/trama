/**
 * `exportVideoInWorker`: the video export off the page's thread (§8). Same options and result as
 * `exportVideo`; when the browser cannot run it in a worker (no module workers, no WebCodecs or
 * OffscreenCanvas there) it runs on the page as before, so the user always gets the file.
 * Its own entry, `@trama/board-export/video-worker`: the worker and the muxers load only on request (C6).
 */
import type { BoardDoc } from "@trama/board-core";
import { pageFontSources } from "./fonts";
import { it } from "./it";
import type { VideoExport, VideoExportOptions } from "./video";
import type { FromWorker, ToWorker, WorkerVideoOptions } from "./workerProtocol";

/** Why the export ran on the page (tests, diagnostics): null when the worker did it. */
export type Fallback = "no-worker" | "worker-failed" | "unsupported-in-worker" | null;

export interface WorkerVideoExport extends VideoExport {
  fallback: Fallback;
}

async function onPage(doc: BoardDoc, options: VideoExportOptions, fallback: Fallback): Promise<WorkerVideoExport> {
  const { exportVideo } = await import("./video");
  return { ...(await exportVideo(doc, options)), fallback };
}

const abortError = () => new DOMException(it.errors.aborted, "AbortError");

export async function exportVideoInWorker(doc: BoardDoc, options: VideoExportOptions = {}): Promise<WorkerVideoExport> {
  if (options.signal?.aborted) throw abortError();
  if (typeof Worker === "undefined") return onPage(doc, options, "no-worker");
  const { signal, onProgress, ...rest } = options;
  const workerOptions: WorkerVideoOptions = rest;

  let worker: Worker;
  try {
    worker = new Worker(new URL("./video.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return onPage(doc, options, "worker-failed");
  }

  const outcome = await new Promise<
    { kind: "done"; result: VideoExport } | { kind: "fallback"; why: Fallback } | { kind: "error"; error: Error }
  >((resolve) => {
    let started = false;
    const stop = () => {
      signal?.removeEventListener("abort", onAbort);
      worker.terminate();
    };
    const onAbort = () => {
      // The worker stops at the next frame; terminating it now also frees the encoder.
      worker.postMessage({ type: "abort" } satisfies ToWorker);
      stop();
      resolve({ kind: "error", error: abortError() });
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    worker.addEventListener("error", (e) => {
      e.preventDefault();
      stop();
      // The script did not load or crashed: before any frame, the page does it instead.
      resolve(
        started
          ? { kind: "error", error: new Error(e.message || it.errors.worker) }
          : { kind: "fallback", why: "worker-failed" },
      );
    });
    worker.addEventListener("message", (e: MessageEvent<FromWorker>) => {
      const msg = e.data;
      if (msg.type === "progress") {
        started = true;
        onProgress?.(msg.done);
      } else if (msg.type === "done") {
        stop();
        resolve({ kind: "done", result: msg.result });
      } else {
        stop();
        if (msg.code === "EXPORT_UNSUPPORTED" && !started) resolve({ kind: "fallback", why: "unsupported-in-worker" });
        else if (msg.name === "AbortError") resolve({ kind: "error", error: abortError() });
        else resolve({ kind: "error", error: Object.assign(new Error(msg.message), { name: msg.name }) });
      }
    });
    try {
      worker.postMessage({ type: "start", doc, options: workerOptions, fonts: pageFontSources() } satisfies ToWorker);
    } catch {
      // Something in the options cannot cross (a photo this engine cannot clone): the page does it instead.
      stop();
      resolve({ kind: "fallback", why: "worker-failed" });
    }
  });

  if (outcome.kind === "done") return { ...outcome.result, fallback: null };
  if (outcome.kind === "fallback") return onPage(doc, options, outcome.why);
  throw outcome.error;
}
