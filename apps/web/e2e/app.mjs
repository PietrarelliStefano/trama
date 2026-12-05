/**
 * Browser walk-through of the app with Playwright's Chromium.
 * With accounts (Supabase variables in .env.local) only the sign-in page is reachable without
 * Google, so the walk-through uses a build without them (the environment wins over .env files):
 *   VITE_SUPABASE_URL= pnpm --filter trama-web build && pnpm --filter trama-web e2e
 * A build with accounts checks the sign-in page only.
 * New board from formations → edit → autosave → list → reload (IndexedDB keeps it) → duplicate →
 * folder → move → play → export JSON → delete. Not in CI yet (needs a browser).
 */
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const PORT = 4176;
const SHOTS = process.env.SHOTS;
const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], {
  stdio: "ignore",
});
// Waits for the preview server instead of a fixed pause: on a slow runner 2.5 s were not always enough (03/12).
for (let i = 0; ; i++) {
  try {
    if ((await fetch(`http://localhost:${PORT}/`)).ok) break;
  } catch {
    // not listening yet
  }
  if (i >= 120) throw new Error("vite preview non risponde dopo 30 s");
  await new Promise((r) => setTimeout(r, 250));
}

let failed = false;
/** Days are written gg/mm/aaaa in the app's DateField. */
const dmy = (iso) => iso.split("-").reverse().join("/");
const check = (ok, label) => {
  console.log(`${ok ? "✓" : "✗"} ${label}`);
  if (!ok) failed = true;
};

/**
 * E2: the visible controls with the amber background of the suite (buttons, links, summaries), also inside the
 * board's Web Components; the page shows at most one.
 */
const amberControls = (page) =>
  page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.background = "var(--trama-accent)";
    document.body.append(probe);
    const amber = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const found = [];
    const walk = (root) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.shadowRoot) walk(el.shadowRoot);
        if (!el.matches("button, a, summary, [role=button]")) continue;
        const r = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        if (!r.width || !r.height || st.visibility === "hidden" || el.closest("[hidden], dialog:not([open])")) continue;
        if (st.backgroundColor === amber) found.push((el.textContent || el.getAttribute("aria-label") || "").trim());
      }
    };
    walk(document);
    return found;
  });
/**
 * Identity 3.0 (I4): the condensed letters (Barlow, or Archivo under 100 % width) only in a closed list of
 * components: figures, shirt and phase numbers, MD days, banners and the mark. Anything else fails. Walks the
 * board's Web Components too. Returns «selector: text» of the offenders.
 */
const CONDENSED_OK = [
  // Figures and numbers.
  ".tu-stepper-input",
  ".tu-profile-value",
  ".tu-shirt",
  ".tu-step-num",
  ".tu-duration-text",
  ".tu-lineup-num",
  ".tu-match-hero-count",
  ".tu-stat-value",
  ".tu-facts-value",
  ".tu-presence-num",
  ".tu-onfield-clock",
  ".report-score",
  ".shirt-no",
  // MD days.
  ".tu-profile-label",
  ".tu-week-day-wd",
  ".tu-week-day-num",
  ".tu-week-day-today",
  // The mark.
  ".tu-rail-mark",
  ".tu-wordmark",
  // Numbers and labels drawn on the pitch (SVG of the board and its thumbnails).
  "svg text",
  // In the player: phase number and clock.
  ".caption .num",
  ".time",
].join(", ");
const condensedOutside = (page) =>
  page.evaluate((allowed) => {
    const found = [];
    const width = (v) =>
      v.endsWith("%")
        ? parseFloat(v)
        : ({ "ultra-condensed": 50, "extra-condensed": 62.5, condensed: 75, "semi-condensed": 87.5 }[v] ?? 100);
    const walk = (root) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.shadowRoot) walk(el.shadowRoot);
        if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        const st = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || st.visibility === "hidden") continue;
        const first = st.fontFamily.split(",")[0].replace(/["']/g, "").trim();
        const condensed = /Barlow/.test(first) || (/Archivo/.test(first) && width(st.fontStretch) < 100);
        if (condensed && !el.closest(allowed))
          found.push(
            `${el.tagName.toLowerCase()}.${[...el.classList].join(".")}: ${el.textContent.trim().slice(0, 24)}`,
          );
      }
    };
    walk(document);
    return [...new Set(found)];
  }, CONDENSED_OK);
/**
 * E8: the suite's Select. On a computer a button opens the suite's list (click on the option); on a phone, or for a
 * native select of the board's Web Components, `selectOption`. `choice` as for `selectOption`: a value or a label,
 * `{ label }`, `{ index }`. `loc` may be the button or the native select beside it; a label finds the button, the list
 * and the native select (Playwright's `getByLabel` keeps hidden elements), the button comes first.
 */
