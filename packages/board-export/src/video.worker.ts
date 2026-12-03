/**
 * The video export in a worker (§8): the page stays responsive while frames are drawn on an
 * OffscreenCanvas and encoded. Same `exportVideo` as on the page, so the same file comes out.
 */
import { loadWorkerFonts } from "./fonts";
import { exportVideo } from "./video";
import type { FromWorker, ToWorker } from "./workerProtocol";

const scope = globalThis as unknown as {
  postMessage(message: FromWorker): void;
  addEventListener(type: "message", listener: (e: MessageEvent<ToWorker>) => void): void;
};

let abort: AbortController | null = null;

scope.addEventListener("message", (e) => {
  const msg = e.data;
  if (msg.type === "abort") {
    abort?.abort();
    return;
  }
  if (msg.type !== "start" || abort) return;
  const controller = new AbortController();
  abort = controller;
  void (async () => {
    try {
      await loadWorkerFonts(msg.fonts);
      // Progress at most every 1%: thousands of messages would slow the page the worker is sparing.
      let last = -1;
      const result = await exportVideo(msg.doc, {
        ...msg.options,
        signal: controller.signal,
        onProgress: (done) => {
          const step = Math.floor(done * 100);
          if (step === last) return;
          last = step;
          scope.postMessage({ type: "progress", done });
        },
      });
      scope.postMessage({ type: "done", result });
    } catch (err) {
      const error = err as Error & { code?: string };
      scope.postMessage({
        type: "error",
        name: error.name ?? "Error",
        message: error.message ?? String(err),
        ...(error.code ? { code: error.code } : {}),
      });
    }
  })();
});
