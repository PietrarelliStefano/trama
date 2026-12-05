/**
 * The public beta end to end (docs/PIANO_BETA_PUBBLICA.md): from the site with `?da=ig-bio` → «Hai un invito? Entra» → the sign-in page
 * → the link by email → the beta's terms → the suite, with the tester's origin and the beta's rights. Supabase is simulated with
 * `page.route` (nothing leaves the machine: every request to the project's host is answered here), the site and the app are
 * served from their builds under their real addresses, so the CSP and the links are the production ones. Runs with the real
 * user agents of Instagram on iOS (the email's link opened in another browser) and on Android (the 6-digit code typed in the
 * in-app browser), and once in a normal browser. Then an address without an invitation: the waiting list (docs/BETA_INVITO.md).
 *   pnpm --filter trama-site build
 *   VITE_SUPABASE_URL=https://ixlkssjompsffngpelxg.supabase.co VITE_SUPABASE_KEY=sb_publishable_e2e \
 *     pnpm --filter trama-web exec vite build --outDir dist-beta
 *   pnpm --filter trama-web e2e:beta
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = new URL("../../..", import.meta.url).pathname;
const APP_DIR = join(ROOT, "apps/web/dist-beta");
const SITE_DIR = join(ROOT, "apps/site/.vercel/output/static");
const SITE_FUNCTION = join(ROOT, "apps/site/.vercel/output/functions/render.func/index.mjs");
const SUPABASE = "https://ixlkssjompsffngpelxg.supabase.co";
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const UA = {
  instagramIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 336.0.0.15.92 (iPhone14,5; iOS 17_5; it_IT; it; scale=3.00; 1170x2532; 612456789)",
  instagramAndroid:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/127.0.6533.103 Mobile Safari/537.36 Instagram 343.0.0.33.101 Android (34/14; 420dpi; 1080x2400; Google; Pixel 8; shiba; shiba; it_IT; 627400398)",
  safariIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
};

for (const dir of [APP_DIR, SITE_DIR, SITE_FUNCTION])
  if (!existsSync(dir)) throw new Error(`Manca la build in ${dir}: vedi le istruzioni in cima al file`);
const site = await import(pathToFileURL(SITE_FUNCTION).href);

let failed = false;
const check = (ok, label) => {
  console.log(`${ok ? "✓" : "✗"} ${label}`);
  if (!ok) failed = true;
};

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".txt": "text/plain",
  ".ttf": "font/ttf",
};
const appCsp = (() => {
  const config = JSON.parse(readFileSync(join(ROOT, "apps/web/vercel.json"), "utf8"));
  return Object.fromEntries(config.headers.find((h) => h.source === "/(.*)").headers.map((h) => [h.key, h.value]));
})();

/** A file of a build, or null. The site's fixed pages are served without `.html`, as on Vercel. */
function file(dir, pathname, pages) {
  const candidates = [pathname === "/" ? "/index.html" : pathname];
  if (pages && !extname(pathname)) candidates.push(`${pathname}.html`);
  for (const c of candidates) {
    const p = join(dir, decodeURIComponent(c));
    if (p.startsWith(dir) && existsSync(p) && !p.endsWith("/")) {
      try {
        return { body: readFileSync(p), type: TYPES[extname(p)] ?? "application/octet-stream" };
      } catch {
        // a folder
      }
    }
  }
  return null;
}

/**
 * The simulated Supabase: the auth endpoints of the link by email and the database functions the flow touches, with the
 * rules of the real ones that the test checks (origin from the argument or from the user's metadata, saved once; the beta's
 * rights on the organisation created at the first sign-in).
 */
