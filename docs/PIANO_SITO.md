# Trama: piano del sito (corsia 5)

> Stato: **corsia chiusa il 3 dicembre 2026**: S0–S6 fatti, S7 senza prezzi fatto; prezzi veri e «Scegli Pro» passati alla corsia 4 (V6, §7d); approvato per la parte senza aspetto (3 dicembre 2026, corsia 5 di `docs/ROADMAP.md` v3 §0). Riferimenti:
> `BOARDMIND_PROGETTAZIONE.md` §16.4 (sezioni del sito), §9 (lavagne condivise), `ROADMAP.md` §5.4 (libreria pubblica),
> `BRAND.md` (nomi, payoff, domini), `ARCHITETTURA.md` A4 (`apps/site` separato).
> Ordine: S0–S4 subito (struttura, rotte, lavagne condivise, libreria pubblica, pagine indicizzabili, sitemap); S5–S6 (aspetto)
> **dopo I2 della corsia 1 su `main`**; S7 dopo la corsia 4 (prezzi veri e «Inizia gratis» a pagamento).

---

## 1. Cosa è il sito

`tramafootball.com` (oggi rimanda all'app): la vetrina della suite e le pagine pubbliche che portano traffico dai motori di ricerca
e dai social. Tre cose:

1. **Pagine di presentazione**: home, una pagina per prodotto (Board, Train, Squad, Match), contatti, privacy, termini del sito e termini della beta (`/piani` tolta durante la beta pubblica, `PIANO_BETA_PUBBLICA.md` blocco 5).
2. **Lavagne condivise** (`/b/<slug>`): il link che l'allenatore manda alla squadra, letto senza account, con anteprima nei messaggi
   (titolo e immagine nelle chat), mai indicizzato.
3. **Libreria pubblica** (`/libreria`): esercizi animati scelti da Trama, consultabili senza account e indicizzati. È la leva di
   traffico di `ROADMAP.md` §5.4: chi cerca «rondo 4 contro 2» trova la lavagna animata e il pulsante «Aprila in Trama Board».

L'app resta su `tramafootball.app`: il sito non contiene niente dell'app (né accesso, né dati della squadra), solo link verso di lei.

## 2. Scelte tecniche

| # | Scelta | Perché | Scartato |
|---|---|---|---|
| S-a | **HTML scritto sul server** con React (`renderToStaticMarkup`), nessun React nel browser | i motori di ricerca e le anteprime delle chat leggono l'HTML senza eseguire JavaScript; pagine leggere | SPA come l'app (invisibile ai motori, anteprime vuote); framework a parte (Next, Astro: un secondo modo di fare le cose nel repo) |
| S-b | **Pagine fisse generate alla build** (home, prodotti, piani, legali, 404) in `dist/` | non cambiano tra un deploy e l'altro | funzione anche per queste (costo e latenza senza motivo) |
| S-c | **Libreria, lavagne condivise e sitemap da funzioni Vercel** (`apps/site/api/`) con cache CDN breve: libreria e sitemap 5 minuti, lavagne condivise 60 s (§9.2) | una lavagna tolta dalla libreria o resa privata sparisce in pochi minuti senza un nuovo deploy; niente «deploy hook» da chiamare | tutto generato alla build (una lavagna tolta resterebbe online fino al deploy successivo) |
| S-d | **Solo il lettore della lavagna gira nel browser**: `<trama-board-player>` (Web Component di `@trama/board-player`), uno script di Vite caricato dalle pagine che lo usano | l'animazione è il contenuto; il resto è testo | — |
| S-e | **Anteprima della lavagna in SVG nell'HTML** (`sceneAt(doc, 0)` → `renderSvg`, gli stessi pacchetti dell'app) | i motori vedono un'immagine anche senza JavaScript; il lettore la sostituisce appena carica | immagine generata a parte |
| S-f | **Dati letti con la chiave pubblica** (`anon`) via REST di Supabase, mai con la chiave di servizio | la libreria si legge con la RLS (`library_boards`, sola lettura), le lavagne condivise con `get_shared_board`: la funzione vede solo ciò che vede chiunque | chiave di servizio nella funzione (un errore esporrebbe tutto) |
| S-g | **Stringhe in `apps/site/src/it.ts`**, URL del sito in una costante (`SITE_URL`) | regole del repo (`CLAUDE.md`) | — |
| S-h | **Progetto Vercel a parte** con Root Directory `apps/site`, dominio `tramafootball.com` | deploy indipendente dall'app; l'app non cambia | sito dentro il progetto dell'app (A4 di `ARCHITETTURA.md`) |

