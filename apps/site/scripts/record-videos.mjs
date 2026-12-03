/**
 * Records the short videos of the home's rows (docs/PIANO_SITO.md S6) from the real app, without an account and with
 * anonymous data, then writes MP4 (H.264) and WebM (VP9) plus a WebP poster into `public/media/`. Run by hand when the
 * app's look changes (needs Playwright's Chromium and ffmpeg; not in CI):
 *   VITE_SUPABASE_URL= pnpm --filter trama-web build && pnpm --filter trama-site videos
 * Each clip prepares its data off camera; only the part between `start()` and `stop()` ends up in the video.
 */
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = join(import.meta.dirname, "..");
const web = join(root, "../web");
const media = join(root, "public/media");
const PORT = 4177;
const SIZE = { width: 1280, height: 800 };
/** Encoded size: half the pixels, enough for a row of the home (at most about 600 px wide on screen). */
const OUT_WIDTH = 960;
const only = process.argv[2];

const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], { cwd: web, stdio: "ignore" });
for (let i = 0; ; i++) {
  try {
    if ((await fetch(`http://localhost:${PORT}/`)).ok) break;
  } catch {
    // not listening yet
  }
  if (i >= 120) throw new Error("vite preview non risponde dopo 30 s");
  await new Promise((r) => setTimeout(r, 250));
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const GRANTS = JSON.stringify([
  { module: "board", tier: "free" },
  { module: "train", tier: "pro" },
  { module: "squad", tier: "pro" },
]);

/** The suite's Select (same helper as apps/web/e2e/app.mjs): the button, then the option. */
async function pick(all, label) {
  const button = all.first();
  await button.click();
  const list = button.page().locator(`[id="${await button.getAttribute("aria-controls")}"]`);
  await list.locator('[role="option"]', { hasText: label }).first().click();
}

/** Where a point of the pitch (metres) is on screen, from the editor's viewport. */
const screenOf = (page, selector, x, y) =>
  page.evaluate(
    ([sel, mx, my]) => {
      const el = globalThis.document.querySelector(sel);
      const canvas = el.shadowRoot.querySelector("canvas");
      const r = canvas.getBoundingClientRect();
      const vp = el.viewport;
      const dpr = canvas.width / r.width;
      return { x: r.left + (mx * vp.scale + vp.ox) / dpr, y: r.top + (my * vp.scale + vp.oy) / dpr };
    },
    [selector, x, y],
  );

/** A slow, visible drag with the mouse (the editor follows pointer events). */
async function drag(page, from, to, steps = 28) {
  await page.mouse.move(from.x, from.y, { steps: 6 });
  await pause(150);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps });
  await page.mouse.up();
  await pause(250);
}

async function createTeam(page, name, players) {
  const nav = page.getByRole("navigation", { name: "Prodotti della suite" });
  await nav.getByRole("link", { name: /^Crea la squadra/ }).click();
  await page.getByLabel("Nome della squadra").fill(name);
  await page.getByRole("button", { name: "Crea la squadra" }).click();
  await page.locator(".tu-eyebrow", { hasText: name }).waitFor({ timeout: 5000 });
  for (const [surname, number, position] of players) {
    await page.getByRole("button", { name: "Aggiungi giocatore" }).click();
    await page.getByLabel("Cognome").fill(surname);
    await page.getByLabel("N.", { exact: true }).fill(number);
    if (position) await pick(page.getByRole("combobox", { name: /^Ruolo(?! alternativo)/ }), position);
    await page.getByRole("button", { name: "Salva", exact: true }).click();
    await page.getByRole("link", { name: surname, exact: true }).waitFor({ timeout: 5000 });
  }
  return nav;
}

const SQUAD = [
  ["Giocatore Uno", "1", "Portiere"],
  ["Giocatore Due", "2", "Difensore"],
  ["Giocatore Tre", "4", "Difensore"],
  ["Giocatore Quattro", "6", "Mediano"],
  ["Giocatore Cinque", "8", "Mezzala"],
  ["Giocatore Sei", "9", "Attaccante centrale"],
];

