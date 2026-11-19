/**
 * Browser walk-through of the app with Playwright's Chromium:
 *   pnpm --filter boardmind build && pnpm --filter boardmind e2e
 * New board from formations → edit → autosave → list → reload (IndexedDB keeps it) → duplicate →
 * folder → move → play → export JSON → delete. Not in CI yet (needs a browser).
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const PORT = 4176;
const SHOTS = process.env.SHOTS;
const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 2500));

let failed = false;
const check = (ok, label) => {
  console.log(`${ok ? "✓" : "✗"} ${label}`);
  if (!ok) failed = true;
};

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("dialog", (d) => d.accept(d.type() === "prompt" ? "Uscite" : undefined));
  await page.goto(`http://localhost:${PORT}/`);

  // The list loads asynchronously (IndexedDB): wait for it instead of checking at once.
  const empty = await page
    .getByText("Nessuna lavagna qui")
    .waitFor({ timeout: 5000 })
    .then(
      () => true,
      () => false,
    );
  check(empty, "all'inizio l'elenco è vuoto");
  if (await page.getByRole("button", { name: "Accedi" }).isVisible()) {
    // Accounts configured: the sign-in dialog opens and closes (no email is sent here).
    await page.getByRole("button", { name: "Accedi" }).click();
    check(await page.getByText("niente password").isVisible(), "finestra di accesso con email e codice");
    await page.getByRole("button", { name: "Annulla" }).click();
  }
  await page.getByRole("button", { name: "Nuova lavagna" }).click();
  await page.getByLabel("Titolo").fill("Uscita dal basso");
  await page.getByRole("button", { name: "Crea" }).click();
  await page.waitForSelector("mind-board-editor");
  check(/#\/b\//.test(page.url()), "creata la lavagna, si apre l'editor");
  const players = await page.evaluate(() => document.querySelector("mind-board-editor").doc.entities.length);
  check(players === 22, `modello con due squadre schierate: ${players} giocatori (criterio 1)`);

  const editor = page.locator("mind-board-editor");
  await editor.locator("canvas").click({ position: { x: 10, y: 10 } });
  await page.keyboard.press("n");
  await page.waitForSelector(".status.saved", { timeout: 5000 });
  check(true, "salvataggio automatico dopo la modifica");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-board.png` });

  await page.getByRole("tab", { name: "Riproduci" }).click();
  check(await page.locator("mind-board-player").isVisible(), "modalità Riproduci con il player");
  await page.getByRole("tab", { name: "Modifica" }).click();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page
      .locator("summary", { hasText: "Esporta" })
      .click()
      .then(() => page.getByRole("button", { name: "JSON" }).click()),
  ]);
  check(download.suggestedFilename() === "uscita-dal-basso.json", `export JSON: ${download.suggestedFilename()}`);

  await page.getByRole("button", { name: "← Lavagne" }).click();
  await page.waitForSelector(".card");
  check((await page.locator(".card h2").allTextContents()).join() === "Uscita dal basso", "la lavagna è nell'elenco");
  check(await page.getByText("2 fasi").isVisible(), "con le 2 fasi salvate");

  await page.reload();
  await page.waitForSelector(".card");
  check(
    (await page.locator(".card").count()) === 1,
    "dopo aver ricaricato la pagina la lavagna c'è ancora (IndexedDB)",
  );

  await page.getByRole("button", { name: "Duplica" }).click();
  await page.waitForFunction(() => document.querySelectorAll(".card").length === 2);
  check((await page.locator(".card h2").allTextContents()).includes("Uscita dal basso (copia)"), "duplicata");

  await page.getByRole("button", { name: "+ Nuova cartella" }).click();
  await page.waitForSelector(".folders button:has-text('Uscite')");
  check(await page.getByText("Nessuna lavagna qui").isVisible(), "nuova cartella vuota e selezionata");
  await page.getByRole("button", { name: "Tutte le lavagne" }).click();
  await page.locator(".card").first().getByLabel("Sposta in").selectOption({ label: "Uscite" });
  await page.getByRole("button", { name: "Uscite", exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll(".card").length === 1);
  check(true, "spostata nella cartella");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-home.png` });

  await page.getByRole("button", { name: "Tutte le lavagne" }).click();
  await page.locator(".card").first().getByRole("button", { name: "Elimina" }).click();
  await page.getByRole("button", { name: "Conferma eliminazione" }).click();
  await page.waitForFunction(() => document.querySelectorAll(".card").length === 1);
  check(true, "eliminata dopo la conferma");
  check(errors.length === 0, `nessun errore nella pagina ${errors.length ? JSON.stringify(errors) : ""}`);
} finally {
  await browser.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