Variabili d'ambiente del progetto del sito (Vercel): `SUPABASE_URL` e `SUPABASE_ANON_KEY` (le stesse dell'app, chiave pubblica),
`SITE_IP_PEPPER` (stringa casuale lunga, solo del sito: l'impronta dell'IP per i limiti di `/invito`, `BETA_INVITO.md` §10; senza,
`/invito` risponde «riprova tra qualche minuto»).
Senza variabili (CI, anteprime) le funzioni rispondono con libreria vuota e «lavagna non trovata»: la build non dipende dal database.

## 3. Rotte

| Rotta | Pagina | Come | Indicizzata |
|---|---|---|---|
| `/` | home: Trama, i quattro prodotti, payoff, riga «Beta gratuita», «Entra gratis» verso l'app (era «Inizia gratis») | fissa | sì |
| `/lavagna-tattica` | Trama Board | fissa | sì |
| `/programmazione-allenamento` | Trama Train | fissa | sì |
| `/gestione-squadra` | Trama Squad | fissa | sì |
| `/analisi-video` | Trama Match | fissa | sì |
| `/piani` | **durante la beta pubblica: 308 verso la home** (`PIANO_BETA_PUBBLICA.md` blocco 5, regola nella Build Output API); torna con i prezzi alla riapertura della vendita (corsia 4) | reindirizzamento | no |
| `/termini-beta` | termini d'uso della beta (bozza, `PIANO_BETA_PUBBLICA.md` blocco 1) | fissa | sì |
| `/libreria` | elenco degli esercizi pubblicati, raggruppati per categoria | funzione, cache 5 min | sì |
| `/libreria/<slug>` | un esercizio: titolo, descrizione, anteprima SVG, lettore animato, «Aprila in Trama Board» | funzione, cache 5 min | sì |
| `/b/<slug>` | lavagna condivisa dall'app (sola lettura, play e presentazione) | funzione, cache 60 s | **no** (`noindex`, esclusa da `robots.txt`) |
| `/invito` | richiesta d'invito senza account (`BETA_INVITO.md` §10): modulo HTML; il `POST` va alla funzione, che chiama `request_invite` | fissa (GET), funzione (POST, `no-store`) | sì (la risposta del POST no) |
| `/contatti`, `/privacy`, `/termini` | contatti, informativa e termini **del sito** | fisse | sì |
| `/sitemap.xml` | pagine fisse + esercizi pubblicati con `lastmod` | funzione, cache 5 min | — |
| `/robots.txt` | tutto permesso tranne `/b/` e `/api/`, indirizzo della sitemap | file | — |
| `/accedi` | rimanda a `https://tramafootball.app` | redirect 302 in `vercel.json` | no |
| altro | pagina 404 con link a home e libreria | file `404.html` | no |

Slug in italiano per le ricerche in italiano («lavagna tattica», «programmazione allenamento»): i nomi Trama restano nei titoli.
Ogni pagina ha `lang="it"`, `<title>`, `meta description`, `link rel="canonical"` su `https://tramafootball.com`, Open Graph;
JSON-LD `Organization` + `SoftwareApplication` nella home, `LearningResource` negli esercizi.

## 4. Lavagne condivise

- Oggi il link condiviso apre l'app (`tramafootball.app/#/lavagna/<slug>`). Con il sito online il link diventa
  `tramafootball.com/b/<slug>`: gli stessi dati (`get_shared_board`, già concessa ad `anon`), nessuna migrazione.
- La funzione legge la lavagna, la migra con `parseBoard`/`migrate` di `board-core` e scrive: titolo, anteprima SVG, lettore con
  i comandi e «Presenta», `noindex` (meta e intestazione `X-Robots-Tag`), Open Graph con il titolo.