function fakeSupabase({ invited = true } = {}) {
  const state = {
    // The invite-only beta (docs/BETA_INVITO.md): an address among the invited enters, the others go to the waiting list.
    invited,
    waitlist: null,
    otp: null,
    user: null,
    terms: null,
    origin: null,
    org: null,
    calls: [],
  };
  const userOf = (email, data) => ({
    id: "00000000-0000-4000-8000-0000000be7a0",
    aud: "authenticated",
    role: "authenticated",
    email,
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: data ?? {},
    created_at: new Date().toISOString(),
  });
  const session = () => ({
    access_token: "e2e-access-token",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: "e2e-refresh-token",
    user: state.user,
  });
  const ORG = "00000000-0000-4000-8000-00000000a0a0";
  const ensureOrg = () => {
    // The database: a new organisation enters the beta (block 4) with Train, Squad and Board.
    if (!state.org)
      state.org = {
        id: ORG,
        name: "Spazio personale",
        rights: ["board", "squad", "train"].map((module) => ({ module, tier: "free", source: "beta" })),
      };
    return state.org;
  };
  // The database as the site's function sees it (request_invite): requests by address, 3 an hour per fingerprint.
  state.siteRequests = [];
  const siteData = {
    sharedBoard: async () => null,
    library: async () => [],
    libraryItem: async () => null,
    requestInvite: async (r) => {
      if (state.siteRequests.filter((x) => x.clientHash === r.clientHash).length >= 3)
        return { ok: false, limited: true };
      state.siteRequests.push(r);
      return { ok: true };
    },
  };
  const rpc = {
    my_access: () => ({ admitted: state.invited, mode: "invite", player: false, waitlist: state.waitlist }),
    join_waitlist: (args) => {
      if (state.invited) throw new Error("già dentro");
      state.waitlist = { since: state.waitlist?.since ?? new Date().toISOString(), status: "waiting", args };
      return null;
    },
    leave_waitlist: () => {
      state.waitlist = null;
      return null;
    },
    my_terms: () => state.terms,
    accept_terms: ({ p_version }) => {
      state.terms = { version: p_version, acceptedAt: new Date().toISOString() };
      return null;
    },
    beta_origin: ({ p_da }) => {
      // As private.beta_origin_of: the argument, or the metadata of the email sign-in; once.
      if (!state.origin) state.origin = p_da ?? state.user?.user_metadata?.da ?? "diretto";
      return null;
    },
    my_beta: () => ({ admin: false, noticeSeen: false, optedOut: false, survey: false }),
    my_admin: () => false,
    ensure_personal_org: () => {
      // The database refuses it to an account not admitted (private.require_admitted).
      if (!state.invited) throw new Error("Trama è in beta su invito");
      return ensureOrg().id;
    },
    my_entitlements: () =>
      (state.org?.rights ?? []).map((r) => ({
        org_id: ORG,
        module: r.module,
        tier: r.tier,
        status: "active",
        valid_until: null,
        seats: null,
        active: true,
        limits: {},
      })),
    my_ai_credits: () => ({ admin: false, plan: "free", allowance: 40, used: 0, resets: "2027-01-01" }),
    org_features: () => [],
    track: () => null,
    report_error: () => null,
  };
  const tables = {
    orgs: () =>
      state.org ? [{ id: ORG, name: state.org.name, kind: "personal", created_at: "2026-12-03T00:00:00Z" }] : [],
    members: () => (state.org ? [{ org_id: ORG, user_id: state.user.id, role: "owner" }] : []),
    teams: () => [],
  };
  return {
    state,
    siteData,
    siteHash: "e".repeat(64),
    async handle(route) {
      const req = route.request();
      const url = new URL(req.url());
      const json = (body, status = 200) =>
        route.fulfill({
          status,
          contentType: "application/json",
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-headers": "*",
            "access-control-allow-methods": "*",
          },
          body: body === undefined ? "" : JSON.stringify(body),
        });
      if (req.method() === "OPTIONS") return json(undefined, 204);
      const body = req.postData() ? JSON.parse(req.postData()) : {};
      state.calls.push(`${req.method()} ${url.pathname}`);
      if (url.pathname === "/auth/v1/otp") {
        state.otp = { email: body.email, data: body.data ?? body.options?.data ?? null, create: body.create_user };
        return json({});
      }
      if (url.pathname === "/auth/v1/verify") {
        const ok = body.token_hash === "e2e-token-hash" || (body.token === "123456" && body.email === state.otp?.email);
        if (!ok) return json({ code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" }, 403);
        state.user ??= userOf(state.otp.email, state.otp.data);
        return json(session());
      }
      if (url.pathname === "/auth/v1/user") return state.user ? json(state.user) : json({ msg: "no user" }, 401);
      if (url.pathname === "/auth/v1/token") return state.user ? json(session()) : json({ msg: "no session" }, 400);
      if (url.pathname === "/auth/v1/logout") return json(undefined, 204);
      const fn = /^\/rest\/v1\/rpc\/(\w+)$/.exec(url.pathname)?.[1];
      if (fn) {
        state.calls.push(`rpc ${fn} ${JSON.stringify(body)}`);
        try {
          return json(rpc[fn] ? rpc[fn](body) : null);
        } catch (e) {
          return json({ code: "42501", message: e.message, details: null, hint: null }, 400);
        }
      }
      const table = /^\/rest\/v1\/(\w+)$/.exec(url.pathname)?.[1];
      if (table) {
        if (req.method() !== "GET") return json([], 201);
        return json(tables[table] ? tables[table]() : []);
      }
      return json({}, 404);
    },
  };
}

/** Polls a condition of the simulated server (a request the page sends a moment later). */
async function waitFor(fn, ms = 5000) {
  for (let t = 0; t < ms && !fn(); t += 100) await new Promise((r) => setTimeout(r, 100));
  return fn();
}

const browser = await chromium.launch();

/** A browser context with the two builds under their addresses and the simulated Supabase. */
async function context(fake, options) {
  const ctx = await browser.newContext({ serviceWorkers: "block", locale: "it-IT", ...options });
  await ctx.route("https://tramafootball.app/**", (route) => {
    const f = file(APP_DIR, new URL(route.request().url()).pathname, false);
    return f
      ? route.fulfill({ status: 200, contentType: f.type, headers: appCsp, body: f.body })
      : route.fulfill({ status: 404, body: "" });
  });
  await ctx.route("https://tramafootball.com/**", async (route) => {
    const req = route.request();
    if (req.method() === "POST" && new URL(req.url()).pathname === "/invito") {
      // The site's function, from its build: the request for an invitation with the simulated database of the site.
      const reply = await site.inviteAnswer(req.postData() ?? "", fake.siteHash, fake.siteData);
      return route.fulfill({ status: reply.status, headers: reply.headers, body: reply.body });
    }
    const f = file(SITE_DIR, new URL(req.url()).pathname, true);
    return f
      ? route.fulfill({ status: 200, contentType: f.type, body: f.body })
      : route.fulfill({ status: 404, body: "" });
  });
  await ctx.route(`${SUPABASE}/**`, (route) => fake.handle(route));
  // Nothing else leaves the machine.
  await ctx.route(/^https?:\/\/(?!tramafootball\.(app|com)|ixlkssjompsffngpelxg\.supabase\.co)/, (route) =>
    route.abort(),
  );
  return ctx;
}

/** A screenshot once the page's entrance animations are over. */
const shot = async (page, name) => {
  if (!SHOTS) return;
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });
};

