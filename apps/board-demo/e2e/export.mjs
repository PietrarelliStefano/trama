/**
 * Browser check of the video export (criteria 5 and 6 of §13), with Playwright's Chromium.
 *   pnpm --filter board-demo build && pnpm --filter board-demo e2e
 * Starts `vite preview`, exports the demo board in the page, loads the video back into a
 * <video> element and checks:
 * - criterion 5: the video lasts as long as the board (±1 frame);
 * - criterion 6: 5 decoded frames match what the preview draws at the same instant
 *   (share of clearly different pixels, which the lossy codec alone leaves near zero), and the
 *   same frame against an instant 0.4 s off does not match;
 * - aborting stops the export without a file;
 * - the export in a worker (`exportVideoInWorker`) gives the same video and keeps the page responsive
 *   (longest pause between two animation frames of the page, against the export on the page).
 * Not in CI yet (it needs a browser): run it before merging changes to board-export/render.
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const PORT = 4174;
const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 2500));

let failed = false;
const check = (ok, label) => {
  console.log(`${ok ? "✓" : "✗"} ${label}`);
  if (!ok) failed = true;
};

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForFunction(() => globalThis.boardmind);

  const result = await page.evaluate(async () => {
    const bm = globalThis.boardmind;
    const doc = bm.demoBoard();
    const started = performance.now();
    const r = await bm.exportVideo(doc, { aspect: "16:9" });
    const seconds = (performance.now() - started) / 1000;

    const video = document.createElement("video");
    video.muted = true;
    video.src = URL.createObjectURL(r.blob);
    await new Promise((ok, ko) => {
      video.onloadedmetadata = ok;
      video.onerror = () => ko(new Error("video non leggibile"));
    });
    // WebM durations may be unknown until the end is read: seek far to learn it.
    if (!Number.isFinite(video.duration)) {
      video.currentTime = 1e6;
      await new Promise((ok) => (video.onseeked = ok));
    }
    const duration = video.duration;

    const W = 480;
    const H = 270;
    const grab = (source) => {
      const c = new OffscreenCanvas(W, H);
      const g = c.getContext("2d");
      g.drawImage(source, 0, 0, W, H);
      return g.getImageData(0, 0, W, H).data;
    };
    /** Share of pixels where a channel differs by more than 48/255 (codec noise stays below). */
    const differing = (a, b) => {
      let n = 0;
      for (let k = 0; k < a.length; k += 4)
        if (Math.max(Math.abs(a[k] - b[k]), Math.abs(a[k + 1] - b[k + 1]), Math.abs(a[k + 2] - b[k + 2])) > 48) n++;
      return n / (a.length / 4);
    };
    const plan = bm.videoPlan(doc, 30);
    const layout = bm.layoutFor(doc, r.width, r.height, {});
    const reference = new OffscreenCanvas(r.width, r.height);
    const rctx = reference.getContext("2d", { alpha: false });
    const frames = [];
    for (const i of [
      0,
      Math.floor(plan.frames * 0.25),
      Math.floor(plan.frames * 0.5),
      Math.floor(plan.frames * 0.75),
      plan.frames - 1,
    ]) {
      video.currentTime = (i + 0.5) / 30;
      await new Promise((ok) => (video.onseeked = ok));
      const got = grab(video);
      bm.drawFrame(rctx, doc, bm.sceneAt(doc, plan.timeOf(i)), layout, { watermark: null });
      frames.push({ i, diff: differing(got, grab(reference)) });
    }

    // Sensitivity: the same decoded frame against the preview 0.4 s later must differ more.
    const mid = Math.floor(plan.frames * 0.3);
    video.currentTime = (mid + 0.5) / 30;
    await new Promise((ok) => (video.onseeked = ok));
    const gotMid = grab(video);
    const diffAt = (t) => {
      bm.drawFrame(rctx, doc, bm.sceneAt(doc, t), layout, { watermark: null });
      return differing(gotMid, grab(reference));
    };
    const sensitivity = { right: diffAt(plan.timeOf(mid)), wrong: diffAt(plan.timeOf(mid) + 0.4) };

    const webm = await bm.exportVideo(doc, { aspect: "9:16", prefer: "vp9" });

    const abort = new AbortController();
    let aborted = false;
    const pending = bm
      .exportVideo(doc, { signal: abort.signal, onProgress: (p) => p > 0.2 && abort.abort() })
      .catch((e) => {
        aborted = e.name === "AbortError";
      });
    await pending;

    return {
      codec: r.codec,
      extension: r.extension,
      size: r.blob.size,
      seconds,
      duration,
      expected: plan.duration,
      total: bm.totalDuration(doc),
      frames,
      aborted,
      sensitivity,
      webm: {
        codec: webm.codec,
        extension: webm.extension,
        width: webm.width,
        height: webm.height,
        size: webm.blob.size,
      },
    };
  });

  console.log(
    `codec ${result.codec} (${result.extension}), ${(result.size / 1e6).toFixed(2)} MB in ${result.seconds.toFixed(1)} s`,
  );
  check(
    Math.abs(result.duration - result.total) <= 1 / 30 + 0.02,
    `criterio 5: durata ${result.duration.toFixed(3)} s, lavagna ${result.total.toFixed(3)} s (±1 fotogramma)`,
  );
  // 0.5 %: on the dark Trama pitch (identity 3.0, 03/12) H.264 leaves more ringing around light texts, arrows and
  // discs (0.2–0.4 % against 0.1–0.2 % on the old grass); an instant 0.4 s off still differs 4–6 times more.
  const MAX_DIFF = 0.005;
  for (const f of result.frames)
    check(f.diff < MAX_DIFF, `criterio 6: fotogramma ${f.i}, pixel diversi ${(f.diff * 100).toFixed(2)}%`);
  check(
    // ×3 since the e1 frame (BRAND e1, I8): the pitch is inset in the graphite, so what moves in 0.4 s is a smaller
    // share of the frame (×4–6 when the pitch filled it); the wrong instant still differs above the threshold.
    result.sensitivity.wrong > MAX_DIFF && result.sensitivity.wrong > result.sensitivity.right * 3,
    `il confronto vede un istante sbagliato di 0,4 s (${(result.sensitivity.right * 100).toFixed(2)}% contro ${(result.sensitivity.wrong * 100).toFixed(2)}%)`,
  );
  check(
    result.webm.codec === "vp9" && result.webm.extension === "webm" && result.webm.size > 10000,
    `ripiego WebM VP9 in 9:16 (${result.webm.width}×${result.webm.height}, ${(result.webm.size / 1e6).toFixed(2)} MB)`,
  );
  check(result.aborted, "annullare interrompe l'export senza file");

  const worker = await page.evaluate(async () => {
    const bm = globalThis.boardmind;
    const doc = bm.demoBoard();
    /** Longest gap between two animation frames of the page while `run` goes on. */
    const longestPause = async (run) => {
      let last = performance.now();
      let longest = 0;
      let on = true;
      const tick = (now) => {
        longest = Math.max(longest, now - last);
        last = now;
        if (on) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      const started = performance.now();
      const result = await run();
      on = false;
      return { result, longest, seconds: (performance.now() - started) / 1000 };
    };
    const onPage = await longestPause(() => bm.exportVideo(doc, { aspect: "16:9" }));
    let progress = 0;
    const off = await longestPause(() =>
      bm.exportVideoInWorker(doc, { aspect: "16:9", onProgress: (p) => (progress = p) }),
    );
    const r = off.result;

    // A frame in the middle against the preview: same drawing, fonts included.
    const video = document.createElement("video");
    video.muted = true;
    video.src = URL.createObjectURL(r.blob);
    await new Promise((ok, ko) => {
      video.onloadedmetadata = ok;
      video.onerror = () => ko(new Error("video del worker non leggibile"));
    });
    const plan = bm.videoPlan(doc, 30);
    const i = Math.floor(plan.frames * 0.5);
    video.currentTime = (i + 0.5) / 30;
    await new Promise((ok) => (video.onseeked = ok));
    const W = 480;
    const H = 270;
    const grab = (source) => {
      const c = new OffscreenCanvas(W, H);
      const g = c.getContext("2d");
      g.drawImage(source, 0, 0, W, H);
      return g.getImageData(0, 0, W, H).data;
    };
    const reference = new OffscreenCanvas(r.width, r.height);
    bm.drawFrame(
      reference.getContext("2d", { alpha: false }),
      doc,
      bm.sceneAt(doc, plan.timeOf(i)),
      bm.layoutFor(doc, r.width, r.height, {}),
      {
        watermark: null,
      },
    );
    const a = grab(video);
    const b = grab(reference);
    let n = 0;
    for (let k = 0; k < a.length; k += 4)
      if (Math.max(Math.abs(a[k] - b[k]), Math.abs(a[k + 1] - b[k + 1]), Math.abs(a[k + 2] - b[k + 2])) > 48) n++;

    const abort = new AbortController();
    let aborted = false;
    await bm
      .exportVideoInWorker(doc, { signal: abort.signal, onProgress: (p) => p > 0.2 && abort.abort() })
      .catch((e) => (aborted = e.name === "AbortError"));

    return {
      fallback: r.fallback,
      frames: r.frames,
      expected: plan.frames,
      diff: n / (a.length / 4),
      progress,
      aborted,
      pauseOnPage: onPage.longest,
      pauseInWorker: off.longest,
      seconds: off.seconds,
    };
  });
  console.log(
    `worker: ${worker.seconds.toFixed(1)} s, pausa più lunga della pagina ${worker.pauseInWorker.toFixed(0)} ms (sulla pagina ${worker.pauseOnPage.toFixed(0)} ms)`,
  );
  check(worker.fallback === null, `l'export gira nel worker (ripiego: ${worker.fallback})`);
  check(
    worker.frames === worker.expected,
    `il worker codifica tutti i fotogrammi (${worker.frames}/${worker.expected})`,
  );
  check(
    worker.diff < 0.003,
    `fotogramma del worker come l'anteprima, pixel diversi ${(worker.diff * 100).toFixed(2)}%`,
  );
  check(worker.progress === 1, "il worker manda l'avanzamento fino alla fine");
  check(
    worker.pauseInWorker < 200 && worker.pauseInWorker < worker.pauseOnPage,
    "con il worker la pagina resta reattiva durante l'export",
  );
  check(worker.aborted, "annullare interrompe anche l'export nel worker");
  check(errors.length === 0, `nessun errore nella pagina ${errors.length ? JSON.stringify(errors) : ""}`);
} finally {
  await browser.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