const nativeOf = (all) => {
  const loc = all.first();
  return loc
    .evaluate((e) => e.tagName)
    .then((tag) => (tag === "SELECT" ? loc : loc.locator("xpath=following-sibling::select[1]")));
};
const pick = async (all, choice) => {
  const loc = all.first();
  const tag = await loc.evaluate((e) => (e.getClientRects().length ? e.tagName : `hidden-${e.tagName}`));
  if (tag === "SELECT") return loc.selectOption(choice);
  const button = tag === "hidden-SELECT" ? loc.locator("xpath=preceding-sibling::button[1]") : loc;
  await button.click();
  const list = loc.page().locator(`[id="${await button.getAttribute("aria-controls")}"]`);
  const options = list.locator('[role="option"]');
  const exact = (text) => options.filter({ hasText: new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) });
  let target;
  if (typeof choice === "string") {
    const byValue = list.locator(`[role="option"][data-value="${choice}"]`);
    target = (await byValue.count()) ? byValue : exact(choice);
  } else target = "label" in choice ? exact(choice.label) : options.nth(choice.index);
  await target.first().click();
  await list.waitFor({ state: "hidden", timeout: 5000 });
};
/** Value of a Select (button or native select). */
const valueOf = async (loc) => (await nativeOf(loc)).inputValue();
/** Values of a Select's options. */
const optionValues = async (loc) => (await nativeOf(loc)).locator("option").evaluateAll((os) => os.map((o) => o.value));
/** The less frequent actions of the week sit in its «Altre azioni» menu (E2: two actions in view). */
let weekMenu;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  // C4: every Content-Security-Policy violation (vite preview serves the headers of vercel.json), on every page of
  // the context (print pages open in new tabs).
  await page.context().addInitScript(() => {
    addEventListener("securitypolicyviolation", (e) =>
      console.error(`CSP: ${e.effectiveDirective} ${e.blockedURI || "(inline)"} ${e.sourceFile}:${e.lineNumber}`),
    );
  });
  const cspErrors = () => errors.filter((e) => /CSP:|Content Security Policy/i.test(e));
  // The app asks with its own dialogs (ConfirmDialog, TextDialog): a native one is a mistake.
  const nativeDialogs = [];
  page.on("dialog", (d) => {
    nativeDialogs.push(`${d.type()}: ${d.message()}`);
    void d.dismiss();
  });
  await page.goto(`http://localhost:${PORT}/`);
  weekMenu = async (item) => {
    await page.locator(".tu-page-head").getByRole("button", { name: "Altre azioni", exact: true }).click();
    await page.getByRole("menuitem", { name: item }).click();
  };

  const google = page.getByRole("button", { name: "Continua con Google" });
  if (
    await google.waitFor({ timeout: 3000 }).then(
      () => true,
      () => false,
    )
  ) {
    // Build with accounts: nothing but the suite's mark and the Google button before signing in.
    check(
      await page.getByRole("heading", { name: "Trama Football" }).isVisible(),
      "pagina d'accesso con il marchio Trama",
    );
    check(
      !(await page.getByRole("button", { name: "Nuova lavagna", exact: true }).isVisible()),
      "senza accesso non si vede l'app",
    );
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
    .locator(".tu-empty-title", { hasText: "La prima lavagna" })
    .waitFor({ timeout: 5000 })
    .then(
      () => true,
      () => false,
    );
  check(empty, "all'inizio l'elenco è vuoto");
  await page.getByRole("button", { name: "Nuova lavagna", exact: true }).click();
  await page.getByLabel("Titolo").fill("Uscita dal basso");
  await page.getByRole("button", { name: "Crea", exact: true }).click();
  await page.waitForSelector("trama-board-editor");
  check(/#\/b\//.test(page.url()), "creata la lavagna, si apre l'editor");
  const players = await page.evaluate(() => document.querySelector("trama-board-editor").doc.entities.length);
  check(players === 22, `modello con due squadre schierate: ${players} giocatori (criterio 1)`);

  const editor = page.locator("trama-board-editor");
  await editor.focus();
  await page.keyboard.press("n");
  await page.waitForSelector(".tu-save.is-saved", { timeout: 5000 });
  check(true, "salvataggio automatico dopo la modifica");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-board.png` });
  const condensedBoard = await condensedOutside(page);
  check(condensedBoard.length === 0, `editor: condensato solo nei posti ammessi ${condensedBoard.join(" | ")}`);

  {
    const amber = await amberControls(page);
    check(
      amber.length === 1 && /Riproduci/.test(amber[0]),
      `lavagna: l'unica azione ambra è «Riproduci» sul campo (${amber.join(" · ")})`,
    );
  }
  await page.locator(".tu-segment", { hasText: "Anteprima" }).click();
  check(await page.locator("trama-board-player").isVisible(), "«Anteprima» riproduce la lavagna con il player");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-player.png` });
  const condensedPlayer = await condensedOutside(page);
  check(condensedPlayer.length === 0, `player: condensato solo nei posti ammessi ${condensedPlayer.join(" | ")}`);
  await page.locator(".tu-segment", { hasText: "Modifica" }).click();
  // Phase camera (board/3): chosen in the phase's panel, saved in the board, followed in «Riproduci» and videos.
  await page.locator("trama-board-editor").getByLabel("Telecamera (Riproduci e video)").selectOption("ball2");
  await page.waitForSelector(".tu-save.is-saved", { timeout: 5000 });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page
      .locator("summary", { hasText: "Esporta" })
      .click()
      .then(() => page.getByRole("button", { name: "JSON" }).click()),
  ]);
  check(download.suggestedFilename() === "uscita-dal-basso.json", `export JSON: ${download.suggestedFilename()}`);
  const exported = JSON.parse((await import("node:fs")).readFileSync(await download.path(), "utf8"));
  check(
    exported.schema === "board/4" && exported.phases.some((p) => p.camera?.mode === "ball" && p.camera.zoom === 2),
    "telecamera della fase salvata nella lavagna (board/4)",
  );
  // A4 PDF (Board v0.2): phases in sequence on a white pitch, the free plan's mark.
  await page.getByLabel("Campo bianco (per stampare)").check();
  const [boardPdfFile] = await Promise.all([
    page.waitForEvent("download", { timeout: 30_000 }),
    page.getByRole("button", { name: "PDF A4 · fasi in sequenza" }).click(),
  ]);
  check(
    (await import("node:fs"))
      .readFileSync(await boardPdfFile.path())
      .subarray(0, 4)
      .toString() === "%PDF" && boardPdfFile.suggestedFilename() === "uscita-dal-basso.pdf",
    `PDF A4 della lavagna: ${boardPdfFile.suggestedFilename()}`,
  );
  if (SHOTS) await boardPdfFile.saveAs(`${SHOTS}/lavagna.pdf`);
  await page.locator("summary", { hasText: "Esporta" }).click();

  // Shared link and presentation (Board v0.2): read-only page, one phase at a time with the arrows.
  await page.locator("summary", { hasText: "Condividi" }).click();
  await page.getByRole("button", { name: "Crea il link" }).click();
  const boardLink = await page.getByLabel("Link in sola lettura").inputValue();
  check(/#\/lavagna\/[\w-]{22}$/.test(boardLink), "link condiviso creato");
  // Without an account the link lives in this browser: open it in the same page, then come back.
  const editorUrl = page.url();
  await page.goto(boardLink);
  await page.getByRole("heading", { name: "Uscita dal basso" }).waitFor({ timeout: 5000 });
  check(
    (await page.locator("trama-board-player").isVisible()) && (await page.locator("trama-board-editor").count()) === 0,
    "il link apre la lavagna nel player, senza editor",
  );
  await page.getByRole("button", { name: "Presenta" }).click();
  await page.locator(".presentation trama-board-player").waitFor();
  const startedAt = await page.locator(".presentation trama-board-player").evaluate((p) => p.currentTime);
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => document.querySelector(".presentation trama-board-player").currentTime > 0, null, {
    timeout: 10_000,
  });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-presentation.png` });
  check(startedAt === 0, "la presentazione parte ferma sulla prima fase e → porta alla successiva");
  await page.getByRole("button", { name: "Esci dalla presentazione" }).click();
  check((await page.locator(".presentation").count()) === 0, "si esce dalla presentazione");
  await page.goto(editorUrl);
  await page.locator("summary", { hasText: "Condividi" }).click();
  await page.getByRole("button", { name: "Togli il link" }).click();
  await page.goto(boardLink);
  await page.getByText("Questo link non esiste").waitFor({ timeout: 5000 });
  check(true, "tolto il link, la pagina non mostra più la lavagna");
  await page.goto(editorUrl);
  await page.locator("trama-board-editor").waitFor();

  // Club theme and cards (STATO block B): a crest, the title card, a line-up and the banner in the video.
  const menu = page.locator(".export .tu-dropmenu-panel");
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
  await page.waitForSelector(".tu-save.is-saved", { timeout: 5000 });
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
  await page.waitForSelector(".tu-media-card");
  check(
    (await page.locator(".tu-media-card h2").allTextContents()).join() === "Uscita dal basso",
    "la lavagna è nell'elenco",
  );
  check(await page.getByText("2 fasi").isVisible(), "con le 2 fasi salvate");

  await page.reload();
  await page.waitForSelector(".tu-media-card");
  check(
    (await page.locator(".tu-media-card").count()) === 1,
    "dopo aver ricaricato la pagina la lavagna c'è ancora (IndexedDB)",
  );

  await page.getByRole("button", { name: "Altre azioni: Uscita dal basso" }).click();
  await page.getByRole("menuitem", { name: "Duplica" }).click();
  await page.waitForFunction(() => document.querySelectorAll(".tu-media-card").length === 2);
  check((await page.locator(".tu-media-card h2").allTextContents()).includes("Uscita dal basso (copia)"), "duplicata");

  await page.getByRole("button", { name: "+ Nuova cartella" }).click();
  await page.getByLabel("Nome della cartella").fill("Uscite");
  if (SHOTS) await page.locator("dialog[open]").screenshot({ path: `${SHOTS}/app-cartella.png` });
  await page.getByRole("button", { name: "Crea", exact: true }).click();
  await page.waitForSelector(".tu-nav-list button:has-text('Uscite')");
  check(await page.getByText("Nessuna lavagna qui").isVisible(), "nuova cartella vuota e selezionata");
  await page.getByRole("button", { name: "Tutte le lavagne" }).click();
  await pick(page.locator(".tu-media-card").first().getByLabel("Sposta in"), { label: "Uscite" });
  // Plan 2.0, T10: the folders in a column, a board dragged onto one moves there.
  await page
    .locator(".tu-media-card")
    .nth(1)
    .dragTo(page.locator(".tu-nav-list").getByRole("button", { name: "Uscite", exact: true }));
  await page.getByRole("button", { name: "Uscite", exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll(".tu-media-card").length === 2);
  check(true, "spostata nella cartella");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-home.png` });

  // Collection (playbook): the boards of the folder in title order, presented one after the other and in one PDF.
  await page.getByRole("button", { name: "Presenta la raccolta" }).click();
  const show = page.getByRole("dialog", { name: /Presenta/ });
  await show.getByText("1 di 2 · Uscita dal basso").waitFor({ timeout: 5000 });
  await page.keyboard.press("PageDown");
  await show.getByText("2 di 2 · Uscita dal basso (copia)").waitFor({ timeout: 5000 });
  check(
    await show.getByRole("button", { name: "Lavagna successiva ›" }).isDisabled(),
    "raccolta presentata in ordine di titolo, Pag↓ passa alla lavagna successiva",
  );
  await show.getByRole("button", { name: "‹ Lavagna precedente" }).click();
  await show.getByText("1 di 2 · Uscita dal basso").waitFor({ timeout: 5000 });
  await show.getByRole("button", { name: "Esci dalla presentazione" }).click();
  const [playbook] = await Promise.all([
    page.waitForEvent("download", { timeout: 30_000 }),
    page.getByRole("button", { name: "PDF della raccolta" }).click(),
  ]);
  if (SHOTS) await playbook.saveAs(`${SHOTS}/raccolta.pdf`);
  const playbookPdf = (await import("node:fs")).readFileSync(await playbook.path(), "latin1");
  const playbookPages = (playbookPdf.match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  check(
    playbook.suggestedFilename() === "uscite.pdf" && playbookPages === 1 + 2 + 2,
    `PDF della raccolta: copertina con indice e le due lavagne (${playbook.suggestedFilename()}, ${playbookPages} pagine)`,
  );

  await page.getByRole("button", { name: "Tutte le lavagne" }).click();
  await page
    .locator(".tu-media-card")
    .first()
    .getByRole("button", { name: /^Altre azioni/ })
    .click();
  await page.getByRole("menuitem", { name: "Elimina" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Elimina" }).click();
  await page.waitForFunction(() => document.querySelectorAll(".tu-media-card").length === 1);
  check(true, "eliminata dopo la conferma");

  // The site's library (S7): `#/esercizio/<slug>` needs the account; without one the page says so and goes back.
  await page.goto(`http://localhost:${PORT}/#/esercizio/rondo-4-contro-2`);
  check(
    await page
      .getByText("La libreria pubblica si apre con l'account")
      .waitFor({ timeout: 5000 })
      .then(
        () => true,
        () => false,
      ),
    "esercizio della libreria senza account: lo spiega",
  );
  await page.getByRole("button", { name: /Alle mie lavagne/ }).click();
  await page.waitForFunction(() => location.hash === "#/");

  // ── The suite: Squadra (team, squad, calendar, attendance), in memory without an account ──
  // The active team is at the top of the rail (plan 2.0, T4): without one it offers to create it.
  await page
    .getByRole("navigation", { name: "Prodotti della suite" })
    .getByRole("link", { name: /^Crea la squadra/ })
    .click();
  await page.getByRole("heading", { name: "Crea la tua squadra" }).waitFor({ timeout: 5000 });
  check(true, "dalla colonna si va alla squadra, che chiede di crearla");
  await page.getByLabel("Nome della squadra").fill("Juniores U19");
  await page.getByRole("button", { name: "Crea la squadra" }).click();
  await page.locator(".tu-eyebrow", { hasText: "Juniores U19" }).waitFor({ timeout: 5000 });
  check((await page.getByText("Nessun giocatore in rosa").count()) === 1, "squadra creata, rosa vuota");
  for (const [surname, number, position] of [
    ["Giocatore Uno", "9", "Attaccante centrale"],
    ["Giocatore Due", "4", "Difensore"],
  ]) {
    await page.getByRole("button", { name: "Aggiungi giocatore" }).click();
    await page.getByLabel("Cognome").fill(surname);
    await page.getByLabel("N.", { exact: true }).fill(number);
    await pick(page.getByRole("combobox", { name: /^Ruolo(?! alternativo)/ }), position);
    await page.getByRole("button", { name: "Salva", exact: true }).click();
    await page.getByRole("link", { name: surname, exact: true }).waitFor({ timeout: 5000 });
  }
  check(
    (await page.locator("table.tu-table tbody tr td:nth-child(2)").allTextContents()).join() ===
      "Giocatore Due,Giocatore Uno",
    "rosa in ordine di numero di maglia",
  );
  await page.getByRole("button", { name: "Aggiungi giocatore" }).click();
  await page.getByLabel("Cognome").fill("Giocatore Tre");
  await page.getByLabel("Anno di nascita").fill("208");
  await page.getByRole("button", { name: "Salva", exact: true }).click();
  check(
    /Anno di nascita/.test(await page.getByRole("alert").textContent()),
    "anno di nascita sbagliato spiegato in italiano",
  );
  await page.getByRole("button", { name: "Annulla" }).click();

  await page.getByRole("tab", { name: "Calendario" }).click();
  await page.getByRole("button", { name: "Aggiungi evento" }).click();
  await page.getByRole("button", { name: "Salva", exact: true }).click();
  await page.locator(".tu-event").first().waitFor({ timeout: 5000 });
  check((await page.locator(".tu-event-title").first().textContent()) === "Allenamento", "allenamento in calendario");
  await page.locator(".tu-event-main").first().click();
  await page.getByRole("button", { name: "Tutti presenti" }).click();
  await page.getByLabel("RPE: Giocatore Uno").fill("7");
  await pick(page.getByLabel("Presenze: Giocatore Due"), "late");
  await page.getByRole("button", { name: "Salva presenze" }).click();
  await page.getByText("Presenze salvate").waitFor({ timeout: 5000 });
  check(await page.getByText("2 presenti su 2").isVisible(), "presenze e RPE salvati");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-calendario.png`, fullPage: true });
  // «Mese» (plan 2.0, T9): the month as a grid, the events of the day chosen under it.
  await page.locator(".tu-segment", { hasText: "Mese" }).click();
  const todayCell = page.locator(".tu-month-day.is-today");
  await todayCell.waitFor({ timeout: 5000 });
  check(
    (await todayCell.locator(".tu-month-item.is-training").count()) === 1,
    "vista mese: l'allenamento di oggi nel giorno",
  );
  check(
    (await page.locator(".tu-event-title").allTextContents()).join() === "Allenamento",
    "vista mese: gli eventi del giorno scelto",
  );
  await page.getByRole("button", { name: "Mese dopo" }).click();
  await page.getByText("Scegli un giorno per vederne gli eventi.").waitFor({ timeout: 5000 });
  check(true, "vista mese: si passa al mese dopo");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const monthExtra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(monthExtra <= 0, `vista mese usabile a 390 px, senza scorrere di lato (${monthExtra} px)`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/phone-calendario-mese.png`, fullPage: true });
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.locator(".tu-segment", { hasText: "Elenco" }).click();
  await page.locator(".tu-event").first().waitFor({ timeout: 5000 });
  // iCal import (core): the league's fixtures, imported twice without duplicates.
  const ics = Buffer.from(
    [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:g1@lega.example",
      "DTSTART;TZID=Europe/Rome:20301201T150000",
      "SUMMARY:Juniores U19 - Squadra Alfa",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:g2@lega.example",
      "DTSTART;TZID=Europe/Rome:20301208T110000",
      "SUMMARY:Squadra Beta - Juniores U19",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n"),
  );
  for (const round of [1, 2]) {
    await page
      .getByLabel("Importa da iCal (.ics)")
      .setInputFiles({ name: "campionato.ics", mimeType: "text/calendar", buffer: ics });
    await page.getByText(/Nel file: 2 partite/).waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: "Importa nel calendario" }).click();
    await page
      .getByText(round === 1 ? "Fatto: 2 eventi aggiunti." : "Fatto: 0 eventi aggiunti, 2 aggiornati.")
      .waitFor({ timeout: 5000 });
  }
  check(
    (await page.locator(".tu-event", { hasText: "Squadra Alfa" }).count()) === 1 &&
      (await page.locator(".tu-event", { hasText: "Squadra Beta" }).count()) === 1,
    "calendario iCal importato due volte senza doppioni, partite riconosciute",
  );

  // ── Modules from the rights (block 3). Free plan since 24/11: Board and Train without enabling, no Squad; the AI
  // of Train also on the free plan since 25/11 (credits of the plan and a cap in euro, held by the database) ──
  const nav = page.getByRole("navigation", { name: "Prodotti della suite" });
  check(
    (await nav.locator("a.tu-rail-item:not(.tu-rail-item--team) b").allTextContents()).join() === "Oggi,Train,Board" &&
      (await nav.getByRole("tab", { name: "Rosa" }).isVisible()) &&
      (await nav.getByRole("button", { name: /^Assistente/ }).count()) === 1,
    "il piano gratuito mostra subito Train e Board (Squad no), con la squadra di base e l'assistente di Train",
  );
  // An organisation with Board only: Train is not there.
  await page.evaluate(() =>
    localStorage.setItem("trama.memory.grants", JSON.stringify([{ module: "board", tier: "free" }])),
  );
  await page.reload();
  await nav.getByRole("link", { name: "Board" }).waitFor({ timeout: 5000 });
  check(
    (await nav.locator("a.tu-rail-item:not(.tu-rail-item--team) b").allTextContents()).join() === "Oggi,Board",
    "con la sola Board la colonna mostra la squadra, Oggi e Board, non Train",
  );
  await page.goto(`http://localhost:${PORT}/#/settimana`);
  await page.getByRole("heading", { name: "Sezione non attiva" }).waitFor({ timeout: 5000 });
  check(
    await page.getByText("Trama Train non è attivo").isVisible(),
    "l'indirizzo diretto di Train spiega che non è attivo",
  );
  await page.evaluate(() =>
    localStorage.setItem(
      "trama.memory.grants",
      JSON.stringify([
        { module: "board", tier: "free" },
        { module: "train", tier: "pro" },
        { module: "squad", tier: "pro" },
        { module: "match", tier: "pro" },
      ]),
    ),
  );
  await page.reload();
  await nav.getByRole("link", { name: "Train" }).waitFor({ timeout: 5000 });
  await nav.getByRole("link", { name: "Train" }).click();
  await page.getByRole("heading", { name: "Settimana" }).waitFor({ timeout: 5000 });
  check(true, "con il diritto su Train la sezione Settimana compare e si apre");
  // Week of Train (block 5): team, template week, a session, planned load.
  check(await page.getByText("Prima crea la squadra").isVisible(), "senza squadra la Settimana rimanda alla Squadra");
  await nav.getByRole("link", { name: /^Crea la squadra/ }).click();
  await page.getByLabel("Nome della squadra").fill("U19 Prova");
  await page.getByRole("button", { name: "Crea la squadra" }).click();
  await page.locator(".tu-eyebrow", { hasText: "U19 Prova" }).waitFor({ timeout: 5000 });
  await page.getByRole("button", { name: "Aggiungi giocatore" }).click();
  await page.getByLabel("Cognome").fill("Giocatore Tre");
  await page.getByRole("button", { name: "Salva", exact: true }).click();
  await page.getByRole("link", { name: "Giocatore Tre", exact: true }).waitFor({ timeout: 5000 });
  for (const [surname, position] of [
    ["Giocatore Quattro", "Difensore"],
    ["Giocatore Cinque", "Portiere"],
    ["Giocatore Sei", "Attaccante centrale"],
  ]) {
    await page.getByRole("button", { name: "Aggiungi giocatore" }).click();
    await page.getByLabel("Cognome").fill(surname);
    await pick(page.getByRole("combobox", { name: /^Ruolo(?! alternativo)/ }), position);
    await page.getByRole("button", { name: "Salva", exact: true }).click();
    await page.getByRole("link", { name: surname, exact: true }).waitFor({ timeout: 5000 });
  }
  await nav.getByRole("link", { name: "Train" }).click();
  await weekMenu("Settimana tipo");
  await page.getByRole("button", { name: "Crea le sedute" }).click();
  await page.locator(".tu-day-card").first().waitFor({ timeout: 5000 });
  const cards = await page.locator("button.tu-day-card").count();
  check(cards === 3, `settimana tipo con 3 sedute (${cards})`);
  check((await page.locator(".tu-chip").count()) >= 7, "ogni giorno ha il suo giorno MD");
  // The week as TrainMind (23/11): goal in view saved by itself, match day of the week with «sosta», sessions
  // relabelled when the match moves, «+ Seduta» with only the activation, opened to be built.
  const chipOf = (n) => page.locator(".tu-week-day").nth(n).locator(".tu-chip").textContent();
  await page.getByLabel("Obiettivo tattico della settimana").fill("Uscita contro il pressing a 2 punte");
  await page.getByLabel("Obiettivo tattico della settimana").blur();
  await page.getByRole("button", { name: "Settimana successiva" }).click();
  await page.getByRole("button", { name: "Settimana precedente" }).click();
  await page.waitForFunction(
    () => document.querySelector(".week-goal textarea")?.value === "Uscita contro il pressing a 2 punte",
    null,
    { timeout: 5000 },
  );
  check(true, "obiettivo della settimana in vista, salvato da solo");
  await weekMenu("Partita della settimana");
  await pick(page.getByLabel("Giorno della partita"), { label: "sabato" });
  await page.waitForFunction(
    () => document.querySelectorAll(".tu-week-day")[5]?.querySelector(".tu-chip")?.textContent === "MD",
    null,
    { timeout: 5000 },
  );
  check(
    (await chipOf(4)) === "MD-1" &&
      (await page.getByText(/ancora la MD di prima/).count()) === 0 &&
      (await page.locator(".tu-week-day").nth(5).getByText("Non ancora in calendario").count()) === 1,
    "partita spostata a sabato in questa settimana: giorni e sedute rietichettati, scheda della partita",
  );
  await pick(page.getByLabel("Giorno della partita"), { label: "Nessuna (sosta)" });
  await page.waitForFunction(
    () => ![...document.querySelectorAll(".tu-week-day .tu-chip")].some((c) => c.textContent === "MD"),
    null,
    { timeout: 5000 },
  );
  check(true, "settimana di sosta: nessun giorno partita");
  await pick(page.getByLabel("Giorno della partita"), { index: 0 });
  await page.waitForFunction(
    () => document.querySelectorAll(".tu-week-day")[6]?.querySelector(".tu-chip")?.textContent === "MD",
    null,
    { timeout: 5000 },
  );
  await page.keyboard.press("Escape");
  const freeDay = page.locator(".tu-week-day", { has: page.getByRole("button", { name: /Aggiungi seduta/ }) }).first();
  await freeDay.getByRole("button", { name: /Aggiungi seduta/ }).click();
  await page.locator("ol.exercise-list li").first().waitFor({ timeout: 5000 });
  check(
    (await page.locator("ol.exercise-list li").count()) === 1 &&
      /Attivazione/.test(await page.locator("ol.exercise-list li").first().textContent()) &&
      (await page.locator("button.tu-day-card").count()) === 4,
    "«+ Seduta» crea la seduta con la sola attivazione e la apre",
  );
  check(
    (await page.getByRole("tab", { name: "Modifica", selected: true }).count()) === 1,
    "la seduta nuova si apre su «Modifica», come in TrainMind",
  );
  // Never saved: «Annulla» takes it away (TrainMind keeps a draft until «Salva»).
  await page.getByRole("button", { name: "Annulla", exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll("button.tu-day-card").length === 3, null, {
    timeout: 5000,
  });
  check(true, "«Annulla» su una seduta nuova mai salvata la toglie");
  await page.locator(".tu-sheet").waitFor({ state: "detached", timeout: 5000 });
  await page.locator("button.tu-day-card").first().click();
  check(
    (await page.locator("ol.exercise-list li").count()) >= 3,
    "la seduta ha i suoi esercizi (attivazione, centrali, partita finale)",
  );
  check(
    /[1-9]\d* UA/.test(await page.locator(".load-legend").textContent()),
    "carico previsto della settimana calcolato",
  );
  // Attendance and RPE inside the session (one place for the player, 22/11): the same data as the calendar.
  // At the top of the session, open from the session's day on (a future session: opened by hand).
  // As TrainMind: attendance and RPE are in «Dopo la seduta».
  await page.getByRole("tab", { name: "Dopo la seduta" }).click();
  const sessionAttendance = page.locator("section[aria-label='Presenze']");
  check(
    (await sessionAttendance.getByText("Disponibili già segnati presenti").count()) === 1,
    "presenze già compilate con i disponibili, come in TrainMind",
  );
  // Plan 2.0, T6: the attendance of the whole squad in seconds, whatever its size («Tutti presenti», then save).
  const attendanceStart = Date.now();
  await sessionAttendance.getByRole("button", { name: "Tutti presenti" }).click();
  await sessionAttendance.getByRole("button", { name: "Salva presenze" }).click();
  await sessionAttendance.getByText("Presenze salvate").waitFor({ timeout: 5000 });
  const attendanceSeconds = (Date.now() - attendanceStart) / 1000;
  const attendanceRows = await sessionAttendance.getByLabel(/^RPE: /).count();
  check(
    attendanceSeconds < 30,
    `presenze di tutta la rosa (${attendanceRows} giocatori) in ${attendanceSeconds.toFixed(1)} s, con due tocchi`,
  );
  await sessionAttendance.getByLabel("RPE: Giocatore Tre").fill("6");
  await sessionAttendance.getByLabel("RPE di squadra").fill("5");
  await sessionAttendance.getByRole("button", { name: "Salva presenze" }).click();
  await sessionAttendance.getByText("Presenze salvate").waitFor({ timeout: 5000 });
  check(
    (await sessionAttendance.getByLabel("RPE: Giocatore Tre").inputValue()) === "6" &&
      (await sessionAttendance.getByLabel("RPE: Giocatore Quattro").inputValue()) === "5",
    "l'RPE di squadra va a chi non ha il suo, quello del singolo resta",
  );
  // Back to Tre's RPE only: the checks further on count the RPEs given in the field.
  for (const input of await sessionAttendance.getByLabel(/^RPE: /).all())
    if ((await input.getAttribute("aria-label")) !== "RPE: Giocatore Tre") await input.fill("");
  await sessionAttendance.getByRole("button", { name: "Salva presenze" }).click();
  await sessionAttendance.getByText("Presenze salvate").waitFor({ timeout: 5000 });
  check(true, "presenze e RPE segnati dentro la seduta di Train");
  // As TrainMind's «Dopo la seduta»: saved as «Svolta», its exercises go in the library and the week shows it.
  const sheet = page.locator(".tu-sheet");
  await pick(sheet.getByRole("combobox", { name: /^Stato/ }), { label: "Svolta" });
  await sheet.getByRole("button", { name: "Salva", exact: true }).click();
  await page.locator(".tu-toast", { hasText: /Seduta salvata, \d+ esercizi in libreria\./ }).waitFor({ timeout: 5000 });
  await page.locator("button.tu-day-card .badge", { hasText: "Svolta" }).first().waitFor({ timeout: 5000 });
  check(true, "seduta salvata come «Svolta»: esercizi in libreria e «Svolta» nella settimana");
  // «Modifica» works on a copy: «Annulla» drops the changes.
  await sheet.getByRole("tab", { name: "Modifica" }).click();
  const titleBefore = await sheet.getByRole("textbox", { name: /^Titolo/ }).inputValue();
  await sheet.getByRole("textbox", { name: /^Titolo/ }).fill("Titolo provvisorio");
  check(
    (await sheet.getByRole("tab", { name: "Modifica •" }).count()) === 1,
    "con modifiche non salvate la scheda «Modifica» lo segnala",
  );
  await sheet.getByRole("button", { name: "Annulla", exact: true }).click();
  await sheet.getByRole("tab", { name: "Scheda", selected: true }).waitFor({ timeout: 5000 });
  check(
    !(await sheet.locator("h2").first().textContent()).includes("Titolo provvisorio") &&
      (await sheet.locator("h2").first().textContent()).includes(titleBefore),
    "«Annulla» in «Modifica» lascia la seduta com'era",
  );
  // C2: two devices on the same session. Another device saves while «Modifica» holds changes here: «Salva» asks
  // «Ricarica» or «Tieni la mia», never overwrites in silence. The other device is simulated through the core in
  // memory (the walk-through has no account backend).
  const eventId = await sheet.getAttribute("data-event");
  const saveElsewhere = (focus) =>
    page.evaluate(
      async ([id, f]) => {
        const c = window.tramaTestCore;
        const [s] = await c.listSessions([id]);
        await c.saveSession(id, { md: s.md, plannedRpe: s.plannedRpe, focus: f, doc: s.doc }, s.version);
      },
      [eventId, focus],
    );
  const storedFocus = () =>
    page.evaluate(async (id) => (await window.tramaTestCore.listSessions([id]))[0].focus, eventId);
  const focusBox = sheet.getByRole("textbox", { name: "Obiettivo", exact: true });
  const conflict = page.getByRole("alertdialog", { name: "Modificato da un altro dispositivo" });
  await sheet.getByRole("tab", { name: "Modifica" }).click();
  await focusBox.fill("Obiettivo da questo dispositivo");
  await saveElsewhere("Obiettivo dall'altro dispositivo");
  await sheet.getByRole("button", { name: "Salva", exact: true }).click();
  await conflict.waitFor({ timeout: 5000 });
  check(
    (await storedFocus()) === "Obiettivo dall'altro dispositivo",
    "seduta salvata da un altro dispositivo: «Salva» apre la finestra e non sovrascrive",
  );
  await conflict.getByRole("button", { name: "Ricarica" }).click();
  await sheet.getByRole("tab", { name: "Scheda", selected: true }).waitFor({ timeout: 5000 });
  await sheet.getByRole("tab", { name: "Modifica" }).click();
  check(
    (await focusBox.inputValue()) === "Obiettivo dall'altro dispositivo",
    "«Ricarica» mostra la seduta salvata dall'altro dispositivo",
  );
  await focusBox.fill("Obiettivo da questo dispositivo");
  await saveElsewhere("Secondo salvataggio altrove");
  await sheet.getByRole("button", { name: "Salva", exact: true }).click();
  await conflict.getByRole("button", { name: "Tieni la mia" }).click();
  await sheet.locator(".tu-save", { hasText: "Salvato alle" }).waitFor({ timeout: 5000 });
  check(
    (await storedFocus()) === "Obiettivo da questo dispositivo",
    "«Tieni la mia» salva sopra l'altra versione, scegliendolo",
  );
  // Readiness (F3): nothing without consent; the coach records it and enters wellness with a note.
  // The session is a sheet over the right side of the page: the ✕ in its header is always on screen (22/11), and
  // Esc closes it too, giving the week back.
  check(
    await page.locator(".tu-sheet").getByRole("button", { name: "Chiudi" }).isVisible(),
    "la seduta aperta ha sempre il pulsante per chiuderla",
  );
  await page.keyboard.press("Escape");
  await page.locator(".tu-sheet").waitFor({ state: "detached", timeout: 5000 });
  const ready = page.locator("li.tu-row", { hasText: "Giocatore Tre" });
  check((await ready.textContent()).includes("Nessun consenso"), "senza consenso la prontezza è grigia e lo dice");
  // E3: one action for the missing consents; each player ticked on its own (only Tre here).
  await page.getByRole("button", { name: /^Registra (il consenso mancante|i \d+ consensi mancanti)$/ }).click();
  const consents = page.getByRole("dialog", { name: "Consensi per il benessere" });
  for (const box of await consents.getByRole("checkbox").all())
    if (!(await box.evaluate((el) => el.parentElement.textContent.includes("Giocatore Tre")))) await box.uncheck();
  await consents.getByRole("button", { name: "Registra 1 consenso" }).click();
  await ready.getByRole("button", { name: "Benessere" }).waitFor({ timeout: 5000 });
  await ready.getByRole("button", { name: "Benessere" }).click();
  await pick(page.getByLabel("Dolori muscolari"), "6");
  await page.getByLabel("Nota sullo stato fisico (facoltativa)").fill("Fastidio al polpaccio");
  await page.getByRole("button", { name: "Salva", exact: true }).click();
  await ready.getByText("Fastidio al polpaccio").waitFor({ timeout: 5000 });
  const txt = await ready.textContent();
  check(
    txt.includes("Oggi 15/28") && txt.includes("Una sola compilazione"),
    "benessere inserito dal mister: indice e motivo del grigio (servono 7 compilazioni)",
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-settimana.png`, fullPage: true });
  // Session (block 6): exercise from the library, drawing, saved in the org library, teams, print page.
  await page.locator("button.tu-day-card").first().click();
  // «Modifica» works on a copy: the changes are stored with «Salva» (TrainMind).
  await page.getByRole("tab", { name: "Modifica" }).click();
  const before = await page.locator("li.exercise-row").count();
  await page.getByRole("button", { name: "+ Aggiungi esercizio" }).click();
  await page.getByLabel("Cerca").fill("rondo");
  // From the base library (the session saved as held has already put its own exercises in the club's).
  await page.locator(".library-item").filter({ hasNotText: "della società" }).first().click();
  await page.waitForFunction((n) => document.querySelectorAll("li.exercise-row").length === n + 1, before);
  check(true, "esercizio aggiunto dalla libreria base");
  await page.locator("li.exercise-row").last().getByRole("button", { name: "Modifica" }).click();
  await page.getByRole("button", { name: /^(Modifica il disegno|Disegna)$/ }).click();
  await page.locator("dialog.full trama-board-editor").waitFor({ timeout: 5000 });
  await page.getByRole("button", { name: "Usa questo disegno" }).click();
  check(await page.locator("dialog.wide .drawing svg").isVisible(), "il disegno dell'esercizio si fa con la lavagna");
  await page.getByRole("button", { name: "Salva in libreria" }).click();
  await page.getByText("Salvato nella libreria della società.").waitFor({ timeout: 5000 });
  await page.getByRole("button", { name: "Applica" }).click();
  await page.getByRole("button", { name: "+ Aggiungi esercizio" }).click();
  check(
    (await page.locator(".library-item", { hasText: "della società" }).count()) >= 1,
    "l'esercizio salvato compare nella libreria della società",
  );
  await page.locator("dialog.wide").getByRole("button", { name: "Chiudi" }).click();
  // TrainMind's «Sostituisci… dalla libreria»: another exercise in the same place, same minutes and phase.
  const second = page.locator("li.exercise-row").nth(1);
  const secondText = await second.textContent();
  const secondMinutes = secondText.match(/(\d+)′/)?.[1];
  await second.getByRole("button", { name: /dalla libreria$/ }).click();
  await page.getByLabel("Cerca").fill("possesso");
  await page.locator(".library-item").first().click();
  await page.waitForFunction((old) => document.querySelectorAll("li.exercise-row")[1]?.textContent !== old, secondText);
  check(
    (await page.locator("li.exercise-row").count()) === before + 1 &&
      (await page.locator("li.exercise-row").nth(1).textContent()).includes(`${secondMinutes}′`),
    "«Sostituisci dalla libreria»: stesso posto e stessi minuti",
  );
  await page.locator(".edit-actions").getByRole("button", { name: "Salva", exact: true }).click();
  await page.getByRole("tab", { name: "Scheda", selected: true }).waitFor({ timeout: 5000 });
  check(
    (await page.locator(".sheet-exercises .badge", { hasText: "m²/giocatore" }).count()) >= 1,
    "nella scheda lo spazio per giocatore, come in TrainMind",
  );
  check(
    (await page.locator(".sheet-exercises li").count()) === before + 1 &&
      (await page.locator(".sheet-exercises .exercise-details").count()) === before + 1,
    "«Salva» in «Modifica»: la scheda mostra gli esercizi con disegno e testi",
  );
  // The teams of the day are in the sheet, as TrainMind's «Squadre della seduta».
  await page.getByRole("button", { name: "Proponi le squadre" }).click();
  await page.locator(".team-box").first().waitFor({ timeout: 5000 });
  check((await page.locator(".team-box").count()) === 2, "squadre della seduta proposte tra i giocatori disponibili");
  // As in TrainMind the teams can be changed by hand: a player moved to the other team; each side shows its roles.
  const inFirst = await page.locator(".team-box").first().locator("li").count();
  await pick(page.locator(".team-box").first().locator("select").first(), { label: "Blu · A" });
  await page.waitForFunction(
    (n) => document.querySelectorAll(".team-box")[0]?.querySelectorAll("li").length === n - 1,
    inFirst,
  );
  check(
    /\d+ (difensor|centrocampist|attaccant)[ei]/.test(await page.locator(".teams").textContent()),
    "un giocatore spostato a mano nell'altra squadra, con ruoli contati per lato",
  );
  // As TrainMind: each exercise says how the teams of the day play it (session/3).
  check(
    (await page.locator(".sheet-teams", { hasText: /Rossi contro Blu|Campo 1: Rossi A – Blu A/ }).count()) >= 1,
    "negli esercizi la divisione delle squadre del giorno («Rossi contro Blu», «Campo 1: Rossi A – Blu A»)",
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-seduta.png`, fullPage: true });
  if (SHOTS) await page.locator(".teams").screenshot({ path: `${SHOTS}/app-squadre-seduta.png` });
  // Plan 2.0, T6: the session on its own page (#/settimana/seduta/<id>), and back to the week with it open.
  const sessionTitle = (await page.locator(".tu-sheet h2").first().textContent())
    .replace(/^\s*MD[+-]?\d?\s*/, "")
    .replace(/Svolta$/, "")
    .trim();
  await page.getByRole("link", { name: "Apri a pagina intera" }).click();
  await page.waitForFunction(() => /^#\/settimana\/seduta\/[\w-]+$/.test(location.hash));
  await page.getByRole("heading", { level: 1, name: sessionTitle }).waitFor({ timeout: 5000 });
  check(
    (await page.locator("ol.exercise-list li").count()) === before + 1 &&
      (await page.locator(".team-box").count()) === 2,
    "la seduta a pagina intera ha esercizi e squadre come il pannello",
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-seduta-pagina.png`, fullPage: true });
  await page.getByRole("link", { name: "Torna alla settimana" }).click();
  await page.locator(".tu-sheet").waitFor({ timeout: 5000 });
  check(true, "dalla pagina della seduta si torna alla settimana con la seduta aperta");
  await page.getByRole("link", { name: "Stampa" }).click();
  await page.locator(".print-exercise").first().waitFor({ timeout: 5000 });
  check(
    (await page.locator(".print-exercise").count()) === before + 1 &&
      (await page.locator(".print-drawing svg").count()) >= 1 &&
      (await page.locator(".print-teams .team-box").count()) === 2,
    "pagina di stampa con esercizi, disegni e squadre",
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-stampa.png`, fullPage: true });
  // Parity with TrainMind: the session as a downloadable PDF, full and for the pitch.
  for (const [label, suffix] of [
    ["Scarica il PDF", ""],
    ["PDF da campo", " campo"],
  ]) {
    const [pdf] = await Promise.all([
      page.waitForEvent("download", { timeout: 30_000 }),
      page.getByRole("button", { name: label }).click(),
    ]);
    const file = await pdf.path();
    const head = (await import("node:fs")).readFileSync(file).subarray(0, 4).toString();
    check(
      head === "%PDF" && new RegExp(`^Seduta \\d{2}-\\d{2}-\\d{4}.*${suffix}\\.pdf$`).test(pdf.suggestedFilename()),
      `PDF della seduta scaricato: ${pdf.suggestedFilename()}`,
    );
    if (SHOTS) await pdf.saveAs(`${SHOTS}/${pdf.suggestedFilename()}`);
  }
  await page.getByRole("link", { name: "← Settimana" }).click();
  await page.getByRole("heading", { name: "Settimana", exact: true }).waitFor({ timeout: 5000 });
  // Train F1: game model, season with cycles, highlighted principle and its coverage.
  await page.getByRole("tab", { name: "Metodo e modello" }).click();
  await page.getByRole("button", { name: "Parti dal modello di base" }).click();
  await page.locator(".principle").first().waitFor({ timeout: 5000 });
  check((await page.locator(".principle").count()) >= 10, "modello di gioco di base con i principi per fase");
  // Plan 2.0, T7: no fields always open; «+ Sotto-principio» asks the name in a dialog.
  await page
    .getByRole("button", { name: /^Nuovo sotto-principio di / })
    .first()
    .click();
  await page.getByLabel("Nuovo sotto-principio", { exact: true }).fill("Terzo uomo");
  await page.getByLabel("Nuovo sotto-principio", { exact: true }).press("Enter");
  await page.locator(".subs .principle").first().waitFor({ timeout: 5000 });
  check(true, "sotto-principio aggiunto");
  await page.getByRole("tab", { name: "Stagione" }).click();
  await page.getByRole("button", { name: "Crea la stagione" }).click();
  await page.locator(".tu-season-cycle").first().waitFor({ timeout: 10000 });
  check((await page.locator(".tu-season-cycle").count()) >= 12, "stagione divisa in cicli da 4 settimane");
  check(await page.locator(".tu-season-cycle.is-now").isVisible(), "il ciclo di oggi è segnato");
  // The cycle is read only; «Modifica il ciclo» opens a side panel that saves by itself (plan 2.0, T7).
  await page.getByRole("button", { name: "Modifica il ciclo" }).click();
  await page.getByLabel("Riaggressione", { exact: true }).check();
  await page.locator(".tu-toast", { hasText: "Ciclo salvato." }).first().waitFor({ timeout: 5000 });
  await page.keyboard.press("Escape");
  const cov = page.locator("ul.tu-shares li.is-highlighted", { hasText: "Riaggressione" });
  await cov.waitFor({ timeout: 5000 });
  check(
    /[1-9]\d*′/.test(await cov.locator(".tu-shares-value").textContent()),
    "copertura: minuti sul principio in evidenza dalle sedute",
  );
  // Match → Train: the summary of an analysed match (as Trama Match sends it) shows what to train.
  await page.getByLabel("Carica il riepilogo di una partita (.json di Trama Match)").setInputFiles({
    name: "riepilogo.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        schema: "match-analysis/1",
        opponent: "Avversaria Video",
        played_on: "2026-11-14",
        analyzed_minutes: 90,
        score_for: 1,
        score_against: 3,
        findings: [
          { principle: "Riaggressione", outcome: "negative", clip_count: 6 },
          { principle: "Riaggressione", outcome: "positive", clip_count: 1 },
          { principle: "Principio che non c'è", outcome: "negative", clip_count: 2 },
        ],
      }),
    ),
  });
  const seenRow = page.locator("tr.is-warn", { hasText: "Riaggressione" });
  await seenRow.waitFor({ timeout: 5000 });
  check(
    (await seenRow.textContent()).includes("da allenare") &&
      (await page.locator(".notice", { hasText: "Principi non trovati" }).textContent()).includes(
        "Principio che non c'è",
      ),
    "riepilogo di Trama Match caricato: Riaggressione «da allenare», principio sconosciuto segnalato",
  );
  await seenRow.getByRole("button", { name: "Riaggressione" }).click();
  check(
    await page.locator("svg.tu-pairs--clips rect.tu-pairs-first").first().isVisible(),
    "andamento del principio partita per partita",
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-visti-in-partita.png`, fullPage: true });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-stagione.png`, fullPage: true });
  // Season template (trama-season/1): exported and imported again (no room left: no cycle added, principles reused).
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Esporta il modello di stagione" }).click(),
  ]);
  const tplPath = await dl.path();
  const tpl = JSON.parse(readFileSync(tplPath, "utf8"));
  check(
    tpl.schema === "trama-season/1" && tpl.cycles.length >= 12 && !JSON.stringify(tpl).includes("Giocatore"),
    "modello di stagione esportato senza date né giocatori",
  );
  const cyclesBefore = await page.locator(".tu-season-cycle").count();
  await page.getByLabel("Importa un modello").setInputFiles(tplPath);
  await page.getByText(/Modello importato/).waitFor({ timeout: 5000 });
  check(
    (await page.locator(".tu-season-cycle").count()) === cyclesBefore,
    "modello importato: i cicli che non stanno nella stagione non si aggiungono",
  );
  await page.getByRole("tab", { name: "Settimana" }).click();
  await page.locator(".cycle-line").waitFor({ timeout: 5000 });
  check(
    (await page.locator(".cycle-line").textContent()).includes("Riaggressione"),
    "la settimana mostra il ciclo e i suoi principi",
  );
  // Train F2: tags in the library and suggested exercises in the session.
  await page.getByRole("tab", { name: "Libreria" }).click();
  // As TrainMind: the base exercises beside the club's, with a filter by origin.
  await pick(page.getByRole("combobox", { name: "Esercizi" }), "base");
  await page
    .locator(".library-card", { has: page.getByRole("button", { name: "Aggiungi ai miei" }) })
    .first()
    .waitFor({ timeout: 5000 });
  check(
    (await page.getByRole("button", { name: "Aggiungi ai miei" }).count()) >= 10 &&
      (await page.locator(".library-card").count()) ===
        (await page.getByRole("button", { name: "Aggiungi ai miei" }).count()),
    "in libreria gli esercizi base accanto ai propri, con il filtro «Base»",
  );
  await pick(page.getByRole("combobox", { name: "Esercizi" }), "all");
  await page.getByRole("button", { name: "Copia in libreria gli esercizi base" }).click();
  const rondo = page.locator(".library-card", { hasText: "Rondo 5c2 a due tocchi" });
  await rondo.waitFor({ timeout: 10000 });
  check((await page.locator(".library-card").count()) >= 30, "esercizi base copiati nella libreria della società");
  check((await page.locator(".library-card .library-thumb svg").count()) >= 20, "libreria a griglia con i disegni");
  await page.getByLabel("Cerca nella libreria").fill("rondo");
  check(
    (await page.locator(".library-card").count()) >= 1 &&
      (await page.locator(".library-card").count()) < 30 &&
      (await page.locator(".library-card").allTextContents()).every((x) => /rondo/i.test(x)),
    "la ricerca filtra la griglia",
  );
  await page.getByLabel("Cerca nella libreria").fill("");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-libreria.png` });
  await rondo.getByRole("button", { name: "Etichette" }).click();
  await pick(page.getByLabel("Obiettivo"), "tactical");
  await page.getByLabel("MD+2").check();
  await page.locator("dialog.wide").getByLabel("Riaggressione", { exact: true }).check();
  await page.getByRole("button", { name: "Salva le etichette" }).click();
  await rondo.getByText("Riaggressione").waitFor({ timeout: 5000 });
  check(true, "etichette salvate e mostrate in libreria");
  // A new exercise and its changes straight from the library (TrainMind's «Esercizi»), with «Crea con l'assistente».
  await page.getByRole("button", { name: "+ Nuovo esercizio" }).click();
  await page.locator("dialog[open]").getByRole("textbox", { name: /^Nome/ }).fill("Uscita a tre di prova");
  // Each progression step has its own drawing, as in TrainMind.
  await page.locator("dialog[open]").getByRole("button", { name: "+ Aggiungi uno step" }).click();
  await page.locator("dialog[open]").getByRole("button", { name: "Disegna il passo 1" }).click();
  await page.locator("dialog.full trama-board-editor").waitFor({ timeout: 5000 });
  await page.getByRole("button", { name: "Usa questo disegno" }).click();
  await page
    .locator("dialog[open]")
    .getByRole("button", { name: "Modifica il disegno del passo 1" })
    .waitFor({ timeout: 5000 });
  check(true, "disegno del passo di progressione fatto con la lavagna");
  await page.locator("dialog[open]").getByRole("button", { name: "Salva", exact: true }).click();
  const newCard = page.locator(".library-card", { hasText: "Uscita a tre di prova" });
  await newCard.waitFor({ timeout: 5000 });
  check(true, "nuovo esercizio creato dalla libreria");
  await newCard.getByRole("button", { name: "Modifica" }).click();
  await page.locator("dialog[open]").getByRole("textbox", { name: /^Nome/ }).fill("Uscita a tre rivista");
  await page.locator("dialog[open]").getByRole("button", { name: "Salva", exact: true }).click();
  await page.locator(".library-card", { hasText: "Uscita a tre rivista" }).waitFor({ timeout: 5000 });
  check(
    (await page.locator(".library-card", { hasText: "Uscita a tre di prova" }).count()) === 0,
    "esercizio modificato dalla libreria, senza doppioni",
  );
  const libraryAi = (route) =>
    route.fulfill({
      json: {
        exercise: {
          libraryId: null,
          drawing: null,
          name: "Esercizio singolo AI",
          phase: "centrale",
          minutes: 12,
          space: "20x20",
          players: "4c2",
          description: "Rondo con transizione",
          coaching: "Coaching",
          principle: "Riaggressione",
          constraints: "",
          setup: "",
          conditional: "",
          system: "",
          steps: [],
        },
      },
    });
  await page.route("**/api/ai", libraryAi);
  await page.getByRole("textbox", { name: "Crea con l'assistente" }).fill("rondo 4c2 con transizione");
  await page.locator("form.ai-tools").getByRole("button", { name: "Crea con l'assistente" }).click();
  await page.locator("dialog[open]").getByRole("button", { name: "Salva", exact: true }).click();
  await page.locator(".library-card", { hasText: "Esercizio singolo AI" }).waitFor({ timeout: 5000 });
  check(true, "esercizio creato con l'assistente e salvato in libreria");
  await page.unroute("**/api/ai", libraryAi);
  await page.getByRole("tab", { name: "Settimana" }).click();
  await page.locator("button.tu-day-card").first().click();
  await page.getByRole("tab", { name: "Modifica" }).click();
  await page.getByRole("button", { name: "+ Aggiungi esercizio" }).click();
  const sug = page.locator(".suggested li", { hasText: "Rondo 5c2 a due tocchi" });
  await sug.waitFor({ timeout: 5000 });
  const why = await sug.textContent();
  check(
    why.includes("in evidenza nel ciclo: Riaggressione") && why.includes("adatto al giorno MD"),
    "«Suggeriti» con i motivi: principio del ciclo e giorno MD",
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-suggeriti.png` });
  await page.locator("dialog.wide").getByRole("button", { name: "Chiudi" }).click();
  // Train F10: a week with two matches (Saturday – Wednesday – Saturday) is compressed and relabelled.
  const iso = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const monday = new Date();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + 14);
  const at = (n) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + n);
    return iso(d);
  };
  await nav.getByRole("link", { name: /^Squad$/ }).click();
  await nav.getByRole("tab", { name: "Rosa" }).click();
  await page.getByRole("tab", { name: "Calendario" }).click();
  for (const day of [at(-2), at(2), at(5)]) {
    await page.getByRole("button", { name: "Aggiungi evento" }).click();
    await page.getByRole("radio", { name: "Partita" }).check();
    await page.getByLabel("Data").fill(dmy(day));
    await page.getByLabel("Avversario").fill(`Avversaria ${day}`);
    // TimeField: hh:mm on 24 hours whatever the browser's language, short forms completed.
    if (day === at(5)) await page.getByLabel("Ora", { exact: true }).fill("2045");
    if (SHOTS && day === at(5)) await page.locator("dialog[open]").screenshot({ path: `${SHOTS}/app-evento.png` });
    await page.getByRole("button", { name: "Salva", exact: true }).click();
    await page.getByText(`Avversaria ${day}`).first().waitFor({ timeout: 5000 });
  }
  check(
    (
      await page
        .locator("li", { hasText: `Avversaria ${at(5)}` })
        .first()
        .textContent()
    ).includes("20:45"),
    "l'ora scritta «2045» diventa 20:45 (24 ore, non il formato del browser)",
  );
  await nav.getByRole("link", { name: "Train" }).click();
  await page.getByRole("button", { name: "Settimana successiva" }).click();
  await page.getByRole("button", { name: "Settimana successiva" }).click();
  await page.getByText("Settimana compressa").waitFor({ timeout: 5000 });
  // Changing week slides the days: wait for the outgoing week to leave before reading the new one.
  await page.waitForFunction(() => document.querySelectorAll(".tu-week").length === 1);
  const chips = await page.locator(".tu-week-day-head .tu-chip").allTextContents();
  check(chips.join(" ") === "MD+2 MD-1 MD MD+1 MD-1 MD MD+1", `settimana compressa rietichettata (${chips.join(" ")})`);
  await weekMenu("Settimana tipo");
  await page.getByRole("button", { name: "Crea le sedute" }).click();
  await page.locator("button.tu-day-card").first().waitFor({ timeout: 5000 });
  const titles = await page.locator("button.tu-day-card b").allTextContents();
  check(
    titles.length > 0 && titles.every((x) => !/Durata|Tensione/.test(x)),
    `modello compresso senza giorni di carico alto (${titles.join(", ")})`,
  );
  await page.getByRole("button", { name: "Questa settimana" }).click();
  // Train F7: a recovery group with its own player and exercise; the main group keeps the others.
  await page.locator("button.tu-day-card").first().click();
  await page.getByRole("tab", { name: "Modifica" }).click();
  await pick(page.getByLabel("Gruppo", { exact: true }), "recovery");
  await page.getByRole("tab", { name: /^Recupero/ }).waitFor({ timeout: 5000 });
  await page.locator(".group-edit").getByLabel("Giocatore Tre").check();
  await page.getByRole("tab", { name: "Recupero 1" }).waitFor({ timeout: 5000 });
  check(
    await page.getByRole("tab", { name: "Principale 3" }).isVisible(),
    "gruppo di recupero: un giocatore, gli altri nel principale",
  );
  await page.getByRole("button", { name: "+ Aggiungi esercizio" }).click();
  await page.getByRole("button", { name: "+ Esercizio vuoto" }).click();
  await page.locator("li.exercise-row").first().waitFor({ timeout: 5000 });
  check((await page.locator("li.exercise-row").count()) === 1, "il gruppo ha i suoi esercizi");
  await page.getByRole("tab", { name: "Principale 3" }).click();
  check((await page.locator("li.exercise-row").count()) >= 5, "il principale tiene i suoi esercizi");
  await page.locator(".edit-actions").getByRole("button", { name: "Salva", exact: true }).click();
  await page.getByRole("tab", { name: "Scheda", selected: true }).waitFor({ timeout: 5000 });
  await page.getByRole("link", { name: "Stampa" }).click();
  await page.locator(".print-group-head", { hasText: "Recupero" }).waitFor({ timeout: 5000 });
  check(true, "la stampa divide la seduta per gruppi");
  await page.getByRole("link", { name: "← Settimana" }).click();
  await page.getByRole("heading", { name: "Settimana", exact: true }).waitFor({ timeout: 5000 });
  // Train F9, F4, F8: quick rating in the session, player summary, two evaluations compared, print page.
  await nav.getByRole("link", { name: "Train" }).click();
  await page.locator("button.tu-day-card").first().click();
  await page.getByRole("tab", { name: "Dopo la seduta" }).click();
  await page.getByRole("button", { name: "Giocatore Tre: Sopra" }).click();
  await page.waitForFunction(
    () => document.querySelector('button[aria-label="Giocatore Tre: Sopra"]')?.getAttribute("aria-pressed") === "true",
  );
  check(true, "voto rapido dato in seduta");
  // Parity with TrainMind: a guest for this session only, counted in the teams, not in the squad.
  await page.getByLabel("Nome dell'ospite").fill("Ospite Under");
  await pick(page.locator("form", { has: page.getByLabel("Nome dell'ospite") }).locator("select"), "Terzino destro");
  await page.getByRole("button", { name: "Aggiungi l'ospite" }).click();
  await page.locator("ul.guests li", { hasText: "Ospite Under" }).waitFor({ timeout: 5000 });
  check(
    (await page.getByRole("button", { name: "Ospite Under: Sopra" }).count()) === 0,
    "ospite aggiunto alla seduta (senza voto rapido: non è in rosa)",
  );
  // One card per player, from Squad › Rosa (22/11): data, availability, and Train's summary and evaluations.
  check(!(await nav.getByRole("tab", { name: "Giocatori" }).count()), "Train non ha più un elenco di giocatori suo");
  await nav.getByRole("link", { name: /^Squad$/ }).click();
  await nav.getByRole("tab", { name: "Rosa" }).click();
  const rowTre = page.locator("table.tu-table tr", { hasText: "Giocatore Tre" });
  // I7: the row's actions sit in one menu.
  await rowTre.getByRole("button", { name: "Altre azioni: Giocatore Tre" }).click();
  await page.getByRole("menuitem", { name: "Modifica" }).click();
  check(
    (await page.getByLabel("Cognome").inputValue()) === "Giocatore Tre",
    "dalla rosa «Modifica» apre i dati del giocatore",
  );
  await page.getByRole("button", { name: "Annulla" }).click();
  await rowTre.getByRole("link", { name: "Giocatore Tre", exact: true }).waitFor({ timeout: 5000 });
  await page.getByRole("link", { name: "Giocatore Tre", exact: true }).click();
  await page.getByRole("heading", { name: "Disponibilità" }).waitFor({ timeout: 5000 });
  await pick(page.getByLabel("Stato"), "injured");
  await page.getByLabel("Rientro previsto (facoltativo)").fill(dmy(at(10)));
  await page.getByLabel("Nota").fill("caviglia");
  await page.getByRole("button", { name: "Segna" }).click();
  await page.locator(".player-head .tu-status", { hasText: "Infortunato" }).waitFor({ timeout: 5000 });
  check(
    (await page.locator("section[aria-label='Disponibilità'] li").first().textContent()).includes("rientro"),
    "infortunio segnato nella scheda con la data di rientro",
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-scheda.png`, fullPage: true });
  await page.getByRole("link", { name: "← Rosa" }).click();
  const treStatus = page.getByRole("combobox", { name: "Stato di oggi: Giocatore Tre" });
  await page.waitForFunction(
    () => document.querySelector('select[aria-label="Stato di oggi: Giocatore Tre"]')?.value === "injured",
    null,
    { timeout: 5000 },
  );
  check(
    /disponibili su \d+ · 1 infortunato/.test(await page.locator("body").textContent()),
    "la rosa mostra chi è fuori oggi, con il conto dei disponibili",
  );
  // As TrainMind: the status changes in the table; the attendance % and the filter by role are there.
  const quattroStatus = page.getByRole("combobox", { name: "Stato di oggi: Giocatore Quattro" });
  await pick(quattroStatus, "doubtful");
  await page.waitForFunction(
    () => document.querySelector('select[aria-label="Stato di oggi: Giocatore Quattro"]')?.value === "doubtful",
    null,
    { timeout: 5000 },
  );
  await pick(quattroStatus, "available");
  await page.waitForFunction(
    () => document.querySelector('select[aria-label="Stato di oggi: Giocatore Quattro"]')?.value === "available",
    null,
    { timeout: 5000 },
  );
  check(true, "stato cambiato direttamente nella tabella della rosa e rimesso disponibile");
  check(
    (await page.locator("table.tu-table th", { hasText: "Presenze" }).count()) === 1,
    "colonna delle presenze in percentuale",
  );
  // E8: on a computer no native select in view (the suite's list), the keyboard of a select; on a phone the system's.
  const visibleNative = () =>
    page.evaluate(() => [...document.querySelectorAll("select")].filter((x) => x.getClientRects().length).length);
  check((await visibleNative()) === 0, "E8: a 1280 px nessun menu nativo in vista");
  const reparto = page.getByRole("combobox", { name: "Reparto" });
  const repartoValues = await optionValues(reparto);
  const repartoLabels = await (
    await nativeOf(reparto)
  )
    .locator("option")
    .evaluateAll((os) => os.map((o) => o.textContent.trim().toLowerCase()));
  await reparto.focus();
  await page.keyboard.press("ArrowDown");
  const opened =
    (await reparto.getAttribute("aria-expanded")) === "true" &&
    (await page.getByRole("listbox", { name: "Reparto" }).isVisible());
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  const afterEnd = await valueOf(reparto);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  const closedByEsc =
    (await reparto.getAttribute("aria-expanded")) === "false" && (await valueOf(reparto)) === afterEnd;
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  const afterHome = await valueOf(reparto);
  await page.keyboard.press("Escape");
  const letter = repartoLabels[2][0];
  await page.keyboard.press(letter);
  const typed = await valueOf(reparto);
  const expected = repartoValues[repartoLabels.findIndex((l, i) => i > 0 && l.startsWith(letter))];
  check(
    opened &&
      afterEnd === repartoValues.at(-1) &&
      closedByEsc &&
      afterHome === repartoValues[0] &&
      typed === expected &&
      (await page.evaluate(() => document.activeElement?.getAttribute("role"))) === "combobox",
    "E8: menu della suite da tastiera (↓ apre, Fine, Invio, Esc, Inizio, lettera)",
  );
  await pick(reparto, "all");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  check(
    (await page.getByRole("combobox", { name: "Reparto" }).evaluate((e) => e.tagName)) === "SELECT" &&
      (await visibleNative()) > 0,
    "E8: sul telefono il menu nativo",
  );
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.waitForTimeout(200);
  await pick(page.getByRole("combobox", { name: "Reparto" }), "GK");
  await page.waitForFunction(() => document.querySelectorAll("table.tu-table tbody tr").length === 1);
  check(
    (await page.locator("table.tu-table tbody tr").textContent()).includes("Giocatore Cinque"),
    "filtro per reparto: solo i portieri",
  );
  // TrainMind's «Scarica un backup»: one JSON file with the team's data, without wellness values.
  const [backup] = await Promise.all([
    page.waitForEvent("download", { timeout: 30_000 }),
    page.getByRole("button", { name: "Scarica un backup" }).click(),
  ]);
  const backupPath = `${await backup.path()}.json`;
  (await import("node:fs")).copyFileSync(await backup.path(), backupPath);
  const backupJson = JSON.parse((await import("node:fs")).readFileSync(backupPath, "utf8"));
  check(
    /^Trama backup U19 Prova \d{2}-\d{2}-\d{4}\.json$/.test(backup.suggestedFilename()) &&
      backupJson.format === "trama-backup/1" &&
      backupJson.players.length >= 4 &&
      Array.isArray(backupJson.sessions) &&
      !("wellness" in backupJson),
    `backup della squadra scaricato (${backup.suggestedFilename()})`,
  );
  await pick(page.getByRole("combobox", { name: "Reparto" }), "all");
  await treStatus.waitFor({ timeout: 5000 });
  await page.getByRole("link", { name: "Giocatore Tre", exact: true }).click();
  await page.getByRole("button", { name: "È rientrato" }).click();
  await page.locator(".player-head .tu-status", { hasText: "Disponibile" }).waitFor({ timeout: 5000 });
  check(true, "«È rientrato» lo rimette disponibile");
  // The summary counts what has happened up to today, and the voted session (first of this week, from the
  // template week that starts on Tuesday) can still be ahead (on a Monday). Read the summary on the Sunday of
  // this week, in the browser's own time zone, so the check is the same whatever day the run starts.
  const sunday = await page.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
    d.setHours(12, 0, 0, 0);
    return d.getTime();
  });
  await page.clock.setSystemTime(sunday);
  await page.getByRole("tab", { name: "Stagione e valutazioni" }).click();
  await page.locator(".tu-facts").waitFor({ timeout: 5000 });
  await page.waitForFunction(() => /su \d+ voti rapidi/.test(document.querySelector(".tu-facts")?.textContent ?? ""));
  const facts = await page.locator(".tu-facts").textContent();
  await page.clock.setSystemTime(Date.now());
  check(facts.includes("su 1 voti rapidi"), `il riepilogo conta i voti rapidi (${facts})`);
  for (const score of ["3", "4"]) {
    await page.getByRole("button", { name: "+ Nuova valutazione" }).click();
    await pick(page.getByLabel("Passaggio", { exact: true }), score);
    await pick(page.getByLabel("Impegno"), "4");
    await page.getByRole("button", { name: "Salva la valutazione" }).click();
    await page.getByRole("button", { name: "+ Nuova valutazione" }).waitFor({ timeout: 5000 });
  }
  check((await page.locator("ul.evaluations li").count()) === 2, "due valutazioni salvate");
  check(
    (await page.locator(".tu-table .is-up").first().textContent()) === "+1",
    "confronto: il passaggio migliora di 1",
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-giocatore.png`, fullPage: true });
  await page.getByRole("link", { name: "Stampa il riepilogo" }).click();
  await page.getByText("Riepilogo senza dati sul benessere né note dello staff.").waitFor({ timeout: 5000 });
  check(!(await page.locator("body").textContent()).includes("Benessere"), "stampa del giocatore senza benessere");
  await page.goBack();
  // Train F6: field mode, also offline; the queue is sent once when the network is back.
  await nav.getByRole("link", { name: "Train" }).click();
  await page.locator("button.tu-day-card").first().click();
  await page.getByRole("link", { name: "In campo" }).click();
  await page.locator(".tu-presence").first().waitFor({ timeout: 5000 });
  check(
    (await page.evaluate(() => document.documentElement.dataset.theme)) === "light",
    "modalità campo con il tema chiaro",
  );
  await page.getByRole("button", { name: /^Giocatore Tre: / }).click();
  await page.getByRole("button", { name: /^Giocatore Quattro: / }).click();
  await page.getByRole("button", { name: /^Giocatore Quattro: / }).click();
  await page.getByText("Tutto salvato").waitFor({ timeout: 5000 });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/campo-presenze.png` });
  await page.context().setOffline(true);
  await page.getByRole("button", { name: /^Giocatore Cinque: / }).click();
  await page.getByText("Senza rete · 1 da inviare").waitFor({ timeout: 5000 });
  check(true, "senza rete l'azione resta in coda");
  await page.getByRole("tab", { name: "Fine seduta" }).click();
  await page.getByRole("group", { name: "RPE di Giocatore Tre" }).getByRole("button", { name: "7" }).click();
  await page.getByText("Senza rete · 2 da inviare").waitFor({ timeout: 5000 });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/campo-fine.png` });
  // F5: one indicator in the rail counts the field queue and a change of the week made offline; back online
  // everything is sent and the count goes back to zero.
  await page.getByRole("link", { name: "Torna alla settimana" }).click();
  const railStatus = nav.locator(".tu-save");
  await railStatus.waitFor({ timeout: 5000 });
  // The field mode's actions still on the device (its queue in IndexedDB).
  const fieldOps = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open("trama-field", 1);
        req.onsuccess = () => {
          const get = req.result.transaction("ops").objectStore("ops").getAll();
          get.onsuccess = () => resolve(get.result.map((o) => o.kind));
        };
      }),
  );
  const inQueue = fieldOps.length;
  const waitingText = (n) => (n === 1 ? "Senza rete: 1 modifica in attesa" : `Senza rete: ${n} modifiche in attesa`);
  check(
    inQueue >= 2 && (await railStatus.textContent()) === waitingText(inQueue),
    `senza rete l'indicatore della colonna conta la coda del campo (${await railStatus.textContent()}: ${fieldOps.join(", ")})`,
  );
  await page.getByLabel("Obiettivo tattico della settimana").fill("Pressione dopo la perdita");
  await page.getByLabel("Obiettivo tattico della settimana").blur();
  await nav.getByText(waitingText(inQueue + 1)).waitFor({ timeout: 5000 });
  check(true, "senza rete anche la modifica della settimana resta in attesa e si conta");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-senza-rete.png` });
  await page.context().setOffline(false);
  await nav.getByText(/^Salvato alle/).waitFor({ timeout: 5000 });
  const afterOnline = await page.evaluate(async () => {
    const c = window.tramaTestCore;
    const team = (await c.listTeams()).find((t) => t.name === "U19 Prova");
    const weeks = await c.listTrainWeeks(team.id, "2000-01-03", "2100-01-04");
    return weeks.some((w) => w.plan.goal === "Pressione dopo la perdita");
  });
  check(afterOnline, "tornata la rete l'indicatore si azzera e la settimana è salvata");
  await page.locator("button.tu-day-card").first().click();
  await page.getByRole("link", { name: "In campo" }).click();
  await page.getByText("Tutto salvato").waitFor({ timeout: 5000 });
  check(true, "tornata la rete la coda si invia e si svuota");
  await page.getByRole("tab", { name: "Esercizi" }).click();
  await page.getByRole("button", { name: "Avvia" }).first().click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Pausa" }).first().click();
  check(/^0:0[1-9]/.test(await page.locator(".tu-onfield-clock").first().textContent()), "timer dell'esercizio");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-campo.png` });
  // E7: on the pitch the player of the board is the large one: «Pausa» and «Da capo» share a full line, targets of
  // 56 px, the speed in the «…» menu.
  const fieldPlayer = await page.evaluate(() => {
    const root = document.querySelector(".tu-onfield-card trama-board-player")?.shadowRoot;
    const box = (s) => root?.querySelector(s)?.getBoundingClientRect();
    const play = box(".play");
    const restart = box(".restart");
    const controls = box(".controls");
    return {
      line: !!play && !!restart && play.top === restart.top && play.width + restart.width >= controls.width - 12,
      tall: !!play && play.height >= 56,
      speedInMenu: !!root && getComputedStyle(root.querySelector(".controls > select.speed")).display === "none",
    };
  });
  check(
    fieldPlayer.line && fieldPlayer.tall && fieldPlayer.speedInMenu,
    `in campo «Pausa» e «Da capo» a tutta larghezza, alti 56 px, velocità nel menu ${JSON.stringify(fieldPlayer)}`,
  );
  if (SHOTS) {
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 860 });
      await page
        .locator(".tu-onfield-card")
        .first()
        .screenshot({ path: `${SHOTS}/campo-esercizio-${width}.png` });
    }
    await page.setViewportSize({ width: 1280, height: 860 });
  }
  await page.locator(".tu-onfield-head a").click();
  await page.locator("button.tu-day-card").first().waitFor({ timeout: 5000 });
  await page.locator("button.tu-day-card").first().click();
  const info = await page.locator(".tu-sheet .muted", { hasText: "RPE reale" }).first().textContent();
  check(
    info.includes("RPE reale: 7") && info.includes("3 presenti"),
    `presenze e RPE del campo nella seduta (${info})`,
  );
  check(
    (await page.locator(".sheet-exercises li .badge", { hasText: "reale" }).count()) >= 1,
    "la durata misurata in campo compare nella seduta",
  );
  // Train F5: link of the session for the recovery group and of the week, readable without an account.
  await page.locator("button.tu-day-card").first().click();
  await page.getByRole("button", { name: "Condividi", exact: true }).click();
  await pick(page.locator(".share-box select"), { label: "Recupero" });
  await page.getByRole("button", { name: "Crea il link" }).click();
  const link = await page.getByLabel("Link in sola lettura (30 giorni)").inputValue();
  check(/#\/condivisa\/[\w-]{10,}$/.test(link), "link della seduta creato");
  await page.goto(link);
  await page.locator(".print-group-head, .print-exercise").first().waitFor({ timeout: 5000 });
  const shared = await page.locator(".print-page").textContent();
  check(
    !shared.includes("Rondo 5c2") && !shared.includes("Giocatore") && !shared.includes("Fastidio"),
    "la seduta condivisa mostra solo il gruppo scelto, senza nomi né note",
  );
  await page.goBack();
  await page.getByRole("button", { name: "Condividi la settimana" }).click();
  await page.getByRole("button", { name: "Crea il link" }).click();
  const weekLink = await page.getByLabel("Link in sola lettura (30 giorni)").inputValue();
  await page.getByRole("button", { name: "Revoca" }).click();
  await page.goto(weekLink);
  await page.getByText("Link non disponibile").waitFor({ timeout: 5000 });
  check(true, "il link revocato non mostra più nulla");
  await page.goBack();
  await page.locator("button.tu-day-card").first().waitFor({ timeout: 5000 });
  // F11: staff invitation by link, accepted, then role and function changed.
  await nav.getByRole("link", { name: /^Squad$/ }).click();
  await nav.getByRole("tab", { name: "Rosa" }).click();
  if (SHOTS) {
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOTS}/app-rosa.png` });
  }
  await page.getByRole("tab", { name: "Staff" }).click();
  await page.getByText("Posti dello staff: 1 di 4").waitFor({ timeout: 5000 });
  await page.getByRole("button", { name: "Crea l'invito" }).click();
  await page.getByText("Posti dello staff: 2 di 4").waitFor({ timeout: 5000 });
  check(true, "posti dello staff del piano Pro contati, invito aperto compreso");
  const invite = await page.getByLabel("Link dell'invito (7 giorni, una persona)").inputValue();
  check(/#\/invito\/[\w-]{10,}$/.test(invite), "invito nello staff creato");
  await page.goto(invite);
  await page.getByText("Sei invitato nella squadra «U19 Prova» come staff (vice).").waitFor({ timeout: 5000 });
  await page.getByRole("button", { name: "Entra nella squadra" }).click();
  await page.getByRole("tab", { name: "Staff" }).waitFor({ timeout: 5000 });
  await page.locator("table.tu-table tr", { hasText: "staff1@example.test" }).waitFor({ timeout: 5000 });
  check(true, "accettato l'invito il nuovo membro è nello staff");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-staff.png` });
  await pick(page.getByLabel("Funzione di staff1@example.test"), "fitness");
  check(
    (await valueOf(page.getByLabel("Funzione di staff1@example.test"))) === "fitness",
    "funzione dello staff cambiata",
  );
  // C7: «Il tuo account» — the user's data in one file, and the deletion asks for ELIMINA written out.
  const account = page.locator("section[aria-label='Il tuo account']");
  const [mine] = await Promise.all([
    page.waitForEvent("download", { timeout: 30_000 }),
    account.getByRole("button", { name: "Scarica i miei dati" }).click(),
  ]);
  const data = JSON.parse((await import("node:fs")).readFileSync(await mine.path(), "utf8"));
  check(
    data.format === "trama-account/1" &&
      /^Trama dati \d{2}-\d{2}-\d{4}\.json$/.test(mine.suggestedFilename()) &&
      data.teams.some((b) => b.team.name === "U19 Prova" && b.players.length > 0),
    "«Scarica i miei dati»: un file con account, società e backup delle squadre",
  );
  await account.getByRole("button", { name: "Elimina l'account…" }).click();
  const finalDelete = account.getByRole("button", { name: "Elimina definitivamente" });
  const disabledBefore = await finalDelete.isDisabled();
  await account.getByLabel("Scrivi ELIMINA per confermare").fill("ELIMINA");
  check(disabledBefore && (await finalDelete.isEnabled()), "l'eliminazione dell'account chiede di scrivere ELIMINA");
  await account.getByRole("button", { name: "Annulla" }).click();
  // Staff and the team's settings on one page (plan 2.0, T9).
  const settings = page.locator("section[aria-label='Impostazioni della squadra']");
  await settings.getByLabel("Categoria").fill("Juniores regionale");
  await settings.getByRole("button", { name: "Salva le impostazioni" }).click();
  await page.locator(".tu-toast", { hasText: "Impostazioni salvate." }).first().waitFor({ timeout: 5000 });
  check(
    (await page.locator(".tu-page-head").textContent()).includes("Juniores regionale"),
    "impostazioni della squadra salvate dalla pagina dello staff",
  );
  // Train AI (function simulated): week proposed and accepted, exercises generated, the assistant answers.
  const aiBodies = [];
  await page.route("**/api/ai", async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}");
    aiBodies.push(body);
    const drawing = {
      campo: "rett",
      w: 30,
      h: 20,
      el: [
        { k: "cono", x: 0, y: 0, x2: null, y2: null },
        { k: "cono", x: 30, y: 20, x2: null, y2: null },
        { k: "A", x: 8, y: 10, x2: null, y2: null },
        { k: "B", x: 22, y: 10, x2: null, y2: null },
        { k: "palla", x: 9, y: 10, x2: null, y2: null },
        { k: "passaggio", x: 8, y: 10, x2: 15, y2: 5 },
      ],
    };
    const ex = (name, phase, minutes) => ({
      libraryId: null,
      drawing,
      name,
      phase,
      minutes,
      space: "30×20",
      players: "8c8",
      description: "Descrizione",
      coaching: "Coaching",
      principle: "Riaggressione",
    });
    // The week takes a while, as the real one: the request must survive a change of section.
    if (body.kind === "week") await new Promise((r) => setTimeout(r, 1500));
    if (body.kind === "week")
      return route.fulfill({
        json: {
          observations: ["Carico in linea con la settimana scorsa.", "Più lavoro sulla riaggressione."],
          principles: ["Riaggressione"],
          days: [
            {
              day: 1,
              md: "MD+2",
              title: "Ripresa AI",
              focus: "Riaggressione",
              plannedRpe: 6,
              minutes: 80,
              exercises: [ex("Rondo AI", "iniziale", 15), ex("Partita AI", "finale", 20)],
            },
            {
              day: 3,
              md: "MD-3",
              title: "Durata AI",
              focus: "Possesso",
              plannedRpe: 8,
              minutes: 90,
              exercises: [ex("Possesso AI", "centrale", 30)],
            },
          ],
        },
      });
    if (body.kind === "exercise")
      return route.fulfill({
        json: {
          exercise: ex(body.request.includes("Sostituisci") ? "Sostituito AI" : "Esercizio singolo AI", "centrale", 12),
        },
      });
    if (body.kind === "drawing") return route.fulfill({ json: { drawing } });
    if (body.kind === "today")
      return route.fulfill({
        json: {
          phases: {
            possession: "",
            non_possession: "",
            transition_pos: "",
            transition_neg: "Dopo la perdita la squadra si allunga e prende gol in ripartenza.",
            set_pieces: "",
          },
        },
      });
    if (body.kind === "board")
      return route.fulfill({
        json: {
          title: "Uscita a 3 AI",
          pitch: "half",
          entities: [
            { id: "a1", kind: "goalkeeper", team: "A", label: "1" },
            { id: "a4", kind: "player", team: "A", label: "4" },
            { id: "a6", kind: "player", team: "A", label: "6" },
            { id: "b9", kind: "player", team: "B", label: "9" },
            { id: "palla", kind: "ball", team: null, label: "" },
          ],
          phases: [
            {
              caption: "Il portiere riceve",
              positions: [
                { id: "a1", x: 3, y: 34 },
                { id: "a4", x: 12, y: 22 },
                { id: "a6", x: 18, y: 34 },
                { id: "b9", x: 24, y: 34 },
                { id: "palla", x: 3, y: 34 },
              ],
              ball: { owner: "a1", passTo: null },
              arrows: [],
            },
            {
              caption: "Il mediano si abbassa",
              positions: [{ id: "a6", x: 9, y: 34 }],
              ball: { owner: "a1", passTo: "a6" },
              arrows: [{ style: "pass", from: "a1", fromX: 0, fromY: 0, to: "a6", toX: 0, toY: 0 }],
            },
          ],
        },
      });
    if (body.kind === "adapt")
      return route.fulfill({
        json: { focus: "", exercises: [ex("Adattato AI", "centrale", 30), ex("Partita adattata AI", "finale", 20)] },
      });
    if (body.kind === "review")
      return route.fulfill({
        json: {
          summary: "Partita persa nelle transizioni.",
          priorities: ["Riaggressione dopo la perdita", "Coperture preventive", "Uscita a 3"],
          goal: "Riaggressione nei 5 secondi",
          load: "Ripresa leggera per chi ha giocato tanto.",
          guidance: "Tensione sulle transizioni negative.",
        },
      });
    if (body.kind === "session")
      return route.fulfill({
        json: {
          focus: "Obiettivo AI",
          exercises: [ex("Attivazione AI", "attivazione", 10), ex("Centrale AI", "centrale", 30)],
        },
      });
    // The assistant as staff: asked to work on the sessions, it closes the answer with the changes (22/11).
    if (body.kind === "chat" && /staff/.test(body.messages.at(-1).content)) {
      const actions = [
        { type: "edit_session", week: "next", day: 1, title: "Ripresa staff", plannedRpe: 5 },
        {
          type: "add_exercise",
          week: "next",
          day: 1,
          position: 0,
          exercise: { libraryId: null, name: "Attivazione staff", phase: "attivazione", minutes: 10, players: "tutti" },
        },
        { type: "week_goal", week: "next", text: "Riaggressione nei 5 secondi" },
      ];
      return route.fulfill({
        contentType: "text/plain; charset=utf-8",
        body: `Dal feedback della partita: più riaggressione, carico più basso martedì.\n\n\`\`\`trama\n${JSON.stringify({ actions })}\n\`\`\``,
      });
    }
    return route.fulfill({
      contentType: "text/plain; charset=utf-8",
      body: "Il carico è in linea con la settimana scorsa.",
    });
  });
  await nav.getByRole("link", { name: "Train" }).click();
  // Parity with TrainMind: the team's method and the week's match go to the AI, without names.
  await page.getByRole("tab", { name: "Metodo e modello" }).click();
  // Each section read only with «Modifica»: the fields open in a side panel and save by themselves (plan 2.0, T7).
  await page.getByRole("button", { name: "Modifica: Squadra" }).click();
  await page.getByLabel("Livello").fill("Juniores regionali");
  await page.getByRole("button", { name: "Aggiungi un sistema" }).click();
  await page.getByLabel("Sistema", { exact: true }).fill("1-4-3-3");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Modifica: Staff e seduta" }).click();
  await page.getByLabel("Note per l'AI").fill("Giocatore Tre para tutto, Quattro meno");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Modifica: Regole per l'AI" }).click();
  await page.getByLabel("Spazio per giocatore in base al tipo di esercizio").uncheck();
  await page.locator(".tu-toast", { hasText: "Metodo salvato" }).first().waitFor({ timeout: 5000 });
  await page.keyboard.press("Escape");
  check(
    (await page.getByRole("region", { name: "Squadra", exact: true }).textContent()).includes("Juniores regionali"),
    "metodo della squadra salvato da solo e mostrato come documento",
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-metodo.png` });
  // Plan 2.0: a change saved also when the section is left at once, before the automatic save.
  await page.getByRole("button", { name: "Modifica: Squadra" }).click();
  await page.getByLabel("Campi e strutture").fill("Campo in erba sintetica 100x60");
  await page.getByRole("tab", { name: "Settimana" }).click();
  await page.getByRole("tab", { name: "Metodo e modello" }).click();
  await page
    .getByRole("region", { name: "Squadra", exact: true })
    .getByText("Campo in erba sintetica 100x60")
    .waitFor({ timeout: 5000 });
  check(true, "uscendo subito dal Metodo l'ultima modifica è salvata comunque");
  await page.getByRole("tab", { name: "Settimana" }).click();
  // «Partita della settimana» lives in a side panel (plan 2.0, T5).
  await weekMenu("Partita della settimana");
  await pick(page.getByLabel("Sistema per la partita"), "1-4-3-3");
  await page.getByLabel("Idea tattica della partita").fill("Pressione alta sul loro terzino");
  if (SHOTS) {
    await page.waitForTimeout(400); // the side panel has finished sliding in
    await page.screenshot({ path: `${SHOTS}/app-partita-settimana.png` });
  }
  await page.locator(".week-plan").getByRole("button", { name: "Salva la partita della settimana" }).click();
  await page.locator(".tu-toast", { hasText: "Salvato" }).first().waitFor({ timeout: 5000 });
  check(true, "partita della settimana salvata (sistema e idea tattica)");
  await page.keyboard.press("Escape");
  check(!(await page.locator(".tu-drawer").count()), "il pannello della partita si chiude con Esc");
  // TrainMind's «Progetta il microciclo»: week, sessions to design, players expected, binding requests.
  const designWeek = async (request) => {
    await page.getByRole("button", { name: "Proponi la settimana con l'AI" }).click();
    const design = page.getByRole("dialog", { name: "Progetta il microciclo" });
    await pick(design.getByLabel("Settimana da proporre"), "next");
    for (const day of ["martedì", "giovedì"]) {
      const box = design.getByRole("checkbox", { name: new RegExp(`^${day} MD`) });
      await box.waitFor({ timeout: 5000 });
      await box.check();
    }
    await design.getByRole("textbox", { name: "Indicazioni" }).fill(request);
    await design.getByRole("button", { name: "Progetta le sedute" }).click();
  };
  await designWeek("Più duelli 1c1");
  await page.getByRole("button", { name: /L'AI prepara la settimana… \d+ s/ }).waitFor({ timeout: 5000 });
  // Changing section does not stop it: the rail says when it is ready, the draft waits in Settimana.
  await nav.getByRole("link", { name: /^Squad$/ }).click();
  await nav.getByText("settimana AI pronta").waitFor({ timeout: 10_000 });
  await nav.getByRole("link", { name: "Train" }).click();
  await page.getByText("Settimana proposta dall'AI").waitFor({ timeout: 5000 });
  check(true, "la proposta della settimana continua cambiando pagina e la ritrovi in Settimana");
  await page.getByRole("button", { name: "Crea tutte le sedute" }).click();
  await page.getByRole("button", { name: "Creata" }).nth(1).waitFor({ timeout: 5000 });
  const sent = JSON.stringify(aiBodies[0]);
  check(
    aiBodies[0].kind === "week" && !/Giocatore (Tre|Quattro|Cinque|Sei)/.test(sent) && !sent.includes("Fastidio"),
    "all'AI arriva la settimana senza nomi né note sulla salute",
  );
  const c0 = aiBodies[0].context;
  check(
    c0.method?.level === "Juniores regionali" &&
      c0.method.rules.space === false &&
      c0.plan?.idea === "Pressione alta sul loro terzino" &&
      c0.plan.matchSystem === "1-4-3-3" &&
      !/Giocatore|Tre para/.test(c0.method.notes),
    `all'AI arrivano metodo, regole e idea tattica, con i nomi tolti dalle note («${c0.method?.notes}»)`,
  );
  check(
    [1, 3].every((d) => c0.design?.days.includes(d)) &&
      c0.design.expected.length === c0.design.days.length &&
      aiBodies[0].request === "Più duelli 1c1",
    "all'AI arrivano le sedute da progettare, i presenti previsti per giorno e le indicazioni del mister",
  );
  // Asking again: the new proposal takes the place of the sessions already there, never beside them (22/11).
  await designWeek("Più duelli 1c1");
  await page.getByText("Prende il posto della seduta già in programma").first().waitFor({ timeout: 10_000 });
  await page.getByRole("button", { name: "Crea tutte le sedute" }).click();
  // As TrainMind: replacing sessions asks first.
  const replaceWeek = page.getByRole("alertdialog");
  await replaceWeek.waitFor({ timeout: 5000 });
  check(
    /Sostituisce le sedute di martedì e giovedì/.test(await replaceWeek.textContent()),
    "prima di sostituire le sedute l'app chiede conferma",
  );
  await replaceWeek.getByRole("button", { name: "Sostituisci" }).click();
  await page.getByRole("button", { name: "Sostituita" }).nth(1).waitFor({ timeout: 5000 });
  check(true, "una nuova proposta sostituisce le sedute già create");
  await page.getByRole("button", { name: "Settimana successiva" }).click();
  await page.locator("button.tu-day-card", { hasText: "Ripresa AI" }).waitFor({ timeout: 5000 });
  check(
    (await page.locator("button.tu-day-card", { hasText: "Durata AI" }).count()) === 1,
    "settimana proposta dall'AI creata come sedute, senza doppioni",
  );
  await page.locator("button.tu-day-card", { hasText: "Ripresa AI" }).click();
  check(
    (await page.locator("li.exercise-row", { hasText: "Rondo AI" }).count()) === 1,
    "gli esercizi della proposta sono nella seduta",
  );
  // The sheet (TrainMind's «Scheda»): every exercise with its drawing and all its texts, without opening anything.
  const rondoRow = page.locator(".sheet-exercises li", { hasText: "Rondo AI" });
  check(
    (await rondoRow.locator(".exercise-details").textContent()).includes("Coaching") &&
      (await rondoRow.locator(".exercise-details .drawing svg").count()) === 1,
    "aprendo la seduta si leggono i dettagli dell'esercizio, con il disegno grande",
  );
  if (SHOTS) await rondoRow.screenshot({ path: `${SHOTS}/app-dettagli-esercizio.png` });
  await rondoRow.getByRole("button", { name: "Schermo intero", exact: true }).click();
  const fullEx = page.getByRole("dialog", { name: "Rondo AI a schermo intero" });
  await fullEx.waitFor({ timeout: 5000 });
  check(
    (await fullEx.textContent()).includes("Coaching") &&
      (await fullEx.locator(".tu-fullscreen-drawing svg, trama-board-player").count()) === 1,
    "esercizio a schermo intero: disegno grande e dettagli accanto",
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-esercizio-schermo-intero.png` });
  await page.keyboard.press("PageDown");
  await page.getByRole("dialog", { name: "Partita AI a schermo intero" }).waitFor({ timeout: 5000 });
  check(true, "a schermo intero Pag↓ passa all'esercizio successivo");
  await page.getByRole("button", { name: "Esci dallo schermo intero" }).click();
  await page.getByRole("dialog", { name: /a schermo intero/ }).waitFor({ state: "detached", timeout: 5000 });
  await page.getByRole("tab", { name: "Modifica" }).click();
  await page
    .locator("li.exercise-row", { hasText: "Partita AI" })
    .getByRole("button", { name: "Partita AI a schermo intero" })
    .click();
  await page.getByRole("dialog", { name: "Partita AI a schermo intero" }).waitFor({ timeout: 5000 });
  check(true, "toccando il disegno l'esercizio si apre a schermo intero");
  await page.getByRole("button", { name: "Esci dallo schermo intero" }).click();
  await page.getByRole("button", { name: "Genera gli esercizi con l'AI" }).click();
  // Exercises already there: the app asks before replacing them, with its own dialog (no window.confirm).
  const replaceAsk = page.getByRole("alertdialog");
  await replaceAsk.waitFor({ timeout: 5000 });
  check(
    (await replaceAsk.textContent()).includes("Sostituire gli esercizi") &&
      (await page.evaluate(() => document.activeElement?.textContent)) === "Annulla",
    "prima di sostituire gli esercizi l'app chiede conferma (fuoco su «Annulla»)",
  );
  if (SHOTS) await replaceAsk.screenshot({ path: `${SHOTS}/app-conferma.png` });
  await replaceAsk.getByRole("button", { name: "Sostituisci" }).click();
  await page.locator("li.exercise-row", { hasText: "Centrale AI" }).waitFor({ timeout: 5000 });
  check((await page.locator("li.exercise-row").count()) === 2, "esercizi della seduta generati dall'AI");
  check(
    (await page.locator("li.exercise-row .tu-thumb svg").count()) === 2,
    "gli esercizi nuovi dell'AI arrivano con il disegno sulla lavagna",
  );
  // The AI on single pieces (parity with TrainMind): one exercise more, one replaced, drawing, adapted session.
  await page.getByLabel("Esercizio da chiedere all'AI").fill("rondo 5c2 con transizione");
  await page.getByRole("button", { name: "Esercizio con l'AI" }).click();
  await page.locator("li.exercise-row", { hasText: "Esercizio singolo AI" }).waitFor({ timeout: 5000 });
  check((await page.locator("li.exercise-row").count()) === 3, "esercizio aggiunto con l'AI");
  await page.locator("li.exercise-row").first().getByRole("button", { name: "Modifica" }).click();
  await page.getByLabel("Cosa cambiare (facoltativo)").fill("più semplice");
  await page.getByRole("button", { name: "Sostituisci con l'AI" }).click();
  await page.waitForFunction(
    () => document.querySelector("dialog[open] input[required]")?.value === "Sostituito AI",
    null,
    {
      timeout: 5000,
    },
  );
  await page.getByRole("button", { name: "Disegna con l'AI" }).click();
  await page.getByRole("button", { name: "Applica" }).click();
  await page.locator("li.exercise-row", { hasText: "Sostituito AI" }).waitFor({ timeout: 5000 });
  const replaced = aiBodies.find((b) => b.kind === "exercise" && b.request.includes("Sostituisci"));
  check(
    !!replaced && replaced.request.includes("più semplice") && aiBodies.some((b) => b.kind === "drawing"),
    "esercizio sostituito e disegnato dall'AI con la richiesta del mister",
  );
  await page.getByRole("button", { name: "Adatta ai presenti" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Sostituisci" }).click({ timeout: 5000 });
  await page.locator("li.exercise-row", { hasText: "Adattato AI" }).waitFor({ timeout: 5000 });
  check(
    (await page.locator("li.exercise-row").count()) === 2 &&
      /presenti \d+ giocatori di movimento/.test(aiBodies.find((b) => b.kind === "adapt").request),
    "seduta adattata ai presenti dall'AI",
  );
  await page.locator(".edit-actions").getByRole("button", { name: "Salva", exact: true }).click();
  await page.getByRole("tab", { name: "Scheda", selected: true }).waitFor({ timeout: 5000 });
  await page.getByRole("button", { name: "Assistente" }).click();
  await page.getByLabel("Domanda all'assistente").fill("Come va il carico?");
  await page.getByRole("button", { name: "Invia" }).click();
  await page.locator(".tu-bubble.is-assistant", { hasText: "in linea" }).waitFor({ timeout: 5000 });
  check(true, "l'assistente risponde");
  // Docked on the right: the page makes room for it, nothing of the page is under the panel.
  const docked = await page.evaluate(() => {
    const a = document.querySelector(".tu-assistant").getBoundingClientRect();
    const home = document.querySelector(".home").getBoundingClientRect();
    return home.right <= a.left + 1 && !document.querySelector(".assistant-open");
  });
  check(docked, "l'assistente si apre dalla colonna e non copre la pagina");
  // The conversation is the app's: another page and back, it is still there; it is also in «Storico».
  await nav.getByRole("link", { name: /^Squad$/ }).click();
  check(
    await page.locator(".tu-bubble.is-assistant", { hasText: "in linea" }).isVisible(),
    "cambiando pagina l'assistente resta aperto con la conversazione",
  );
  await page.locator(".tu-assistant").getByRole("button", { name: "Storico" }).click();
  await page.locator(".tu-chat-thread", { hasText: "Come va il carico?" }).waitFor({ timeout: 5000 });
  check(true, "la conversazione è nello storico");
  await page.locator(".tu-chat-thread-open", { hasText: "Come va il carico?" }).click();
  await nav.getByRole("link", { name: "Train" }).click();
  await page.locator(".tu-bubble.is-assistant", { hasText: "in linea" }).waitFor({ timeout: 5000 });
  // As a member of the staff: it proposes changes to the sessions, the coach applies them, the week shows them.
  await page.getByLabel("Domanda all'assistente").fill("Lavora da staff sulla prossima settimana");
  await page.getByRole("button", { name: "Invia" }).click();
  const card = page.locator(".staff-card").last();
  await card.waitFor({ timeout: 5000 });
  check(
    (await card.locator("li").count()) === 3 && !(await page.locator(".tu-bubble", { hasText: "```trama" }).count()),
    "l'assistente propone le modifiche alle sedute in una scheda, senza mostrare il codice",
  );
  await card.getByRole("button", { name: "Applica" }).click();
  await card.getByText("✓ 3 modifiche applicate").waitFor({ timeout: 5000 });
  await page.locator(".tu-assistant").getByRole("button", { name: "Chiudi" }).click();
  await page.getByRole("button", { name: "Settimana successiva" }).click();
  await page.locator("button.tu-day-card", { hasText: "Ripresa staff" }).click();
  check(
    (await page.locator("li.exercise-row").first().textContent()).includes("Attivazione staff"),
    "le modifiche dell'assistente sono nella seduta (titolo ed esercizio aggiunto in testa)",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Settimana precedente" }).click();
  await page.getByRole("button", { name: "Assistente" }).click();
  if (SHOTS) {
    await page.waitForTimeout(600); // the session sheet finishes stepping aside
    await page.screenshot({ path: `${SHOTS}/app-ai.png` });
  }
  await page.getByRole("button", { name: "Trasforma in settimana" }).click();
  await page.getByText("Settimana proposta dall'AI").waitFor({ timeout: 5000 });
  check(
    aiBodies.at(-1).kind === "week" && aiBodies.at(-1).request.includes("in linea"),
    "la risposta dell'assistente diventa la proposta della settimana",
  );
  await page.locator(".ai-draft").getByRole("button", { name: "Chiudi" }).click();
  // «Com'è andata?» after the match, with the AI's analysis for the next week.
  await page.getByRole("button", { name: "Questa settimana" }).click();
  await page.getByRole("button", { name: "Settimana successiva" }).click();
  await page.getByRole("button", { name: "Settimana successiva" }).click();
  await weekMenu("Partita della settimana");
  await page.getByRole("button", { name: "Com'è andata?" }).click();
  await page.getByLabel("Gol fatti", { exact: true }).fill("1");
  await page.getByLabel("Gol subiti", { exact: true }).fill("3");
  await pick(page.getByLabel("L'idea tattica ha funzionato?"), "partly");
  await pick(page.getByLabel("Voto: Transizione negativa"), "2");
  await page.getByLabel("Cosa hai visto: Transizione negativa").fill("gol presi in ripartenza");
  await page.getByRole("button", { name: "Analizza con l'AI" }).click();
  await page.getByText("Riaggressione nei 5 secondi").waitFor({ timeout: 5000 });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-dopo-partita.png` });
  const review = aiBodies.find((b) => b.kind === "review");
  check(
    review?.context.review?.goalsAgainst === 3 && review.context.review.phases.transition_neg.vote === 2,
    "il dopo-partita arriva all'AI e l'analisi torna nella scheda",
  );
  await page.locator("#review-title").locator("xpath=ancestor::dialog").getByRole("button", { name: "Chiudi" }).click();
  check(
    await page.getByRole("button", { name: "Partita valutata · 1-3" }).isVisible(),
    "partita valutata nella settimana",
  );
  // TrainMind's «Compila "oggi" dalle analisi delle partite» (Train › Metodo, «Per fase»).
  await page.getByRole("tab", { name: "Metodo e modello" }).click();
  await page.getByRole("button", { name: /^Modifica: Per fase/ }).click();
  await page.getByRole("button", { name: "Compila «oggi» dalle analisi delle partite" }).click();
  await page.locator(".tu-toast", { hasText: "Compilato «oggi» di 1 fase" }).first().waitFor({ timeout: 10_000 });
  const todayBody = aiBodies.find((b) => b.kind === "today");
  check(
    !!todayBody && todayBody.request.includes("risultato 1-3") && !/Giocatore (Tre|Quattro)/.test(todayBody.request),
    "«oggi la squadra» compilato dalle analisi delle partite, senza nomi",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Settimana" }).click();
  await page.getByRole("button", { name: "Settimana successiva" }).click();
  await page.getByText("Dall'ultima partita").waitFor({ timeout: 5000 });
  await page.getByRole("button", { name: "Usa come obiettivo" }).click();
  check(
    (await page.getByLabel("Obiettivo tattico della settimana").inputValue()) === "Riaggressione nei 5 secondi",
    "la settimana dopo propone l'obiettivo dell'analisi",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Questa settimana" }).click();
  // Trama Board from text: the coach describes the situation, the AI drafts it, the board opens in the editor.
  await nav.getByRole("link", { name: "Board" }).click();
  await page.getByRole("button", { name: "Nuova lavagna", exact: true }).click();
  await page.getByLabel("Dall'AI, descrivendola a parole").check();
  await page.getByLabel("Descrivi la situazione").fill("Uscita a 3 dal basso con il mediano tra i centrali");
  await page.getByRole("button", { name: "Crea", exact: true }).click();
  await page.locator("trama-board-editor").waitFor({ timeout: 10_000 });
  const boardBody = aiBodies.find((b) => b.kind === "board");
  check(
    !!boardBody &&
      boardBody.request.includes("mediano") &&
      (await page.getByLabel("Titolo", { exact: true }).last().inputValue()) === "Uscita a 3 AI",
    "lavagna creata dall'AI a partire da una descrizione",
  );
  await page.getByRole("button", { name: "← Lavagne" }).click();
  await page.unroute("**/api/ai");
  // Faster weeks: copy the previous week, save it as a model, move a session (menu and drag), duplicate one.
  await nav.getByRole("link", { name: "Train" }).click();
  await page.getByRole("button", { name: "Settimana successiva" }).click();
  await page.locator("button.tu-day-card", { hasText: "Ripresa staff" }).waitFor({ timeout: 5000 });
  await page.getByRole("button", { name: "Settimana successiva" }).click();
  await weekMenu("Copia e modelli");
  await page.getByRole("button", { name: "Riempi la settimana" }).click();
  await page.getByText(/sedute? creat/).waitFor({ timeout: 10_000 });
  await page.getByLabel("Nome del modello").fill("Settimana di prova");
  await page.getByRole("button", { name: "Salva il modello" }).click();
  await page.getByText("Modello «Settimana di prova» salvato.").waitFor({ timeout: 5000 });
  await page.waitForFunction(() =>
    [...document.querySelectorAll("dialog[open] select option")].some((o) =>
      o.textContent.includes("Settimana di prova"),
    ),
  );
  check(true, "settimana copiata dalla precedente e salvata come modello");
  await page.getByRole("button", { name: "Chiudi", exact: true }).last().click();
  const copied = page.locator("button.tu-day-card", { hasText: "Ripresa staff" });
  await copied.waitFor({ timeout: 5000 });
  const dayOf = async (card) =>
    card.evaluate((el) => el.closest(".tu-week-day")?.querySelector(".tu-week-day-wd")?.textContent ?? "");
  const copiedDay = await dayOf(copied);
  await copied.click();
  // As TrainMind: the day changes in «Modifica», with «Salva».
  await page.getByRole("tab", { name: "Modifica" }).click();
  const daySelect = page.locator(".tu-sheet").getByRole("combobox", { name: /^Giorno/ });
  const current = await valueOf(daySelect);
  const other = (await optionValues(daySelect)).find((v) => v !== current);
  await pick(daySelect, other);
  await page.locator(".edit-actions").getByRole("button", { name: "Salva", exact: true }).click();
  await page.waitForFunction(
    (d) =>
      [...document.querySelectorAll("button.tu-day-card")].some(
        (b) =>
          b.textContent.includes("Ripresa staff") &&
          b.closest(".tu-week-day")?.querySelector(".tu-week-day-wd")?.textContent !== d,
      ),
    copiedDay,
  );
  const cardsBefore = await page.locator("button.tu-day-card").count();
  // E4: «Duplica su…» lives in the menu of the session's actions.
  await page.locator(".sheet-actions").getByRole("button", { name: "Altre azioni", exact: true }).click();
  await page
    .getByRole("menuitem", { name: /^Duplica su / })
    .first()
    .click();
  await page.getByText(/Seduta duplicata su/).waitFor({ timeout: 5000 });
  await page.waitForFunction((n) => document.querySelectorAll("button.tu-day-card").length === n + 1, cardsBefore);
  check(true, "seduta spostata su un altro giorno e duplicata dalla seduta aperta");
  await page.keyboard.press("Escape");
  await page.locator(".tu-sheet").waitFor({ state: "detached", timeout: 5000 });
  const durata = page.locator("button.tu-day-card", { hasText: "Durata AI" });
  const fromDay = await dayOf(durata);
  const emptyDay = page
    .locator(".tu-week-day:not(.is-matchday)")
    .filter({ hasNot: page.locator("button.tu-day-card") })
    .first();
  await durata.dragTo(emptyDay);
  await page.waitForFunction(
    (d) =>
      [...document.querySelectorAll("button.tu-day-card")].some(
        (b) =>
          b.textContent.includes("Durata AI") &&
          b.closest(".tu-week-day")?.querySelector(".tu-week-day-wd")?.textContent !== d,
      ),
    fromDay,
  );
  check(true, "seduta spostata trascinandola su un altro giorno");
  await page.getByRole("button", { name: "Questa settimana" }).click();
  // Trama Squad base: call-up, line-up, result with cards, suspension registered.
  await nav.getByRole("link", { name: /^Squad$/ }).click();
  await nav.getByRole("tab", { name: "Partite" }).click();
  await page.locator(".library-item").first().waitFor({ timeout: 5000 });
  check((await page.locator(".library-item").count()) === 3, "le partite del calendario in Partite");
  await page.locator(".library-item").first().click();
  await page.getByRole("button", { name: "Convoca tutti i disponibili" }).click();
  await pick(page.getByLabel("Risposta di Giocatore Tre"), "yes");
  await pick(page.getByLabel("Risposta di Giocatore Quattro"), "no");
  await page.getByRole("button", { name: "Salva la convocazione" }).click();
  await page.locator(".tu-toast", { hasText: "Salvato." }).first().waitFor({ timeout: 5000 });
  check(
    (await page.locator(".panel p.muted").first().textContent()).includes("4 convocati"),
    "convocazione salvata con le risposte",
  );
  // Extra players of this match only (22/11): called up, in the line-up, never in the roster.
  const guestsBox = page.locator("section[aria-label='Aggregati per questa partita']");
  await guestsBox.getByLabel("Nome dell'aggregato").fill("Aggregato Uno");
  await pick(guestsBox.getByLabel("Ruolo"), "Ala");
  await guestsBox.getByRole("button", { name: "+ Aggiungi l'aggregato" }).click();
  await guestsBox.locator("li", { hasText: "Aggregato Uno" }).waitFor({ timeout: 5000 });
  check(true, "aggregato aggiunto alla partita");
  // F1: the call-up as an image, square and tall, made on the device (no request while it is drawn and shared).
  const callupRequests = [];
  const onRequest = (r) => {
    if (!/^(data|blob):/.test(r.url())) callupRequests.push(r.url());
  };
  page.on("request", onRequest);
  await page.getByRole("button", { name: "Condividi come immagine" }).click();
  const callupDialog = page.getByRole("dialog", { name: "Convocazione come immagine" });
  await callupDialog.getByLabel("Ora del ritrovo").fill("14:15");
  const pngSize = (path) => {
    const b = readFileSync(path);
    return b.subarray(1, 4).toString() === "PNG" ? [b.readUInt32BE(16), b.readUInt32BE(20)] : [0, 0];
  };
  const callupShots = [];
  for (const format of ["Quadrata", "Verticale (storia)"]) {
    await callupDialog.getByText(format, { exact: true }).click();
    await page.waitForTimeout(300);
    const [file] = await Promise.all([
      page.waitForEvent("download", { timeout: 15_000 }),
      callupDialog.getByRole("button", { name: "Condividi" }).click(),
    ]);
    callupShots.push({ name: file.suggestedFilename(), size: pngSize(await file.path()) });
  }
  page.off("request", onRequest);
  check(
    callupShots[0].size.join("x") === "1080x1080" &&
      callupShots[1].size.join("x") === "1080x1920" &&
      callupShots.every((x) => /^Convocazione .+ \d{2}-\d{2}-\d{4}\.png$/.test(x.name)),
    `convocazione come immagine nei due formati (${callupShots.map((x) => `${x.name} ${x.size.join("x")}`).join(", ")})`,
  );
  check(
    callupRequests.length === 0,
    `convocazione come immagine senza richieste di rete (${callupRequests.join(", ")})`,
  );
  if (SHOTS) await callupDialog.screenshot({ path: `${SHOTS}/convocazione-immagine.png` });
  await callupDialog.getByRole("button", { name: "Chiudi" }).last().click();
  await page.getByRole("button", { name: /^Distinta/ }).click();
  await page.locator("option", { hasText: "Aggregato Uno" }).first().waitFor({ state: "attached", timeout: 5000 });
  check(true, "l'aggregato si può mettere in distinta");
  await page.getByRole("button", { name: "Proponi i titolari" }).click();
  check((await valueOf(page.getByLabel("Portiere"))) !== "", "titolari proposti: il portiere in porta");
  await page.getByRole("button", { name: "Salva la distinta" }).click();
  await page.locator(".tu-toast", { hasText: "Salvato." }).first().waitFor({ timeout: 5000 });
  await page.getByRole("link", { name: "Stampa la distinta" }).click();
  await page.getByRole("heading", { name: "Titolari" }).waitFor({ timeout: 5000 });
  check(true, "distinta stampabile");
  await page.getByRole("link", { name: "← Partite" }).click();
  await page.locator(".library-item").first().click();
  // Match plan (on the model of the coach's «Piano gara»): names, concepts, a board, penalty taker, PDF.
  await page.getByRole("button", { name: /^Piano gara/ }).click();
  await page.getByLabel("Testo del concetto 1").fill("Blocco compatto 4-4-1-1, aggressivi sulla seconda palla.");
  await page.getByRole("button", { name: "Dalla formazione" }).first().click();
  await page.locator("dialog.full trama-board-editor").waitFor({ timeout: 10_000 });
  await page.getByRole("button", { name: "Usa questo disegno" }).click();
  await page.getByLabel("Titolo dello schema").fill("Non possesso su rinvio dal fondo");
  await page.locator(".tu-lineup-player").first().click();
  await page.getByLabel(/^Nome breve di/).fill("Portierino");
  await page.getByLabel("Rigorista").check();
  await page.locator(".match-plan .tu-save.is-saved").waitFor({ timeout: 5000 });
  check(
    (await page.locator(".tu-card-media svg").count()) === 1 &&
      (await page.locator(".tu-lineup").textContent()).includes("PORTIERINO") &&
      (await page.locator("section[aria-label='Rigoristi'] li").count()) === 1,
    "piano gara salvato da solo: schema di Trama Board, nome breve sul campo, rigorista",
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-piano-gara.png`, fullPage: true });
  const [planFile] = await Promise.all([
    page.waitForEvent("download", { timeout: 30_000 }),
    page.getByRole("button", { name: "Scarica il PDF" }).click(),
  ]);
  check(
    (await import("node:fs"))
      .readFileSync(await planFile.path())
      .subarray(0, 4)
      .toString() === "%PDF" && /^Piano gara .+\.pdf$/.test(planFile.suggestedFilename()),
    `PDF del piano gara: ${planFile.suggestedFilename()}`,
  );
  if (SHOTS) await planFile.saveAs(`${SHOTS}/piano-gara.pdf`);
  check(
    (await page.locator(".tu-steps .tu-step").count()) === 4 && (await page.locator(".tu-step.is-done").count()) >= 2,
    "i quattro passi della partita in testa, convocazione e distinta fatte",
  );
  await page.getByRole("button", { name: /^Risultato/ }).click();
  await page.getByLabel("Gol fatti", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Più gol subiti" }).click();
  await page.getByRole("button", { name: "Più gol subiti" }).click();
  await page.getByRole("button", { name: "Minuti ai titolari" }).click();
  check(
    (await page.getByLabel("Minuti di Giocatore Cinque").inputValue()) === "90" &&
      (await page.getByLabel("Minuti di Giocatore Tre").inputValue()) === "",
    "«Minuti ai titolari» scrive i 90 minuti ai titolari, non alla panchina",
  );
  await page.getByLabel("Minuti di Giocatore Tre").fill("90");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-risultato.png`, fullPage: true });
  await page.getByLabel("Gol di Giocatore Tre", { exact: true }).fill("2");
  await page.getByLabel("Espulsione di Giocatore Sei").check();
  await page.getByRole("button", { name: "Salva il risultato" }).click();
  await page.locator(".tu-toast", { hasText: "Salvato." }).first().waitFor({ timeout: 5000 });
  await page.locator(".library-item", { hasText: "2–1" }).first().waitFor({ timeout: 5000 });
  check(true, "risultato sulla partita");
  // The match report: result, who played, goals and cards on one printable page.
  await page.getByRole("link", { name: "Report della partita" }).click();
  await page.locator(".report-score").waitFor({ timeout: 5000 });
  const reportRow = page.locator(".report-table tr", { hasText: "Giocatore Tre" });
  check(
    /2\s*–\s*1/.test(await page.locator(".report-score").textContent()) &&
      (await reportRow.textContent()).includes("90") &&
      (await page.locator(".report-table tr", { hasText: "Giocatore Sei" }).textContent()).includes("●"),
    "report della partita con risultato, minuti, gol ed espulsione",
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-report.png`, fullPage: true });
  await page.getByRole("link", { name: "← Partite" }).click();
  await page.locator(".tu-steps").waitFor({ timeout: 5000 });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-partite.png`, fullPage: true });
  await nav.getByRole("tab", { name: "Classifica e squalifiche" }).click();
  const susp = page.getByRole("list", { name: "Squalifiche" }).locator("li", { hasText: "Giocatore Sei" });
  await susp.waitFor({ timeout: 5000 });
  check((await susp.textContent()).includes("espulsione"), "squalifica proposta dopo l'espulsione");
  await susp.getByRole("button", { name: "Registra la squalifica" }).click();
  await page.getByText("Nessuna squalifica da registrare.").waitFor({ timeout: 5000 });
  check(true, "squalifica registrata come disponibilità");
  // F3: season statistics; the squad's totals are the sum of the match reports (figures and minutes of the matches).
  await nav.getByRole("tab", { name: "Statistiche" }).click();
  const statsTable = page.getByRole("table", { name: "Giocatori" });
  await statsTable.locator("tr", { hasText: "Giocatore Tre" }).waitFor({ timeout: 5000 });
  const statsCells = async (who) =>
    (await statsTable.locator("tr", { hasText: who }).locator("td").allTextContents()).map((x) => x.trim());
  const treCells = await statsCells("Giocatore Tre");
  const fromReports = await page.evaluate(async () => {
    const c = window.tramaTestCore;
    const team = (await c.listTeams()).find((t) => t.name === "U19 Prova");
    const ids = new Set((await c.listPlayers(team.id)).map((p) => p.id));
    const matches = (await c.listEvents(team.id)).filter((e) => e.kind === "match").map((e) => e.id);
    const figures = (await c.listMatchPlayers(matches)).filter((f) => ids.has(f.playerId));
    const minutes = (await c.listAttendanceFor(matches))
      .filter((a) => ids.has(a.playerId))
      .reduce((s, a) => s + (a.minutes ?? 0), 0);
    const sum = (k) => figures.reduce((s, f) => s + Number(f[k]), 0);
    return `${minutes} minuti, ${sum("goals")} gol, ${sum("assists")} assist, ${sum("yellow")} ammonizioni, ${sum("red")} espulsioni`;
  });
  const statsTotals = await page.getByText("Totale della rosa:").textContent();
  check(
    treCells.includes("90") && treCells.includes("2") && statsTotals.includes(fromReports),
    `statistiche di stagione: minuti e gol, totali uguali ai report (${statsTotals} | ${fromReports})`,
  );
  check(
    (await statsTable.locator("tr", { hasText: "Giocatore Sei" }).textContent()).includes("Squalificato") &&
      (await page.getByRole("list", { name: "Da tenere d'occhio" }).textContent()).includes("Giocatore Sei"),
    "il giocatore squalificato è in evidenza nelle statistiche",
  );
  check(
    (await page.locator(".tu-stat", { hasText: "Punti" }).textContent()).startsWith("3"),
    "punti della squadra dal risultato",
  );
  await pick(page.getByLabel("Ordina per"), "Gol");
  check(
    (await statsTable.locator("tbody tr").first().textContent()).includes("Giocatore Tre"),
    "statistiche ordinate per gol",
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-statistiche.png`, fullPage: true });
  await nav.getByRole("tab", { name: "Classifica e squalifiche" }).click();
  // Parity with TrainMind: the league table, copied by the coach, and the position in the week (same page).
  await page.getByRole("button", { name: "Inserisci la classifica" }).click();
  await page.getByRole("button", { name: "Aggiungi una squadra" }).click();
  await page.getByLabel("Squadra 2", { exact: true }).fill("Squadra Alfa");
  await page.getByLabel("Pt · Squadra Alfa").fill("22");
  await page.getByLabel("Pt · ", { exact: false }).first().fill("7");
  await page.getByLabel("Aggiornata").fill("Dopo la 10ª giornata");
  await page.getByRole("button", { name: "Salva la classifica" }).click();
  const standings = page.getByRole("table", { name: "Classifica" });
  await standings.locator("tr.is-highlight").waitFor({ timeout: 5000 });
  check(
    (await standings.locator("tbody tr").first().textContent()).includes("Squadra Alfa"),
    "classifica salvata e ordinata per punti",
  );
  await nav.getByRole("link", { name: "Train" }).click();
  await page.getByText("In classifica: 2ª con 7 punti").waitFor({ timeout: 5000 });
  check(true, "la posizione in classifica compare nella settimana");
  // «Oggi»: the page shared by the products, with what is open and the next match.
  await nav.getByRole("link", { name: "Oggi" }).click();
  await page.getByRole("region", { name: "Da fare" }).waitFor({ timeout: 10_000 });
  check(
    (await page.getByRole("region", { name: "Prossima partita" }).textContent()).includes("Avversaria") &&
      (await page.getByRole("region", { name: "Chi c'è" }).textContent()).includes("in rosa") &&
      (await page.getByRole("region", { name: "Lavagne recenti" }).locator("svg").count()) >= 1,
    "Oggi: prossima partita, chi c'è e lavagne recenti in una pagina",
  );
  check(
    (await page.locator("ul[aria-label='Cose da fare aperte'] li").count()) >= 1,
    "Oggi: l'elenco delle cose da fare porta ai prodotti",
  );
  // «Da fare» you can manage (24/11): written tasks, put off to tomorrow, ignored; «Apri» opens the thing itself.
  const todo = page.getByRole("region", { name: "Da fare" });
  await todo.getByLabel("Nuova cosa da fare").fill("Chiamare il magazziniere");
  await todo.getByRole("button", { name: "Aggiungi" }).click();
  await todo.getByText("Chiamare il magazziniere").waitFor({ timeout: 5000 });
  await todo.getByRole("button", { name: "Altre azioni: Chiamare il magazziniere" }).click();
  await page.getByRole("menuitem", { name: "Rimanda a domani" }).click();
  await todo.getByRole("button", { name: /^Rimandate e nascoste/ }).waitFor({ timeout: 5000 });
  check(
    !(await todo.locator("ul[aria-label='Cose da fare aperte']").textContent()).includes("Chiamare il magazziniere"),
    "Oggi: un promemoria rimandato a domani esce dall'elenco",
  );
  await todo.getByRole("button", { name: /^Rimandate e nascoste/ }).click();
  await todo.getByRole("button", { name: "Fallo oggi" }).click();
  await todo.getByRole("checkbox", { name: "Segna come fatto: Chiamare il magazziniere" }).click();
  await page.waitForTimeout(300);
  check(
    !(await todo.textContent()).includes("Chiamare il magazziniere"),
    "Oggi: un promemoria riportato a oggi e spuntato sparisce",
  );
  const autoRows = todo.locator("ul[aria-label='Cose da fare aperte'] li:has(a)");
  const autoBefore = await autoRows.count();
  if (autoBefore) {
    const name = await autoRows.first().locator(".tu-row-title").textContent();
    await autoRows
      .first()
      .getByRole("button", { name: `Altre azioni: ${name}` })
      .click();
    await page.getByRole("menuitem", { name: "Ignora" }).click();
    await page.waitForFunction(
      (n) =>
        document.querySelectorAll('[aria-label="Da fare"] ul[aria-label="Cose da fare aperte"] li:has(a)').length < n,
      autoBefore,
    );
    check(true, "Oggi: una voce ignorata esce dall'elenco");
    const showLater = todo.getByRole("button", { name: /^Rimandate e nascoste/ });
    if (await showLater.count()) await showLater.click();
    await todo.getByRole("button", { name: "Riporta" }).first().click();
    await page.waitForFunction(
      (n) =>
        document.querySelectorAll('[aria-label="Da fare"] ul[aria-label="Cose da fare aperte"] li:has(a)').length >= n,
      autoBefore,
    );
    check(true, "Oggi: una voce ignorata si riporta tra le cose da fare");
    const href = await autoRows.first().getByRole("link", { name: "Apri" }).getAttribute("href");
    await autoRows.first().getByRole("link", { name: "Apri" }).click();
    if (/^#\/partite\/partita\//.test(href)) {
      await page.locator(".tu-match-hero").waitFor({ timeout: 5000 });
      const step = { convocazione: "Convocazione", distinta: "Distinta", piano: "Piano gara", risultato: "Risultato" }[
        href.split("/").at(-1)
      ];
      check(
        (await page.locator('[aria-current="step"]').textContent()).includes(step),
        `Oggi: «Apri» porta alla partita e al suo passo (${href})`,
      );
    } else if (/^#\/settimana\/seduta\//.test(href)) {
      await page.locator(".tu-sheet").waitFor({ timeout: 5000 });
      check(true, `Oggi: «Apri» porta alla seduta (${href})`);
      await page.keyboard.press("Escape");
    } else if (/^#\/settimana\/dopo-partita\//.test(href)) {
      await page.getByRole("dialog", { name: /partita/i }).waitFor({ timeout: 5000 });
      check(true, "Oggi: «Apri» apre il dopo-partita");
      await page.keyboard.press("Escape");
    }
    await nav.getByRole("link", { name: "Oggi" }).click();
    await page.getByRole("region", { name: "Da fare" }).waitFor({ timeout: 10_000 });
  }
  // Identity 3.0 (I5, «il filo»): the week as one thread with its seven days, no stat tiles in Oggi.
  const thread = page.getByRole("region", { name: "La settimana" });
  check(
    (await thread.locator(".tu-profile-day").count()) === 7 &&
      (await thread.locator(".tu-profile-knot").count()) === 7 &&
      (await page.locator(".today .tu-stat").count()) === 0 &&
      (await thread.textContent()).includes("UA su"),
    "Oggi: la settimana come filo di sette giorni con i numeri accanto, nessuna tessera",
  );
  // One click from Oggi to a session (plan 2.0, T5): the day of the thread opens it.
  const stripSession = page.locator('a.tu-profile-link[href^="#/settimana/seduta/"]').first();
  check((await stripSession.count()) === 1, "Oggi: i giorni con una seduta portano alla seduta");
  if (await stripSession.count()) {
    await stripSession.click();
    await page.locator(".tu-sheet").waitFor({ timeout: 5000 });
    check(true, "da Oggi la seduta si apre con un clic");
    await page.keyboard.press("Escape");
    // The address of a session on «Dopo» (24/11, from «Da fare»): the panel opens on attendance and RPE.
    await nav.getByRole("link", { name: "Oggi" }).click();
    // Settimana has the thread's links too: read the address once Oggi is on screen.
    await page.getByRole("region", { name: "Da fare" }).waitFor({ timeout: 10_000 });
    const stripHref = await page.locator('a.tu-profile-link[href^="#/settimana/seduta/"]').first().getAttribute("href");
    await page.evaluate((h) => (location.hash = h), `${stripHref}/dopo`);
    await page.locator(".tu-sheet").getByText("Presenze e RPE").first().waitFor({ timeout: 5000 });
    check(true, "un collegamento a una seduta apre direttamente presenze e RPE");
    await page.keyboard.press("Escape");
    await nav.getByRole("link", { name: "Oggi" }).click();
    await page.getByRole("region", { name: "Da fare" }).waitFor({ timeout: 10_000 });
  }
  if (SHOTS) {
    await page.waitForTimeout(600); // the page has finished coming in
    await page.screenshot({ path: `${SHOTS}/app-oggi.png`, fullPage: true });
  }

  // ── The shell (plan 2.0, T4): ⌘K reaches every page, nothing floats over the content ──
  await page.keyboard.press("Control+K");
  const palette = page.getByRole("dialog", { name: "Trova e apri" });
  await palette.waitFor({ timeout: 5000 });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/app-cerca.png` });
  const options = await palette.getByRole("option").allTextContents();
  const pages = ["Oggi", "Settimana", "Stagione", "Metodo e modello", "Libreria", "Partite"];
  pages.push("Statistiche", "Classifica e squalifiche", "Rosa", "Calendario", "Staff", "Lavagne");
  const missing = pages.filter((p) => !options.some((o) => o.startsWith(p)));
  check(missing.length === 0, `⌘K raggiunge ogni pagina della suite ${missing.join(", ")}`);
  check(
    options.some((o) => o.startsWith("Giocatore Tre")),
    "⌘K trova anche i giocatori della squadra (scheda del giocatore)",
  );
  await palette.getByRole("combobox").fill("squalif");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => location.hash === "#/partite/classifica");
  check(!(await palette.isVisible()), "Invio apre la pagina scelta e chiude ⌘K");
  await nav.getByRole("button", { name: /^Cerca/ }).click();
  await palette.waitFor({ timeout: 5000 });
  await page.keyboard.press("Escape");
  check(!(await palette.isVisible()), "«Cerca» nella colonna apre ⌘K, Esc lo chiude");
  // Fixed elements: only the rail, the docked assistant, the side panel and the toasts (no floating buttons).
  const floating = await page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .filter((e) => getComputedStyle(e).position === "fixed" && e.getBoundingClientRect().width > 0)
      .filter((e) => !e.closest(".tu-rail, .tu-assistant, .tu-sheet, .tu-toasts, .tu-drawer, dialog"))
      .map((e) => e.className),
  );
  check(floating.length === 0, `nessun elemento flottante sopra i contenuti ${floating.join(", ")}`);

  // ── Phone (390 px): no page scrolls sideways (T1 of the 2.0 plan), every section with data in it ──
  await page.setViewportSize({ width: 390, height: 844 });
  const phonePages = [
    ["oggi", "#/oggi"],
    ["settimana", "#/settimana"],
    ["stagione", "#/settimana/stagione"],
    ["metodo", "#/settimana/metodo"],
    ["libreria", "#/settimana/libreria"],
    ["partite", "#/partite"],
    ["classifica", "#/partite/classifica"],
    ["squalifiche", "#/partite/squalifiche"],
    ["rosa", "#/squadra"],
    ["calendario", "#/squadra/calendario"],
    ["staff", "#/squadra/staff"],
    ["lavagne", "#/"],
  ];
  const sideways = [];
  // E1: one page header in every page, and its title never in capitals (the 2.0 rule: lower case).
  const loudTitles = [];
  const condensedPages = new Set();
  const threadPages = [];
  for (const [name, hash] of phonePages) {
    await page.evaluate((h) => (location.hash = h), hash);
    await page.waitForTimeout(600);
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (extra > 0) sideways.push(`${name} (+${extra} px)`);
    const title = await page.evaluate(() => {
      const h = document.querySelector("h1.tu-page-title");
      if (!h) return { missing: true };
      const shown = getComputedStyle(h).textTransform === "uppercase" ? h.textContent.toUpperCase() : h.textContent;
      return { text: h.textContent, loud: /\p{L}{2}/u.test(shown) && shown === shown.toUpperCase() };
    });
    if (title.missing || title.loud) loudTitles.push(`${name}: ${title.missing ? "senza PageHeader" : title.text}`);
    for (const c of await condensedOutside(page)) condensedPages.add(`${name}: ${c}`);
    if (name === "oggi" || name === "settimana") {
      const shape = await page.evaluate(() => ({
        tiles: document.querySelectorAll(".tu-stat").length,
        thread: document.querySelectorAll(".tu-profile-knot").length,
      }));
      if (shape.tiles || !shape.thread) threadPages.push(`${name}: ${shape.tiles} tessere, ${shape.thread} nodi`);
    }
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/phone-${name}.png`, fullPage: true });
  }
  check(threadPages.length === 0, `a 390 px Oggi e Settimana col filo e senza tessere ${threadPages.join(", ")}`);
  check(
    condensedPages.size === 0,
    `a 390 px condensato solo nei posti ammessi (cifre, giorni MD, banner, marchio) ${[...condensedPages].slice(0, 12).join(" | ")}`,
  );
  check(sideways.length === 0, `a 390 px nessuna pagina scorre in orizzontale ${sideways.join(", ")}`);
  check(
    loudTitles.length === 0,
    `ogni pagina ha l'intestazione della suite con il titolo in minuscolo ${loudTitles.join(", ")}`,
  );
  // E5: with 24 players the roster on a phone is a list of compact rows (number, name, today), ≤ 56 px each, that
  // open on a tap; the page stays under 4,000 px. The extra players go away afterwards.
  const extraPlayers = await page.evaluate(async () => {
    const c = window.tramaTestCore;
    const team = (await c.listTeams()).find((t) => t.name === "U19 Prova");
    const have = (await c.listPlayers(team.id)).length;
    const ids = [];
    for (let n = have; n < 24; n++)
      ids.push(
        (await c.createPlayer(team.id, { lastName: `Riserva ${n + 1}`, number: n + 1, positions: ["Centrocampista"] }))
          .id,
      );
    return ids;
  });
  await page.evaluate(() => (location.hash = "#/oggi"));
  await page.waitForTimeout(300);
  await page.evaluate(() => (location.hash = "#/squadra"));
  await page.getByRole("table", { name: "Rosa" }).getByText("Riserva 24").waitFor({ timeout: 5000 });
  const rosterPhone = await page.evaluate(() => ({
    height: document.documentElement.scrollHeight,
    rows: [...document.querySelectorAll(".tu-table--details tbody tr")].map((r) => r.getBoundingClientRect().height),
  }));
  check(
    rosterPhone.rows.length === 24 && Math.max(...rosterPhone.rows) <= 56 && rosterPhone.height < 4000,
    `a 390 px la rosa di 24 giocatori sta in righe da ≤ 56 px e la pagina è sotto i 4.000 px (${rosterPhone.height} px, riga più alta ${Math.max(...rosterPhone.rows)} px)`,
  );
  const openRow = page.getByRole("button", { name: "Dettagli: Riserva 24" });
  await openRow.click();
  const roleShown = await page
    .getByRole("table", { name: "Rosa" })
    .locator("tr.is-open td[data-label='Ruolo']")
    .isVisible();
  check(
    (await openRow.getAttribute("aria-expanded")) === "true" && roleShown,
    "un tocco apre la riga del giocatore con ruolo, presenze e azioni",
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/phone-rosa-24.png`, fullPage: true });
  await openRow.click();
  await page.evaluate(async (ids) => {
    for (const id of ids) await window.tramaTestCore.deletePlayer(id);
  }, extraPlayers);
  await page.evaluate(() => (location.hash = "#/oggi"));
  await page.waitForTimeout(300);
  if (SHOTS) {
    await page.locator(".tu-strip").getByRole("button", { name: "Assistente" }).click();
    await page.locator(".tu-assistant").waitFor({ timeout: 5000 });
    await page.screenshot({ path: `${SHOTS}/phone-assistente.png` });
    await page.locator(".tu-assistant").getByRole("button", { name: "Chiudi" }).click();
  }

  // Identity 3.0 (I0): the same pages at 1280 px in the dark theme, next to phone-*.png (390, dark) and t11/ (light).
  if (SHOTS) {
    await page.setViewportSize({ width: 1280, height: 860 });
    for (const [name, hash] of phonePages) {
      await page.evaluate((h) => (location.hash = h), hash);
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${SHOTS}/desk-${name}.png`, fullPage: true });
    }
    await page.setViewportSize({ width: 390, height: 844 });
  }

  // ── Phone, iPad and desk in the light theme (plan 2.0, T11): no sideways scroll, text contrast ≥ 4.5:1
  // (3:1 for large text), touch targets ≥ 44 px on phone and iPad. Comparison screenshots in SHOTS/t11.
  await page.evaluate(() => {
    localStorage.setItem("trama.theme", "light");
    document.documentElement.dataset.theme = "light";
  });
  const a11yPages = phonePages.filter(([name]) => name !== "squalifiche");
  const lowContrast = new Set();
  const smallTargets = new Set();
  const loudActions = [];
  const scrolls = [];
  const condensedDesk = new Set();
  let textsChecked = 0;
  for (const width of [390, 820, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 820 ? 1180 : 860 });
    for (const [name, hash] of a11yPages) {
      await page.evaluate((h) => (location.hash = h), hash);
      await page.waitForTimeout(600);
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (extra > 0) scrolls.push(`${name}@${width} (+${extra} px)`);
      if (width === 1280) for (const c of await condensedOutside(page)) condensedDesk.add(`${name}: ${c}`);
      if (SHOTS) {
        mkdirSync(`${SHOTS}/t11`, { recursive: true });
        await page.screenshot({ path: `${SHOTS}/t11/${name}-${width}.png`, fullPage: true });
      }
      if (width === 1280) {
        const amber = await amberControls(page);
        if (amber.length > 1) loudActions.push(`${name}: ${amber.join(" · ")}`);
      }
      const report = await page.evaluate((touch) => {
        // «rgb(r g b / a)» or, from color-mix(), «color(srgb r g b / a)» with channels from 0 to 1.
        const rgb = (s) => {
          const n = (s.match(/[\d.]+/g) ?? []).map(Number);
          if (!s.startsWith("color(")) return n;
          return [n[0] * 255, n[1] * 255, n[2] * 255, n[3] ?? 1];
        };
        const lum = ([r, g, b]) => {
          const ch = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
          return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
        };
        const ratio = (a, b) => {
          const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
          return (hi + 0.05) / (lo + 0.05);
        };
        // The colour behind an element: the first ancestor with an opaque background (gradients and images skipped).
        const behind = (el) => {
          for (let e = el; e; e = e.parentElement) {
            const cs = getComputedStyle(e);
            if (cs.backgroundImage !== "none") return null;
            const c = rgb(cs.backgroundColor);
            if (c.length >= 3 && (c[3] ?? 1) >= 0.95) return c;
          }
          return rgb(getComputedStyle(document.body).backgroundColor);
        };
        const visible = (el) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && Number(cs.opacity) > 0.5;
        };
        const low = [];
        let texts = 0;
        for (const el of document.querySelectorAll("body *")) {
          if (
            el.closest("svg, canvas, trama-board-editor, trama-board-player, [aria-hidden='true'], :disabled, .pitch")
          )
            continue;
          const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
          if (!own || !visible(el)) continue;
          const cs = getComputedStyle(el);
          const fg = rgb(cs.color);
          if ((fg[3] ?? 1) < 0.95) continue;
          const bg = behind(el);
          if (!bg) continue;
          texts++;
          const size = parseFloat(cs.fontSize);
          const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
          const r = ratio(fg, bg);
          if (r < (large ? 3 : 4.5))
            low.push(
              `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} «${el.textContent.trim().slice(0, 24)}» ${r.toFixed(2)}`,
            );
        }
        const small = [];
        if (touch)
          for (const el of document.querySelectorAll(
            "main button, main a.tu-btn, main .tu-input, main select, .tu-tab, .tu-segment, .tu-rail a, .tu-rail button, .tu-strip a, .tu-strip button",
          )) {
            if (!visible(el) || el.closest("trama-board-editor, .tu-table td.is-num, dialog:not([open])")) continue;
            const r = el.getBoundingClientRect();
            if (r.height < 44 && r.width < 44)
              small.push(
                `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} «${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 20)}» ${Math.round(r.width)}×${Math.round(r.height)}`,
              );
            else if (r.height < 44 && el.matches(".tu-btn, .tu-input, .tu-tab, .tu-segment, select"))
              small.push(
                `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} «${(el.textContent || "").trim().slice(0, 20)}» h ${Math.round(r.height)}`,
              );
          }
        return { low, small, texts };
      }, width < 1280);
      textsChecked += report.texts;
      for (const x of report.low) lowContrast.add(`${name}@${width}: ${x}`);
      for (const x of report.small) smallTargets.add(`${name}@${width}: ${x}`);
    }
  }
  check(scrolls.length === 0, `a 390, 820 e 1280 px, tema chiaro, nessuna pagina scorre di lato ${scrolls.join(", ")}`);
  check(
    condensedDesk.size === 0,
    `a 1280 px condensato solo nei posti ammessi ${[...condensedDesk].slice(0, 12).join(" | ")}`,
  );
  check(textsChecked > 1000, `contrasto misurato su ${textsChecked} testi`);
  check(
    lowContrast.size === 0,
    `contrasto del testo ≥ 4,5:1 (3:1 per il testo grande) ${[...lowContrast].slice(0, 15).join(" | ")}`,
  );
  check(smallTargets.size === 0, `bersagli ≥ 44 px su telefono e iPad ${[...smallTargets].slice(0, 15).join(" | ")}`);
  check(loudActions.length === 0, `al massimo un pulsante ambra per schermata ${loudActions.join(" | ")}`);
  await page.evaluate(() => {
    localStorage.removeItem("trama.theme");
    document.documentElement.dataset.theme = "dark";
  });
  await page.setViewportSize({ width: 1280, height: 860 });
  // An organisation with Board only (the free plan has Train since 24/11): the restore says what it leaves out.
  await page.evaluate(() =>
    localStorage.setItem("trama.memory.grants", JSON.stringify([{ module: "board", tier: "free" }])),
  );

  // ── Import of a TrainMind classic backup (block 4), compared with TrainMind's numbers ──
  await page.goto(`http://localhost:${PORT}/#/squadra`);
  await page.reload();
  await page.getByRole("heading", { name: "Importa da TrainMind classic" }).waitFor({ timeout: 5000 });
  await page
    .getByLabel("Scegli il backup di TrainMind (.json)")
    .setInputFiles(new URL("./fixtures/trainmind-backup.json", import.meta.url).pathname);
  await page.getByText("3 giocatori, 1 partite, 2 allenamenti").waitFor({ timeout: 5000 });
  check(true, "il backup di TrainMind si legge: riepilogo prima di importare");
  await page.getByRole("button", { name: "Importa", exact: true }).click();
  await page.getByText("Presenze e carichi coincidono con quelli di TrainMind classic.").waitFor({ timeout: 10000 });
  check(
    (await page.locator("tr.is-warn").count()) === 0,
    "dopo l'importazione presenze e carichi coincidono con TrainMind",
  );
  await page.getByRole("button", { name: "Vai alla squadra" }).click();
  await page.locator(".tu-eyebrow", { hasText: "Juniores Prova" }).waitFor({ timeout: 5000 });
  check((await page.locator("table.tu-table tbody tr").count()) === 3, "squadra importata con la sua rosa");
  // The backup downloaded before comes back as a new team (never over the one there).
  await page.getByRole("button", { name: "Importa o ripristina" }).click();
  await page.getByLabel("File del backup (.json)").setInputFiles(backupPath);
  await page.getByText(/giocatori · \d+ eventi in calendario · \d+ sedute/).waitFor({ timeout: 5000 });
  await page.getByRole("button", { name: "Ripristina come squadra nuova" }).click();
  await page.getByText("Ripristinata: «U19 Prova (ripristino)» è la squadra attiva.").waitFor({ timeout: 30_000 });
  check(
    (await page.getByText("Alcune parti non sono state ripristinate:").count()) === 1,
    "senza Trama Train attivo il ripristino dice cosa lascia fuori",
  );
  await page.getByRole("button", { name: "Vai alla squadra" }).click();
  await page.locator(".tu-eyebrow", { hasText: "U19 Prova (ripristino)" }).waitFor({ timeout: 5000 });
  check(
    (await page.locator("table.tu-table tbody tr").count()) >= 4,
    "backup di Trama ripristinato come squadra nuova, con la sua rosa",
  );
  // F2: 20 rows pasted from a spreadsheet (tabs, no header) become 20 players of the active team; pasting them again
  // adds nobody (same surname, name and year).
  const rosterBefore = await page.locator("table.tu-table tbody tr").count();
  const pastedRoster = Array.from(
    { length: 20 },
    (_, i) => `Foglio${i + 1}\tProva\t${i + 30}\t${["P", "DC", "CC", "ATT"][i % 4]}\tdx\t12/03/2009`,
  ).join("\n");
  await page.getByRole("button", { name: "Importa o ripristina" }).click();
  await page.getByLabel("Incolla qui le righe").fill(pastedRoster);
  await page.getByRole("button", { name: "Aggiungi 20 giocatori" }).waitFor({ timeout: 5000 });
  check(
    (await page.getByText("Delle date di nascita si tiene solo l'anno.").count()) === 1 &&
      (await valueOf(page.getByRole("combobox", { name: /Colonna 1/ }))) === "lastName" &&
      (await valueOf(page.getByRole("combobox", { name: /Colonna 4/ }))) === "role",
    "rosa incollata: colonne riconosciute senza intestazione, solo l'anno delle date",
  );
  check((await amberControls(page)).length === 1, "importazione della rosa: una sola azione ambra");
  await page.getByRole("button", { name: "Aggiungi 20 giocatori" }).click();
  await page.getByText(/^20 giocatori aggiunti alla rosa di U19 Prova \(ripristino\)\./).waitFor({ timeout: 30_000 });
  await page.getByRole("button", { name: "Vai alla rosa" }).click();
  await page.waitForFunction(
    (n) => document.querySelectorAll("table.tu-table tbody tr").length === n,
    rosterBefore + 20,
    {
      timeout: 5000,
    },
  );
  check(true, "20 giocatori incollati da un foglio sono in rosa");
  await page.getByRole("button", { name: "Importa o ripristina" }).click();
  await page.getByLabel("Incolla qui le righe").fill(pastedRoster);
  await page.getByText(/20 giocatori sono già in rosa/).waitFor({ timeout: 5000 });
  check(
    (await page.getByRole("button", { name: /^Aggiungi \d+ giocator/ }).count()) === 0,
    "la stessa rosa incollata di nuovo non aggiunge nessuno",
  );
  await page.reload();
  // Installable app: manifest from the tokens and the service worker of the built app.
  const pwa = await page.evaluate(async () => {
    const manifest = await (await fetch("./manifest.webmanifest")).json();
    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((r) => setTimeout(() => r(null), 20000)),
    ]);
    return { name: manifest.name, display: manifest.display, sw: !!reg };
  });
  check(
    pwa.name === "Trama Football" && pwa.display === "standalone" && pwa.sw,
    "app installabile con il service worker",
  );
  // C6: without network the cache holds everything the field mode loads (its chunk and what it imports), while the
  // heavy chunks loaded on request (PDF, video) entered the cache when they were first used above.
  const graph = JSON.parse(
    (await import("node:fs")).readFileSync(new URL("../dist/.vite/manifest.json", import.meta.url)),
  );
  const needed = new Set();
  const walk = (key) => {
    const c = graph[key];
    if (!c || needed.has(c.file)) return;
    needed.add(c.file);
    for (const css of c.css ?? []) needed.add(css);
    for (const i of c.imports ?? []) walk(i);
  };
  walk("index.html");
  walk(Object.keys(graph).find((k) => k.endsWith("src/modules/train/TrainPage.tsx")));
  // What the service worker answers without network: the files in its cache.
  const offline = await page.evaluate(
    async (files) => {
      const missing = [];
      for (const f of files)
        if (!(await caches.match(new URL(`./${f}`, location.href).href, { ignoreVary: true }))) missing.push(f);
      const cached = (await Promise.all((await caches.keys()).map(async (k) => (await caches.open(k)).keys())))
        .flat()
        .map((r) => new URL(r.url).pathname);
      return { missing, cached };
    },
    [...needed],
  );
  check(
    needed.size > 5 && offline.missing.length === 0,
    `senza rete la modalità campo ha nella cache tutto ciò che carica (${needed.size} file${offline.missing.length ? `, mancano ${offline.missing.join(", ")}` : ""})`,
  );
  check(
    offline.cached.some((p) => /\/assets\/pdf-/.test(p)) &&
      offline.cached.some((p) => /\/assets\/(muxer|video\.worker)-/.test(p)),
    "PDF e video entrano nella cache alla prima richiesta, non all'installazione",
  );
  // ── Plans and purchase (docs/PIANO_VENDITA.md V3–V5), selling on in a sandbox pretended without an account backend:
  // a fake Paddle.js served in place of Paddle's CDN records the checkout; the rights change as if the webhook arrived.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const shop = await ctx.newPage();
    const shopErrors = [];
    shop.on("pageerror", (e) => shopErrors.push(e.message));
    shop.on("console", (m) => m.type() === "error" && shopErrors.push(m.text()));
    await ctx.addInitScript(() => {
      addEventListener("securitypolicyviolation", (e) => console.error(`CSP: ${e.effectiveDirective} ${e.blockedURI}`));
    });
    await shop.route("https://cdn.paddle.com/**", (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body: `window.__paddle = { opened: [] };
          window.Paddle = {
            Environment: { set: (e) => (window.__paddle.env = e) },
            Initialize: (o) => { window.__paddle.token = o.token; window.__paddle.cb = o.eventCallback; },
            Checkout: { open: (o) => window.__paddle.opened.push(o) },
            PricePreview: async (r) => ({ data: { details: { lineItems: r.items.map((i) => ({
              price: { id: i.priceId }, formattedTotals: { total: i.priceId.endsWith("year") ? "€ 39,00" : "€ 4,99" } })) } } }),
          };`,
      }),
    );
    // Selling off: the page of the plans is off and Squadra › Staff has no «Piano».
    await shop.goto(`http://localhost:${PORT}/#/piani`);
    await shop.getByRole("heading", { name: "Sezione non attiva" }).waitFor({ timeout: 5000 });
    check(true, "vendita spenta: la pagina dei piani non è attiva");
    await shop.evaluate(() => {
      localStorage.setItem("trama.memory.paddle", "sandbox");
      localStorage.setItem(
        "trama.memory.paddle.prices",
        JSON.stringify({ "trama-board-pro-monthly": "pri_01e2emonth", "trama-board-pro-yearly": "pri_01e2eyear" }),
      );
    });
    await shop.reload();
    await shop.getByRole("heading", { name: "Piani", level: 1 }).waitFor({ timeout: 5000 });
    await shop.getByText("€ 39,00").waitFor({ timeout: 5000 });
    check(
      (await shop.evaluate(() => window.__paddle.env)) === "sandbox",
      "vendita accesa: Paddle.js in sandbox, prezzo annuale di Paddle per il paese del cliente",
    );
    await shop.getByRole("radiogroup", { name: "Fatturazione" }).getByText("Mensile", { exact: true }).click();
    await shop.getByText("€ 4,99").waitFor({ timeout: 5000 });
    await shop.getByRole("button", { name: "Passa a Trama Board Pro" }).click();
    await shop.waitForFunction(() => window.__paddle.opened.length === 1, null, { timeout: 5000 });
    const opened = await shop.evaluate(() => window.__paddle.opened[0]);
    check(
      opened.items[0].priceId === "pri_01e2emonth" && /^[0-9a-f-]{36}$/.test(opened.customData.org_id),
      "il checkout si apre sul prezzo mensile con l'organizzazione in customData",
    );
    // The webhook «arrives» while the app waits: the rights are read again until Pro shows.
    await shop.evaluate(() => {
      window.__paddle.cb({ name: "checkout.completed", data: { transaction_id: "txn_01" } });
      setTimeout(
        () =>
          window.tramaTestCore.setGrants([
            { module: "board", tier: "pro" },
            { module: "train", tier: "free" },
          ]),
        2500,
      );
    });
    await shop.getByText("Attivazione in corso…").waitFor({ timeout: 3000 });
    await shop.getByText("Trama Board Pro è attivo.").waitFor({ timeout: 10_000 });
    check(true, "dopo il pagamento «Attivazione in corso…», poi Trama Board Pro attivo");
    check(
      (await shop.getByRole("region", { name: "Trama Board Pro" }).getByText("Il tuo piano").count()) === 1 &&
        (await shop.getByRole("button", { name: "Passa a Trama Board Pro" }).count()) === 0,
      "con Pro attivo la pagina lo mostra come piano attuale, senza «Passa a»",
    );
    check(
      shopErrors.length === 0,
      `nessun errore né violazione della CSP nella pagina dei piani ${JSON.stringify(shopErrors)}`,
    );
    await ctx.close();
  }
  check(nativeDialogs.length === 0, `nessun dialogo nativo del browser ${nativeDialogs.join("; ")}`);
  check(
    cspErrors().length === 0,
    `nessuna violazione della Content-Security-Policy di vercel.json ${JSON.stringify(cspErrors())}`,
  );
  check(errors.length === 0, `nessun errore nella pagina ${errors.length ? JSON.stringify(errors) : ""}`);
} finally {
  await browser.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