export { browser, check, context, fakeSupabase, shot, UA };

/** The sign-in page as each browser sees it. */
async function loginPage(name, ua, viewport = { width: 390, height: 844 }) {
  const fake = fakeSupabase();
  const ctx = await context(fake, { userAgent: ua, viewport });
  const page = await ctx.newPage();
  await page.goto("https://tramafootball.app/");
  await page.getByRole("button", { name: "Mandami il link" }).waitFor();
  await shot(page, `login-${name}`);
  await ctx.close();
}

if (process.argv[2] === "login") {
  for (const [name, ua] of Object.entries(UA)) await loginPage(name, ua);
  // On a desk: the mark and the pitch at full width.
  await loginPage("desk", undefined, { width: 1440, height: 900 });
  await browser.close();
  process.exit(failed ? 1 : 0);
}

/**
 * The whole path for one browser. `via`: "code" (typed in the same page, as inside Instagram on Android) or "link" (the
 * email's link opened in another browser, a new context without the first one's storage, as Instagram → Mail → Safari).
 */
async function journey(name, ua, via) {
  const fake = fakeSupabase();
  const ctx = await context(fake, { userAgent: ua, viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // From the site, as from the link in the Instagram bio: the beta is on invitation, who has one uses «Hai un invito? Entra».
  await page.goto("https://tramafootball.com/?da=ig-bio");
  const ask = page.locator("main a.primary", { hasText: "Chiedi l'invito" }).first();
  check((await ask.getAttribute("href")) === "/invito", `${name}: l'azione principale del sito è «Chiedi l'invito»`);
  const cta = page.locator("main a", { hasText: "Hai un invito? Entra" }).first();
  await page.waitForFunction(() =>
    [...document.querySelectorAll("a")].some((a) => a.href.startsWith("https://tramafootball.app/?da=ig-bio")),
  );
  check((await cta.getAttribute("href"))?.includes("da=ig-bio") ?? false, `${name}: il sito passa ?da=ig-bio all'app`);
  await shot(page, `${name}-0-sito`);
  await cta.click();
  await page.waitForURL(/^https:\/\/tramafootball\.app\//);
  // Inside Instagram the link by email is the first choice, Google is under «Altri modi per entrare».
  const send = page.getByRole("button", { name: "Mandami il link" });
  await send.waitFor();
  const inApp = /Instagram/.test(ua);
  const google = page.locator(".tu-google-button");
  check(
    inApp ? !(await google.isVisible()) : await google.isVisible(),
    `${name}: Google ${inApp ? "in secondo piano" : "in alto"}`,
  );
  if (inApp)
    check(
      (await send.getAttribute("class"))?.includes("primary") ?? false,
      `${name}: il link via email è la prima scelta`,
    );

  await page.getByLabel("La tua email").fill("mister@esempio.test");
  await send.click();
  await page.getByText("Ti abbiamo scritto a mister@esempio.test").waitFor();
  check(fake.state.otp?.email === "mister@esempio.test", `${name}: email del link richiesta a Supabase`);
  check(fake.state.otp?.data?.da === "ig-bio", `${name}: la provenienza viaggia nei metadati dell'email`);
  check(!page.url().includes("da="), `${name}: l'app toglie ?da= dall'indirizzo`);
  await shot(page, `${name}-1-email-inviata`);

  let app = page;
  if (via === "code") {
    await page.getByLabel("Codice dell'email").fill("123 456");
    await page.getByRole("button", { name: "Entra", exact: true }).click();
  } else {
    const other = await context(fake, { userAgent: UA.safariIos, viewport: { width: 390, height: 844 } });
    app = await other.newPage();
    app.on("pageerror", (e) => errors.push(e.message));
    await app.goto("https://tramafootball.app/?token_hash=e2e-token-hash&type=email");
  }

  // The beta's terms before anything else.
  await app.getByRole("heading", { name: "Prima di entrare" }).waitFor();
  const accept = app.getByRole("button", { name: "Accetto ed entro" });
  check(await accept.isDisabled(), `${name}: senza la casella non si entra`);
  await shot(app, `${name}-2-termini`);
  await app.getByLabel("Ho letto e accetto i termini della beta e l'informativa privacy").check();
  await accept.click();
  await app.waitForFunction(() => !document.querySelector("#terms-title"));
  check(fake.state.terms?.version === "2026-12-05", `${name}: termini accettati con la versione`);
  check(!app.url().includes("token_hash"), `${name}: indirizzo ripulito`);
  await app.waitForFunction(() => document.querySelector(".tu-rail, nav"));
  // The suite active: the three products of the beta in the app's column.
  // On a phone the column is the bar at the bottom: every navigation of the page, case aside.
  const suite = await app
    .waitForFunction(
      () => {
        const text = [...document.querySelectorAll(".tu-rail, nav")].map((n) => n.textContent ?? "").join(" ");
        return ["train", "squad", "board"].every((m) => text.toLowerCase().includes(m));
      },
      null,
      { timeout: 5000 },
    )
    .then(
      () => true,
      () => false,
    );
  check(suite, `${name}: suite attiva (Train, Squad e Board nella colonna)`);
  await waitFor(() => fake.state.origin);
  check(fake.state.origin === "ig-bio", `${name}: tester con provenienza ig-bio (${fake.state.origin})`);
  // In the other browser nothing was kept: the value comes from the metadata of the email sign-in.
  const arg = fake.state.calls.find((c) => c.startsWith("rpc beta_origin"));
  check(
    via === "link" ? arg?.endsWith('{"p_da":null}') : arg?.endsWith('{"p_da":"ig-bio"}'),
    `${name}: provenienza ${via === "link" ? "dai metadati (altro browser)" : "dal browser"}`,
  );
  check(errors.length === 0, `${name}: nessun errore nella pagina${errors.length ? ` (${errors.join("; ")})` : ""}`);
  await shot(app, `${name}-3-app`);
  await ctx.close();
  return fake;
}

/**
 * Without an invitation (docs/BETA_INVITO.md): the sign-in works, then the waiting list instead of the suite, with the origin;
 * no personal space is created. Once the administrator invites the address, the next visit goes through the terms to the suite.
 */
async function waitlistJourney(name, ua) {
  const fake = fakeSupabase({ invited: false });
  const ctx = await context(fake, { userAgent: ua, viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("https://tramafootball.app/?da=ig-reel");
  await page.getByLabel("La tua email").fill("vice@esempio.test");
  await page.getByRole("button", { name: "Mandami il link" }).click();
  await page.getByLabel("Codice dell'email").fill("123 456");
  await page.getByRole("button", { name: "Entra", exact: true }).click();

  await page.getByRole("heading", { name: "Trama è in beta su invito" }).waitFor();
  check(!(await page.locator("#terms-title").count()), `${name}: senza invito niente termini né suite`);
  const join = page.getByRole("button", { name: "Chiedimi l'invito" });
  check(await join.isDisabled(), `${name}: senza l'informativa non si entra in lista`);
  await shot(page, `${name}-1-lista`);
  await page.locator("select").and(page.getByLabel("Il tuo ruolo")).selectOption("assistant");
  await page.locator("select").and(page.getByLabel("La categoria che segui")).selectOption("youth");
  await page.getByLabel("Cosa ti aspetti da Trama").fill("Preparare le sedute con il mister.");
  await page.getByLabel("Ho letto l'informativa privacy").check();
  await join.click();
  await page.getByText(/^Sei in lista dal /).waitFor();
  const args = fake.state.waitlist?.args ?? {};
  check(
    args.p_role === "assistant" && args.p_category === "youth" && args.p_privacy === true,
    `${name}: ruolo, categoria e informativa salvati`,
  );
  check(args.p_origin === "ig-reel", `${name}: la provenienza va con la richiesta (${args.p_origin})`);
  check(
    !fake.state.calls.some((c) => c.startsWith("rpc ensure_personal_org")),
    `${name}: nessuno spazio personale creato prima dell'invito`,
  );
  await shot(page, `${name}-2-in-lista`);

  // The administrator invites the address (admin_waitlist_invite): at the next visit my_access admits it.
  fake.state.invited = true;
  fake.state.waitlist = { ...fake.state.waitlist, status: "invited" };
  await page.reload();
  await page.getByRole("heading", { name: "Prima di entrare" }).waitFor();
  await page.getByLabel("Ho letto e accetto i termini della beta e l'informativa privacy").check();
  await page.getByRole("button", { name: "Accetto ed entro" }).click();
  await page.waitForFunction(() => !document.querySelector("#terms-title"));
  await waitFor(() => fake.state.org);
  check(!!fake.state.org, `${name}: dopo l'invito la suite e lo spazio personale`);
  check(errors.length === 0, `${name}: nessun errore nella pagina${errors.length ? ` (${errors.join("; ")})` : ""}`);
  await shot(page, `${name}-3-dentro`);
  await ctx.close();
}

/**
 * The request for an invitation from the site, without an account (docs/BETA_INVITO.md §10), in the browser of Instagram: the
 * form at /invito with the origin of the link, what is missing said on the same page, then «Sei in lista»; the fourth request
 * in an hour from the same visitor is stopped.
 */
async function siteRequest(name, ua) {
  const fake = fakeSupabase({ invited: false });
  const ctx = await context(fake, { userAgent: ua, viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("https://tramafootball.com/?da=ig-bio");
  await page.locator("main a.primary", { hasText: "Chiedi l'invito" }).first().click();
  await page.waitForURL("https://tramafootball.com/invito");
  await page.getByRole("heading", { name: "Chiedi l'invito" }).waitFor();
  await shot(page, `${name}-1-modulo`);
  await page.getByLabel("La tua email").fill("Allenatore@Esempio.test");
  await page.getByLabel("Il tuo ruolo").selectOption("coach");
  await page.getByLabel("La categoria che segui").selectOption("youth");
  await page.getByLabel("Cosa ti aspetti da Trama").fill("Programmare la settimana.");
  // Without the privacy box the browser does not send the form: nothing saved.
  await page.getByRole("button", { name: "Chiedi l'invito" }).click();
  check(
    page.url().endsWith("/invito") && fake.state.siteRequests.length === 0,
    `${name}: senza l'informativa non parte`,
  );
  await page.getByLabel("Ho letto l'informativa privacy").check();
  await page.getByRole("button", { name: "Chiedi l'invito" }).click();
  await page.getByRole("heading", { name: "Sei in lista" }).waitFor();
  check(
    (await page.textContent("main"))?.includes("allenatore@esempio.test") ?? false,
    `${name}: «Sei in lista» con l'indirizzo`,
  );
  const r = fake.state.siteRequests[0] ?? {};
  check(
    r.email === "allenatore@esempio.test" && r.role === "coach" && r.category === "youth",
    `${name}: richiesta salvata senza account`,
  );
  check(r.origin === "ig-bio", `${name}: con la provenienza del link (${r.origin})`);
  check(/^[0-9a-f]{64}$/.test(r.clientHash ?? ""), `${name}: con l'impronta, non l'IP`);
  await shot(page, `${name}-2-in-lista`);
  for (const n of [2, 3, 4]) {
    await page.goto("https://tramafootball.com/invito");
    await page.getByLabel("La tua email").fill(`prova${n}@esempio.test`);
    await page.getByLabel("Ho letto l'informativa privacy").check();
    await page.getByRole("button", { name: "Chiedi l'invito" }).click();
    await page.waitForLoadState();
  }
  check(
    (await page.textContent("main"))?.includes("riprova tra un'ora") ?? false,
    `${name}: la quarta richiesta in un'ora è fermata`,
  );
  check(fake.state.siteRequests.length === 3, `${name}: tre richieste salvate (${fake.state.siteRequests.length})`);
  check(errors.length === 0, `${name}: nessun errore nella pagina${errors.length ? ` (${errors.join("; ")})` : ""}`);
  await ctx.close();
}

if (process.argv[2] !== "login") {
  await siteRequest("invito-instagram-ios", UA.instagramIos);
  await journey("instagram-ios", UA.instagramIos, "link");
  await journey("instagram-android", UA.instagramAndroid, "code");
  await waitlistJourney("lista-instagram-android", UA.instagramAndroid);
  await browser.close();
  process.exit(failed ? 1 : 0);
}