const CLIPS = {
  /** Trama Board: three players moved in a new phase, then «Riproduci». */
  async board(page, start) {
    await page.getByRole("button", { name: "Nuova lavagna", exact: true }).click();
    await page.getByLabel("Titolo").fill("Uscita dal basso");
    await page.getByRole("button", { name: "Crea", exact: true }).click();
    const sel = "trama-board-editor";
    await page.waitForSelector(sel);
    await pause(1200);
    const doc = await page.evaluate((s) => globalThis.document.querySelector(s).doc, sel);
    const pos = doc.phases[0].positions;
    const team = (t) => doc.entities.filter((e) => e.kind === "player" && e.team === t);
    // Build-up from the back: the full-backs push up the wings, the centre-backs split wide.
    const home = team(doc.entities.find((e) => e.kind === "player").team)
      .filter((e) => pos[e.id])
      .sort((a, b) => pos[a.id].x - pos[b.id].x);
    const back = home.slice(1, 5).sort((a, b) => pos[a.id].y - pos[b.id].y);
    const moves = [
      [back[0], 22, 2],
      [back[3], 22, -2],
      [back[1], -4, -6],
      [back[2], -4, 6],
    ];
    await page.locator(sel).focus();
    start();
    await pause(700);
    await page.keyboard.press("n");
    await pause(500);
    for (const [e, dx, dy] of moves) {
      const p = pos[e.id];
      await drag(page, await screenOf(page, sel, p.x, p.y), await screenOf(page, sel, p.x + dx, p.y + dy));
    }
    await pause(400);
    await page
      .locator(sel)
      .getByRole("button", { name: /^Riproduci/ })
      .first()
      .click();
    await pause(4200);
  },

  /** Trama Train: the template week, one session opened with its exercises, back to the week. */
  async train(page, start) {
    const nav = await createTeam(page, "U17 Prova", SQUAD);
    await nav.getByRole("link", { name: "Train" }).click();
    await page.locator(".tu-page-head").getByRole("button", { name: "Altre azioni", exact: true }).click();
    await page.getByRole("menuitem", { name: "Settimana tipo" }).click();
    await page.getByRole("button", { name: "Crea le sedute" }).click();
    await page.locator(".tu-day-card").first().waitFor({ timeout: 5000 });
    await page.mouse.move(640, 300);
    await pause(800);
    start();
    await pause(1500);
    const card = page.locator("button.tu-day-card").first();
    await card.hover();
    await pause(600);
    await card.click();
    await pause(1600);
    // The sheet's exercises, each with its drawing: a slow scroll, then back to the week.
    await page.mouse.move(1100, 500);
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, 120);
      await pause(220);
    }
    await pause(1200);
    await page.keyboard.press("Escape");
    await pause(1200);
  },

  /** Trama Squad: a training in the calendar, the whole squad present in one touch. */
  async squad(page, start) {
    await createTeam(page, "U17 Prova", SQUAD);
    await page.getByRole("tab", { name: "Calendario" }).click();
    await page.getByRole("button", { name: "Aggiungi evento" }).click();
    await page.getByRole("button", { name: "Salva", exact: true }).click();
    await page.locator(".event").first().waitFor({ timeout: 5000 });
    await page.getByRole("tab", { name: "Rosa" }).click();
    await page.mouse.move(640, 300);
    await pause(800);
    start();
    await pause(1500);
    await page.getByRole("tab", { name: "Calendario" }).click();
    await pause(1200);
    await page.locator(".event-main").first().click();
    await pause(1200);
    await page.getByRole("button", { name: "Tutti presenti" }).click();
    await pause(900);
    await page.getByLabel("RPE: Giocatore Uno").pressSequentially("7", { delay: 150 });
    await pause(500);
    await page.getByRole("button", { name: "Salva presenze" }).click();
    await page.getByText("Presenze salvate").waitFor({ timeout: 5000 });
    await pause(1800);
  },
};

mkdirSync(media, { recursive: true });
const browser = await chromium.launch();
try {
  for (const [name, clip] of Object.entries(CLIPS)) {
    if (only && only !== name) continue;
    const dir = mkdtempSync(join(tmpdir(), "trama-video-"));
    const context = await browser.newContext({ viewport: SIZE, recordVideo: { dir, size: SIZE } });
    await context.addInitScript((grants) => localStorage.setItem("trama.memory.grants", grants), GRANTS);
    const opened = Date.now();
    const page = await context.newPage();
    await page.goto(`http://localhost:${PORT}/`);
    // The notice of the account-less mode («resta solo in questa pagina») is not part of the product shown.
    await page.addStyleTag({ content: "p.notice:not([role]) { display: none !important; }" });
    await page.locator(".tu-empty-title", { hasText: "La prima lavagna" }).waitFor({ timeout: 10000 });
    let from = 0;
    await clip(page, () => (from = (Date.now() - opened) / 1000));
    const to = (Date.now() - opened) / 1000;
    const raw = await page.video().path();
    await context.close();
    const cut = ["-y", "-loglevel", "error", "-ss", from.toFixed(2), "-t", (to - from).toFixed(2), "-i", raw, "-an"];
    const scale = ["-vf", `scale=${OUT_WIDTH}:-2:flags=lanczos,fps=30`];
    const out = (ext) => join(media, `${name}.${ext}`);
    execFileSync("ffmpeg", [
      ...cut,
      ...scale,
      "-c:v",
      "libx264",
      "-preset",
      "slow",
      "-crf",
      "28",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      out("mp4"),
    ]);
    execFileSync("ffmpeg", [
      ...cut,
      ...scale,
      "-c:v",
      "libvpx-vp9",
      "-crf",
      "40",
      "-b:v",
      "0",
      "-row-mt",
      "1",
      out("webm"),
    ]);
    // The poster is the first frame, as WebP (it is the largest thing the page shows before the video plays).
    execFileSync("ffmpeg", [
      "-y",
      "-loglevel",
      "error",
      "-i",
      out("mp4"),
      "-frames:v",
      "1",
      "-c:v",
      "libwebp",
      "-quality",
      "70",
      out("webp"),
    ]);
    rmSync(dir, { recursive: true, force: true });
    const kb = (ext) => Math.round(statSync(out(ext)).size / 1024);
    console.log(
      `${name}: ${(to - from).toFixed(1)} s, mp4 ${kb("mp4")} KB, webm ${kb("webm")} KB, poster ${kb("webp")} KB`,
    );
  }
} finally {
  await browser.close();
  server.kill();
}
