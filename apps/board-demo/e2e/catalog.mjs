/**
 * Control screenshots of the @trama/ui catalogue (plan 2.0, T3), with Playwright's Chromium:
 *   pnpm --filter board-demo build && pnpm --filter board-demo catalog
 * For each `section[data-component]` of catalog.html, in the dark and light themes, compares a screenshot
 * with the one in e2e/catalog/<theme>/ (share of clearly different pixels ≤ 0.5 %). A missing control
 * image is written; UPDATE=1 rewrites them all after a wanted change (look at them before committing).
 * Also: no page errors, no sideways scroll at 390 px, dialog, confirm and drawer open and close with Esc.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const PORT = 4177;
const UPDATE = process.env.UPDATE === "1";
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
const slug = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Share of pixels that differ by more than 48 on some channel, computed in the page. */
async function diffShare(page, a, b) {
  return page.evaluate(
    async ([x, y]) => {
      const load = (src) =>
        new Promise((res, rej) => {
          const img = new Image();
          img.onload = () => res(img);
          img.onerror = rej;
          img.src = `data:image/png;base64,${src}`;
        });
      const [ia, ib] = await Promise.all([load(x), load(y)]);
      if (ia.width !== ib.width || ia.height !== ib.height) return 1;
      const read = (img) => {
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        return ctx.getImageData(0, 0, c.width, c.height).data;
      };
      const [da, db] = [read(ia), read(ib)];
      let diff = 0;
      for (let i = 0; i < da.length; i += 4)
        if (
          Math.abs(da[i] - db[i]) > 48 ||
          Math.abs(da[i + 1] - db[i + 1]) > 48 ||
          Math.abs(da[i + 2] - db[i + 2]) > 48
        )
          diff++;
      return diff / (da.length / 4);
    },
    [a, b],
  );
}

const browser = await chromium.launch();
try {
  for (const [theme, param] of [
    ["dark", ""],
    ["light", "?tema=chiaro"],
  ]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto(`http://localhost:${PORT}/catalog.html${param}`);
    await page.locator("section[data-component]").first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    const names = await page
      .locator("section[data-component]")
      .evaluateAll((els) => els.map((e) => e.dataset.component));
    check(names.length >= 20, `${theme}: ${names.length} componenti nel catalogo`);
    const dir = new URL(`./catalog/${theme}/`, import.meta.url).pathname;
    mkdirSync(dir, { recursive: true });
    const changed = [];
    for (const name of names) {
      const shot = await page.locator(`section[data-component="${name}"]`).screenshot({ animations: "disabled" });
      const file = `${dir}${slug(name)}.png`;
      if (UPDATE || !existsSync(file)) {
        writeFileSync(file, shot);
        continue;
      }
      const share = await diffShare(page, readFileSync(file).toString("base64"), shot.toString("base64"));
      if (share > 0.005) changed.push(`${name} (${(share * 100).toFixed(1)}%)`);
    }
    check(changed.length === 0, `${theme}: screenshot uguali a quelli di controllo ${changed.join(", ")}`);

    if (theme === "dark") {
      // Layers: open and close with Esc, the focus goes back to the button.
      await page.getByRole("button", { name: "Apri il dialogo" }).click();
      check(await page.getByRole("dialog", { name: "Modifica giocatore" }).isVisible(), "il dialogo si apre");
      await page.keyboard.press("Escape");
      check(!(await page.locator("dialog[open]").count()), "Esc chiude il dialogo");
      await page.getByRole("button", { name: "Chiedi conferma" }).click();
      const ask = page.getByRole("alertdialog");
      check(
        (await page.evaluate(() => document.activeElement?.textContent)) === "Annulla",
        "nella conferma il fuoco parte da «Annulla»",
      );
      await ask.getByRole("button", { name: "Togli" }).click();
      await page.getByRole("button", { name: "Apri il pannello" }).click();
      check(await page.locator(".tu-drawer").isVisible(), "il pannello laterale si apre");
      await page.keyboard.press("Escape");
      check(!(await page.locator(".tu-drawer").count()), "Esc chiude il pannello laterale");
      check(
        (await page.evaluate(() => document.activeElement?.textContent)) === "Apri il pannello",
        "il fuoco torna al pulsante che ha aperto il pannello",
      );
      await page.getByRole("button", { name: "Apri ⌘K" }).click();
      const palette = page.getByRole("dialog", { name: "Trova e apri" });
      await palette.getByRole("combobox").fill("ros");
      check((await palette.getByRole("option").allTextContents()).join() === "Rosa", "⌘K filtra mentre si scrive");
      await page.keyboard.press("Escape");
      check(!(await palette.isVisible()), "Esc chiude ⌘K");
      await page.getByRole("button", { name: "Mostra un avviso" }).click();
      check(await page.getByRole("status").getByText("Convocazione salvata").isVisible(), "l'avviso compare");
      // Phone: nothing scrolls sideways, the table becomes blocks.
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(200);
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      check(extra <= 0, `a 390 px il catalogo non scorre in orizzontale (${extra} px)`);
      check(
        (await page.locator(".tu-table thead").evaluate((e) => getComputedStyle(e).display)) === "none",
        "a 390 px la tabella diventa un elenco a blocchi",
      );
    }
    check(errors.length === 0, `${theme}: nessun errore nella pagina ${errors.join("; ")}`);
    await page.close();
  }
} finally {
  await browser.close();
  // The preview runs in its own process group: kill the whole group, not just npx.
  try {
    process.kill(-server.pid);
  } catch {
    server.kill();
  }
}
process.exit(failed ? 1 : 0);
