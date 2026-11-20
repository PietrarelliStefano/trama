/**
 * Browser walk-through of the app with Playwright's Chromium.
 * With accounts (Supabase variables in .env.local) only the sign-in page is reachable without
 * Google, so the walk-through uses a build without them (the environment wins over .env files):
 *   VITE_SUPABASE_URL= pnpm --filter boardmind build && pnpm --filter boardmind e2e
 * A build with accounts checks the sign-in page only.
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

  const google = page.getByRole("button", { name: "Continua con Google" });
  if (
    await google.waitFor({ timeout: 3000 }).then(
      () => true,
      () => false,
    )
  ) {
    // Build with accounts: nothing but the suite's mark and the Google button before signing in.
    check(await page.getByRole("heading", { name: "Mind XI" }).isVisible(), "pagina d'accesso con il marchio Mind XI");
    check(!(await page.getByRole("button", { name: "Nuova lavagna" }).isVisible()), "senza accesso non si vede l'app");
    await page.goto(`http://localhost:${PORT}/?code=00000000-0000-0000-0000-000000000000#/`);
    await page.getByRole("alert").waitFor({ timeout: 5000 });
    check(
      /non si è completato/.test(await page.getByRole("alert").textContent()),
      "ritorno da Google senza sessione spiegato",
    );
    check(!page.url().includes("code="), "indirizzo ripulito dal codice");
    await browser.close();
    server.kill();
    process.exit(failed ? 1 : 0);
  }

  // The list loads asynchronously (IndexedDB): wait for it instead of checking at once.
  const empty = await page
    .getByText("Nessuna lavagna qui")
    .waitFor({ timeout: 5000 })
    .then(
      () => true,
      () => false,
    );
  check(empty, "all'inizio l'elenco è vuoto");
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

  // Club theme and cards (STATO block B): a crest, the title card, a line-up and the banner in the video.
  const menu = page.locator(".export .menu");
  if (!(await menu.isVisible())) await page.locator("summary", { hasText: "Esporta" }).click();
  const crest = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="140"><path d="M5 5h110v70L60 135 5 75z" fill="#C8102E"/></svg>',
  );
  await page
    .getByLabel("Stemma", { exact: true })
    .setInputFiles({ name: "stemma.svg", mimeType: "image/svg+xml", buffer: crest });
  await page.locator(".export img.crest").waitFor({ timeout: 5000 });
  check(
    (await page.getByLabel("Colore", { exact: true }).inputValue()) === "#c8102e",
    "lo stemma porta il suo colore nel tema del club",
  );
  await page.getByLabel("Cartello iniziale").check();
  await page.getByLabel("Formazione: Squadra A").check();
  await page.getByLabel("Banner numerato per fase").check();
  await page.waitForSelector(".status.saved", { timeout: 5000 });
  const [video] = await Promise.all([
    page.waitForEvent("download", { timeout: 120_000 }),
    page.getByRole("button", { name: "Video", exact: true }).click(),
  ]);
  check(
    /^uscita-dal-basso\.(mp4|webm)$/.test(video.suggestedFilename()),
    `video con cartelli: ${video.suggestedFilename()}`,
  );
  if (SHOTS) await video.saveAs(`${SHOTS}/${video.suggestedFilename()}`);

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