- Una lavagna resa privata smette di essere servita entro 60 s (cache CDN), subito per chi non l'aveva in cache.
- I link vecchi dell'app restano validi per sempre (`#/lavagna/<slug>` non si tocca). Il passaggio dell'app al nuovo indirizzo (S7)
  avviene solo quando il dominio del sito è attivo.

## 5. Libreria pubblica

### 5.1 Dati

Tabella `public.library_boards` (migrazione `20261203120000_library_boards.sql`):

| Colonna | Note |
|---|---|
| `id`, `slug` | slug leggibile (`rondo-4-contro-2`), unico, `^[a-z0-9]+(-[a-z0-9]+)*$`, ≤ 80 |
| `title`, `summary` | ≤ 120 e ≤ 300 caratteri |
| `category` | elenco chiuso: `riscaldamento`, `possesso`, `costruzione`, `finalizzazione`, `transizioni`, `difesa`, `palle-inattive` |
| `doc`, `schema` | **copia** della lavagna al momento della pubblicazione (le modifiche successive dell'autore non escono da sole), ≤ 512 KB |
| `source_board` | lavagna d'origine, `on delete set null`; non leggibile dal pubblico |
| `published_at` | `null` = non pubblicata |
| `created_at`, `updated_at` | |

Regole (nel database, `CLAUDE.md` «Sicurezza e dati»):
- **RLS, sola lettura per tutti**: `anon` e `authenticated` leggono solo le righe con `published_at <= now()` e solo le colonne
  pubbliche (grant per colonna, `source_board` esclusa). Nessun permesso di scrittura sulla tabella per nessuno.
- **Pubblica solo l'amministratore** (`private.is_admin()`, `BETA_ADMIN.md`) con `library_publish(board, slug, title, summary,
  category)` (security definer): copia la **propria** lavagna e, prima di salvarla, **toglie da ogni elemento** `photo`, `rosterRef`,
  `labelTop` e `labelBottom` (foto e nomi dei giocatori: nella libreria restano solo i numeri sui dischi). Ripubblicare lo stesso slug
  aggiorna la copia. `library_unpublish(slug)` la ritira.
- Nessun dato dei tester entra nella libreria: si pubblicano solo lavagne dell'amministratore, fatte per la libreria.

### 5.2 Pagine

- `/libreria`: titolo, introduzione, categorie con gli esercizi (titolo, riassunto, miniatura SVG), link alla pagina di ciascuno.
- `/libreria/<slug>`: titolo (`h1`), riassunto, categoria, anteprima SVG con il lettore sopra, numero di fasi e durata,
  «Aprila in Trama Board» (verso l'app; la copia nell'account arriva con S7), «Altri esercizi di <categoria>».
- Un esercizio ritirato risponde 404 (e sparisce dalla sitemap) entro 5 minuti.

## 6. Struttura di `apps/site`

```
apps/site/
  package.json          trama-site: build, test, typecheck
  vercel.json           rewrite delle rotte di funzione, redirect /accedi, intestazioni di sicurezza e di cache
  vite.config.ts        build del solo script del lettore (src/client/player.ts → dist/assets/player.js)
  scripts/prerender.ts  scrive le pagine fisse in dist/ (stesse funzioni delle funzioni Vercel)
  api/                  funzioni Vercel: board.ts (/b/:slug), library.ts (/libreria[/:slug]), sitemap.ts
  public/               robots.txt, favicon
  src/
    it.ts               tutte le stringhe
    site.ts             SITE_URL, APP_URL, rotte fisse (fonte unica per prerender, sitemap e test)
    html.tsx            documento HTML: head (title, description, canonical, OG, JSON-LD), testata, piè di pagina
    pages/              Home, Product, Plans, Legal, NotFound, Library, LibraryItem, SharedBoard
    data.ts             lettura da Supabase via REST con la chiave pubblica (fetch iniettabile nei test)
    board.ts            documento → anteprima SVG e dati del lettore (board-core + board-render, niente DOM)
    client/player.ts    definisce <trama-board-player> e gli passa il documento dall'HTML
    site.css            impaginazione minima con i token attuali (l'aspetto vero è S5)
```

Il sito usa `@trama/board-core`, `board-render`, `board-player`, `plans`, `tokens`; mai il codice di `apps/web`. Font da
`@fontsource` come nell'app (mai CDN). Le regole dei token valgono anche qui: nessun colore scritto a mano, `@media` solo sui
`breakpoints`.

## 7. Blocchi

| # | Blocco | Uscita | Dipende da |
|---|---|---|---|
| **S0** | Questo piano; `ARCHITETTURA.md` A4 e §4.3 aggiornati; riga «in corso» in `STATO.md` | piano su `main` | — |
| **S1** | `apps/site`: struttura, pagine fisse prerenderizzate, rotte, `it.ts`, head SEO, `robots.txt`, 404, test (rotte, head, link interni validi, nessuna pagina senza titolo e descrizione) | `pnpm --filter trama-site build` scrive tutte le pagine fisse; CI verde | S0 |
| **S2** | Lavagne condivise `/b/<slug>`: funzione, anteprima SVG, lettore, `noindex`, cache 60 s, test con dati finti | una lavagna `link` si vede e si riproduce senza account; una privata dà 404 | S1 |
| **S3** | Migrazione `library_boards` (RLS sola lettura, grant per colonna, `library_publish`/`library_unpublish` per l'amministratore, pulizia di foto e nomi), test in `supabase/tests/zz_library_boards.sql`; `db:dump` → `db:restore-check` → `db:push` | test RLS verdi; `anon` legge solo le pubblicate | S0; una migrazione alla volta su `main` |
| **S4** | Libreria sul sito (`/libreria`, `/libreria/<slug>`) e `sitemap.xml` con gli esercizi | sitemap valida con pagine fisse ed esercizi; esercizio ritirato = 404 | S1, S3 |
| **S5** | Aspetto della home e delle pagine secondo §16.4 con i token nuovi e `@trama/ui` dove serve (apertura, righe alternate, strumenti, domande frequenti, piè di pagina con ragione sociale), tema chiaro/scuro | revisione visiva di Stefano | **I2 su `main`** |
| **S6** | Video dell'editor (6–10 s, MP4 + WebM, caricati quando entrano nello schermo), immagini Open Graph PNG degli esercizi (`resvg`), banner analytics rispettoso della privacy (solo se si sceglie un servizio di misura) | Lighthouse ≥ 90 su prestazioni e SEO | S5 |
| **S7** | Prezzi veri in `/piani` e «Inizia gratis» con il checkout; nell'app: link condiviso verso `tramafootball.com/b/<slug>`, «Pubblica nella libreria» per l'amministratore, «Copia nelle mie lavagne» da un esercizio della libreria | flusso dalla libreria all'account | corsia 4; dominio del sito attivo |

### Restano a Stefano

1. Creare su Vercel il progetto del sito: Root Directory `apps/site`, Framework Preset «Other», comando di build quello del pacchetto (`pnpm build`, che scrive `.vercel/output` con la Build Output API), variabili `SUPABASE_URL` e `SUPABASE_ANON_KEY`.
2. Spostare `tramafootball.com` dal redirect verso l'app al nuovo progetto (Cloudflare, CNAME verso Vercel senza proxy, come l'app).
3. Prima di aprire il sito al pubblico: l'indirizzo email dei contatti (oggi `ciao@tramafootball.com` in `it.ts`, da creare o cambiare), ragione sociale e sede per il piè di pagina, testo di privacy e termini del sito rivisto
   (il sito non usa cookie né misure finché non si sceglie un servizio di misura, §7c), ricerca del marchio (`BRAND.md` §9).
4. Scegliere i primi esercizi della libreria (una decina, due per categoria) e pubblicarli dall'account amministratore
   (nella lavagna: «Libreria pubblica», §7d).
5. Con il sito attivo sul suo dominio: `VITE_SITE_URL=https://tramafootball.com` nelle variabili del progetto dell'app, così i
   link condivisi portano al sito (§7d).

## 7b. Aspetto (S5, 03/12/2026)

§16.4 di `BOARDMIND_PROGETTAZIONE.md` letta con l'identità 3.0 (`BRAND.md` §13), che dove le due differiscono prevale:

- **Atmosfera:** grafite predefinito, carta dal pulsante del tema (mezzo disco nella testata, scelta salvata nel browser da
  `public/theme.js`, script classico nella testa così la pagina non lampeggia); i colori solo dai token.
- **Titoli:** Archivo a larghezza piena, peso 680, mai in maiuscolo; nella home il titolo su tre righe è il payoff della suite
  («La settimana. *La lavagna.* La partita.»), con una sola riga in ambra. Condensato solo per le cifre (numeri dei passi e dei punti,
  prezzo «0 €»); «Prezzo in arrivo» è testo e resta in Inter.
- **Niente alone ambra** dietro l'apertura (§16.4 lo prevedeva, §13 vieta le sfumature colorate in testa alle pagine).
- **Al posto del video dell'editor** l'apertura mostra un'azione vera di Trama Board (`src/showcase.ts`, campo Trama in prospettiva,
  ammessa sul sito da §10) che gira in ciclo senza comandi solo mentre è sullo schermo; con «riduci movimento» resta ferma alla prima
  fase. I video brevi delle righe restano per S6.
