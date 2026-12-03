/**
 * The three social models of identity 3.0 (docs/PIANO_IDENTITA.md I8, BRAND e1), exported by Board itself: the boards
 * of `src/socialBoards.ts` go through `exportVideo` and `exportPng` in 9:16 with title and phase strip, as a coach
 * would export them. Writes docs/identita/social/<name>.webm (or .mp4) and <name>.webp (the last phase, as poster).
 * Run after `pnpm --filter board-demo build`: `pnpm --filter board-demo social`.
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const OUT = new URL("../../../docs/identita/social/", import.meta.url);
const PORT = 4175;
const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], {
  stdio: "ignore",
  detached: true,
});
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
  mkdirSync(OUT, { recursive: true });
  for (const name of ["esercizio", "principio", "partita"]) {
    const out = await page.evaluate(async (name) => {
      const bm = globalThis.boardmind;
      const doc = bm.socialBoards[name]();
      const options = { aspect: "9:16", title: true, banner: true };
      const video = await bm.exportVideo(doc, options);
      const png = await bm.exportPng(doc, doc.phases.length - 1, options);
      // The poster as WebP, lighter in the repo.
      const bitmap = await createImageBitmap(png);
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      canvas.getContext("2d").drawImage(bitmap, 0, 0);
      const webp = await canvas.convertToBlob({ type: "image/webp", quality: 0.9 });
      const b64 = async (blob) => {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let s = "";
        for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return btoa(s);
      };
      return {
        video: await b64(video.blob),
        extension: video.extension,
        width: video.width,
        height: video.height,
        duration: video.duration,
        poster: await b64(webp),
        posterSize: [bitmap.width, bitmap.height],
      };
    }, name);
    writeFileSync(new URL(`${name}.${out.extension}`, OUT), Buffer.from(out.video, "base64"));
    writeFileSync(new URL(`${name}.webp`, OUT), Buffer.from(out.poster, "base64"));
    check(
      out.width === 1080 && out.height === 1920,
      `${name}: video 9:16 a 1080×1920 (${out.extension}, ${out.duration.toFixed(1)} s)`,
    );
    check(out.posterSize[0] === 1080 && out.posterSize[1] === 1920, `${name}: copertina 1080×1920`);
  }
  check(errors.length === 0, `nessun errore nella pagina${errors.length ? `: ${errors.join("; ")}` : ""}`);
} finally {
  await browser.close();
  // The whole group: `npx` and the vite under it.
  process.kill(-server.pid);
}
process.exit(failed ? 1 : 0);