- **Righe alternate** per i quattro prodotti (pastiglia con icona e filetto nel colore dell'app, payoff come titolo, tre punti
  numerati), poi i **quattro passi** su una linea verticale, le **domande frequenti** con `<details>` (niente JavaScript), «Gratis durante la beta» e
  libreria affiancati, chiusura con «Entra gratis» (fino al 03/12: piani e «Inizia gratis»). Una sola azione ambra grande per schermata.
- **Piani** (tolta il 03/12 con la beta pubblica, `/piani` → home con 308; resta come traccia per la riapertura della vendita): tabella Gratuito / Pro mensile («Consigliato») / Pro annuale con le righe prese da `LIMITS.board` di `@trama/plans`
  (un test controlla che ogni limite abbia la sua etichetta); prezzi «in arrivo» finché non ci sono in Paddle (S7). Coach e Club «in arrivo».
- **Telefono:** sotto i 640 px la testata tiene libreria, tema e «Entra gratis» (fino al 03/12: piani e «Accedi»); i prodotti sono nel piè di pagina e nelle righe della home.
- **Lettore:** i comandi di `<trama-board-player>` seguono il tema del sito.
- Ragione sociale nel piè di pagina: `it.footer.company`, vuota finché Stefano non la dà.

## 7c. Video, immagini Open Graph e misure (S6, 03/12/2026)

- **Video dell'app** per Trama Board, Train e Squad (Trama Match è l'app Mac di un altro repo: la sua riga resta con i tre
  punti): 7–12 s, registrati dall'app vera senza account e con dati anonimi da `scripts/record-videos.mjs`
  (`VITE_SUPABASE_URL= pnpm --filter trama-web build && pnpm --filter trama-site videos`, Playwright + ffmpeg, non nella CI;
  si rifanno quando cambia l'aspetto dell'app). In `public/media/`: WebM (VP9) e MP4 (H.264) a 960 × 600, locandina WebP,
  in tutto circa 1 MB. Nella home stanno nelle righe dei prodotti (i punti scendono sotto il testo), nelle pagine dei
  prodotti sotto il sottotitolo. `preload="none"`: non si scarica nulla finché il video non entra nello schermo; poi parte
  muto in ciclo e si ferma quando esce (`src/client/video.ts`); con «riduci movimento» resta la locandina con i comandi.
  La didascalia dice cosa si vede (`it.videos`). L'avviso della modalità senza account non compare nei video.
- **Immagini Open Graph** 1200 × 630 PNG (le chat e i social non mostrano SVG): marchio, riga sopra il titolo, titolo in
  Archivo 680, dominio, prima fase della lavagna a destra (`src/og.ts`). Scritte su richiesta dalla funzione con resvg
  compilato in WebAssembly (`resvg.wasm` e i TTF accanto alla funzione, nessun modulo nativo): `/libreria/<slug>.png`
  (categoria come riga, cache 5 min) e `/b/<slug>.png` («Lavagna condivisa», `noindex`, cache 60 s); per le pagine fisse
  `/og.png` scritta alla build dal payoff della home e dalla lavagna dimostrativa. Archivo 680 statico in TTF aggiunto a
  `packages/tokens/fonts/pdf/` (resvg non legge woff2).
- **Correzione nel motore:** l'SVG di `board-render` disegnava l'arco dell'area di destra quasi come un cerchio intero
  (verso dell'arco sbagliato attraverso ±π); ora segue il verso del canvas, con un test. Si vedeva nelle miniature della
  libreria e nelle anteprime delle lavagne condivise.
- **Misure:** nessun servizio scelto, quindi **nessun banner e nessun cookie** (privacy del sito invariata). Se Stefano ne
  sceglie uno, il banner serve solo se il servizio usa cookie o identificativi; altrimenti basta una riga nella privacy.
- **Lighthouse** (anteprima locale compressa come Vercel, profilo mobile): home prestazioni 92–93, prodotti 97, piani 99,
  esercizio della libreria 94–95; accessibilità, buone pratiche e SEO 100 ovunque. Per arrivarci: locandine WebP, i due
  caratteri sopra la piega (Archivo, Inter 400) con `preload`, script dei video e del lettore con `fetchpriority="low"`,
  Zod senza la via compilata (`jitless`, come l'app) perché `new Function` violava la CSP del sito.

## 7d. Dal sito all'account (S7, 03/12/2026, in parte)

Fatto, senza dipendere dai prezzi:

- **«Libreria pubblica»** nella barra della lavagna, solo per l'amministratore e solo per le lavagne nell'account
  (`apps/web/src/modules/board/PublishLibrary.tsx`): titolo, indirizzo (proposto dal titolo, `slugify`), riassunto,
  categoria; «Pubblica» salva prima l'ultima modifica e chiama `library_publish` (il database controlla amministratore e
  proprietario e toglie foto e nomi), «Ritira dalla libreria» chiama `library_unpublish` dopo una conferma. Gli errori
  evidenti (indirizzo, lunghezze) si dicono prima di chiamare il database.
- **«Copia nelle mie lavagne»**: il pulsante dell'esercizio sul sito porta a `tramafootball.app/#/esercizio/<slug>`
  (`LibraryCopyPage.tsx`); senza accesso passa dal login (l'indirizzo resta), poi mostra l'esercizio che si muove e crea una
  lavagna dell'utente con il titolo dell'esercizio (limiti del piano dal database, come ogni lavagna nuova), aperta
  nell'editor. Senza account (versione locale) la pagina dice che serve l'account.
- **Link condiviso verso il sito**: con `VITE_SITE_URL` impostata e la lavagna nell'account, «Condividi» dà
  `tramafootball.com/b/<slug>` (pagina scritta dal server con l'anteprima per le chat); senza la variabile, o senza account,
  resta il link dell'app `#/lavagna/<slug>` (che continua a funzionare). La variabile si mette quando il dominio del sito è attivo.

Aspetta la corsia 4 (V6: prezzi e piano gratuito decisi da Stefano; V7: produzione):

> 03/12/2026, beta pubblica (`PIANO_BETA_PUBBLICA.md` blocco 5): `/piani` è tolta e rimanda alla home con 308, «Entra gratis» è
> l'unico invito all'azione e nessuna pagina parla di prezzi (test). Quando la vendita riapre, la pagina si ricostruisce da qui.

- prezzi veri nella tabella di `/piani` (oggi «Prezzo in arrivo») e «Scegli Pro» verso la pagina dei piani dell'app
  (`#/piani`, che esiste solo a vendita accesa). Paddle calcola i prezzi per paese (IVA compresa): sul sito si scriveranno i
  prezzi di listino in euro dal catalogo, con la nota sull'IVA, senza caricare Paddle.js.

## 8. Cosa non fare

- Niente React, Supabase JS o codice dell'app nel browser del sito: solo il lettore della lavagna.
- Niente chiave di servizio nelle funzioni del sito.
- Niente lavagne di tester o di squadre nella libreria; niente nomi o foto di giocatori nelle lavagne pubblicate.
- Niente indicizzazione delle lavagne condivise: sono link privati.
- Niente payoff con un tempo misurato finché non è misurato (`BRAND.md` §1).
