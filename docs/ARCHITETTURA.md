# Trama: architettura di riferimento

> Stato: **approvata come riferimento** il 20 novembre 2026, dopo l'analisi dei repo `mind` e `matchmind` e dei documenti di
> progettazione. **Assetto attuale: un solo utilizzatore** (Stefano, con la Vis Nova e i colleghi in prova): tutto è impostato per lui, e ciò che serve
> solo per vendere (secondo ambiente, pagamenti, licenze commerciali) si decide al momento della vendita (§8). È lo schema su cui si decidono i prossimi passi: un blocco di lavoro che non ci sta dentro cambia prima questo documento.
> Disegno: lavagna «Trama: architettura di riferimento» (https://claude.ai/artifact/FCHRskuNixqpe3TRfvozL2).
> I dettagli restano nei documenti di funzione (`BOARDMIND_PROGETTAZIONE.md`, `TRAINMIND_SCORPORO.md`, `TRAIN_STAGIONE_E_GIOCATORI.md`,
> `MATCH_TRAIN_COLLEGAMENTO.md`, `BRAND.md`); qui stanno i confini, i contratti e l'ordine.

---

## 1. In una frase

**Un'app web unica e un'app Mac per l'analisi, che parlano con un solo backend (Supabase in UE) attraverso contratti scritti;
la logica sta in pacchetti puri, i permessi nel database, le chiavi nelle funzioni server.**

## 2. Il quadro

```
                         CHI LAVORA                                     DOVE
┌───────────────────────────────────────────────────────────────┐
│ app unica (oggi apps/web)     apps/site                 │  repo mind
│  guscio: accesso, diritti, Regia    sito, lavagne condivise,  │
│  moduli: Board · Train · Squad ·    planner di seduta (SEO)   │
│          Club (DS) · Area giocatore                           │
└──────────────┬────────────────────────────────┬───────────────┘
               │ pacchetti @trama/*              │
┌──────────────┴───────────────┐   ┌────────────┴───────────────┐
│ logica pura: board-core,     │   │ Trama Match (app Mac)      │  repo matchmind
│ method, lineup, core-data,   │   │  interfaccia React         │
│ plans, contracts             │   │  motore Python locale:     │
│ interfaccia: board-render,   │   │  video, visione, report    │
│ -editor, -player, -export,   │   │  trama_link (collegamento) │
│ -store, tokens               │   └────────────┬───────────────┘
└──────────────┬───────────────┘   tokens e contracts copiati da mind
               │                                │ solo RPC, mai tabelle
┌──────────────┴────────────────────────────────┴───────────────┐
│ Funzioni server (Vercel, cartella api/): pagamenti, licenze   │  repo mind
│ di Match, AI senza nomi, lavagne condivise, notifiche, cron   │
├───────────────────────────────────────────────────────────────┤
│ Supabase UE, un solo progetto (mind): Auth · Postgres + RLS   │
│ (nucleo, board, train, squad, match, billing, privacy) ·      │
│ RPC di calcolo · Storage privato · pg_cron                    │
└───────────────────────────────────────────────────────────────┘
  Esterni: Merchant of Record · fornitore AI · email (Resend, riepilogo della beta) · Web Push · GitHub (CI) · Apple (firma, alla vendita) · fonti dati con licenza
```

## 3. Decisioni

| # | Decisione | Perché | Alternativa scartata |
|---|---|---|---|
| A1 | **Due repo**: `mind` (web, pacchetti, backend, funzioni) e `matchmind` (app Mac) | Match è Python + video + modelli locali, gira offline e ha un altro ciclo di rilascio | monorepo unico: CI pesante e due linguaggi in ogni PR, senza nulla di condiviso a runtime |
| A2 | Tra i repo solo **contratti versionati**: `@trama/contracts` (schemi Zod esportati anche in JSON Schema) e `@trama/tokens`. Oggi arrivano in `matchmind` come **copia generata** (`pnpm sync:matchmind` scrive `vendor/trama/` con versione e hash; un test di `matchmind` controlla che nessuno li abbia toccati a mano). GitHub Packages solo quando ci sarà un secondo sviluppatore o la vendita | il formato dell'invio di Match e quello di Train non possono divergere senza che un test fallisca; nessun token da gestire sul Mac e nelle sessioni cloud | copiare i tipi a mano; GitHub Packages subito (token personale su ogni macchina e in ogni sessione) |
| A3 | **Un'app web unica** (decisione di Stefano del 20/11: `apps/web` diventa l'app di Trama, la cartella si rinomina solo se servirà) con moduli in `src/modules/<modulo>/`, caricati a richiesta e accesi dai diritti | un login, una navigazione, un deploy; il piano Coach è una lista di diritti, non tre app | un'app per prodotto; moduli come pacchetti separati (troppa cerimonia per codice che usa solo l'app) |
| A4 | `apps/site` separato: sito, pagine dei piani, lettore delle lavagne condivise, libreria pubblica, planner di seduta gratuito. HTML scritto sul server con React (pagine fisse alla build, libreria, lavagne condivise e sitemap da funzioni Vercel con cache CDN breve), nel browser solo `board-player`; progetto Vercel a parte su `tramafootball.com` (`PIANO_SITO.md`, 03/12) | SEO e velocità senza caricare l'app; anteprime nelle chat senza JavaScript; una lavagna ritirata sparisce in minuti senza deploy | pagine pubbliche dentro l'app; SPA; tutto generato alla build |
| A5 | **Area giocatore e genitore nella stessa app**, rotte proprie con un bundle minimo | stesso accesso e stessi consensi; un solo codice per le notifiche | app separata per i giocatori |
| A6 | **Funzioni server su Vercel** (cartella `api/` del progetto dell'app, TypeScript), che usano i pacchetti puri | coerente con i documenti di funzione e con `api/ai.js` di TrainMind; stessi tipi del client | Supabase Edge Functions (Deno, secondo ambiente da tenere allineato) |
| A7 | **Job sul database con `pg_cron`**; job che toccano lo Storage con Vercel Cron | la conservazione limitata non deve dipendere da un servizio esterno | tutto da Vercel Cron |
| A8 | **Un solo progetto Supabase** (quello attuale, `mind`, Francoforte) finché l'utilizzatore è uno; i test RLS girano sul Postgres locale (`test:db`), le anteprime Vercel usano l'archivio del browser. Copia dei dati con `pnpm db:dump` sul Mac (cifrata, fuori da git) prima di ogni migrazione | niente costi né doppio lavoro adesso; i dati veri sono pochi e di un solo titolare | due progetti subito (rimandato alla vendita, §8) |
| A9 | **Permessi e limiti nel database** (RLS, trigger, RPC `security definer`); il client controlla solo ciò che avviene nel browser | già deciso in `TRAINMIND_SCORPORO.md` §12.1; vale anche per Match | controlli nell'app |
| A10 | **Match parla con Trama solo via RPC** (`match_model`, `submit_match_analysis`, `register_session_clip`), mai con le tabelle | si può cambiare lo schema senza rompere le versioni di Match installate | accesso diretto alle tabelle con RLS |
| A11 | **Il collegamento di Match vive nel motore Python** (`engine/matchmind/trama_link/`): accesso PKCE con ritorno su `http://127.0.0.1:<porta>/auth` (il motore è già un server locale), token nel Portachiavi con `keyring` | i token non entrano nella WebView; niente URL scheme da registrare nell'avviatore | URL scheme `trama-match://` (fragile con l'avviatore attuale); token nell'interfaccia |
| A12 | **Il video resta sul Mac**: a Trama arrivano conteggi per principio e, su richiesta, clip brevi (≤ 30 s) nello Storage privato | costi, privacy, liberatorie | caricare le partite intere |
| A13 | **Moduli dei diritti**: `board`, `train`, `squad`, `match`; livelli `free`, `pro`, `club` | allinea §12.3 (che diceva `club` come modulo) a `BRAND.md` §1: «Club» è solo un piano | `club` come modulo |
| A14 | **Formati versionati** (`board/n`, `session/n`, `match-analysis/n`) con migrazione e test; migrazioni SQL solo in coda | regola già in `CLAUDE.md`; ora vale anche per i contratti tra i repo | — |
| A15 | **TrainMind classic** resta in sola lettura (solo per l'import dei backup) e si spegne dopo una stagione | nessuna perdita per chi arriva da TrainMind | doppio sviluppo |

## 4. I blocchi, uno per uno

### 4.1 L'app unica (`apps/web`)
- **Guscio**: accesso con Google (Apple con le app per iPad), scelta dell'organizzazione e della squadra, rotte per modulo, contesto dei diritti
  (`my_entitlements`, `useEntitlement`, `useLimit`), layout Regia, avvisi, salvataggi, errori in italiano.
- **Oggi** (PR #22 e blocco 3): barra della suite accesa dai diritti (`my_entitlements`), moduli in `src/modules/` caricati a richiesta
  (`board` con lavagne ed editor; `train` e `squad` come pagine d'attesa), Squadra del nucleo (rosa, calendario, presenze con RPE e
  minuti), spazio personale al primo accesso, `MemoryCoreData` senza account.
- **Navigazione** (piano 2.0, T4, 23/11; prima versione approvata da Stefano il 21/11): colonna fissa in `SuiteNav.tsx`. In cima la
  **squadra attiva** (`team/team.tsx`: nome, stagione, scelta tra più squadre) con sotto **Rosa, Calendario e Staff** (nucleo: visibili
  con qualsiasi modulo attivo, decisione del 23/11); poi **Cerca** (⌘K); poi «Oggi» e i prodotti attivi (Train, Squad, Board), ognuno con
  il suo logo (`packages/tokens/icons`) e il suo colore (`--trama-product-*`) e, quando è aperto, le sue sezioni: Train › Settimana,
  Stagione, Metodo e modello, Libreria; Squad › Partite, Classifica, Squalifiche; in fondo l'assistente, il tema e l'uscita. Su
  telefono la colonna è una barra in basso a cinque voci (Oggi, Train, Squad, Board, la squadra) e in alto una striscia con le sezioni,
  Cerca e l'assistente. Le pagine stanno in un solo elenco (`src/shell/pages.ts`) che usano sia la colonna sia ⌘K; le **rotte non
  cambiano** (`#/oggi`, `#/settimana/...`, `#/partite/...`, `#/squadra/...`, `#/`). Un prodotto nuovo aggiunge le sue pagine lì, mai
  una voce sparsa.
- **Seduta** (piano 2.0, T6): pannello nella Settimana (`#/settimana/seduta/<lunedì>/<id>`) come anteprima, pagina intera in `#/settimana/seduta/<id>` (`modules/train/session/SessionPage.tsx`); i pezzi (`ExerciseList`, `ExerciseDetail`, `TeamsPanel`, `LibraryDialog`, `DrawDialog`) stanno in `modules/train/session/` e la modalità campo usa gli stessi dove non tocca l'offline.
- **⌘K** (`src/shell/commands.tsx`, `CommandPalette` di `@trama/ui`): ⌘K / Ctrl+K da ogni pagina o «Cerca» nella colonna; ogni pagina
  che l'organizzazione ha, i giocatori della squadra (scheda), le altre squadre, l'assistente e il tema.
- **Guscio**: l'assistente è una colonna fissa a destra (la pagina gli fa posto, a tutto schermo sul telefono), mai un pulsante
  flottante; i salvataggi automatici si vedono con un solo indicatore (`SaveIndicator`, lavagna e piano gara) e le conferme
  («Salvato», «Metodo salvato»…) con i messaggi in sovrimpressione di `ToastProvider`, montato una volta in `App.tsx`.
- **Il giocatore** (decisione di Stefano del 22/11, dopo le sovrapposizioni tra Train e Squad): una sola scheda, aperta da
  Squad › Rosa (`#/squadra/giocatore/<id>`, nucleo). Contiene i dati (numero, ruoli, piede, anno), la **disponibilità** (infortunato,
  malato, in dubbio, assente, squalificato, dal giorno al rientro previsto, nota libera senza diagnosi) e, solo con Train, il riepilogo
  della stagione, le valutazioni e la stampa per il colloquio. Train non ha più un elenco suo: i vecchi indirizzi
  `#/settimana/giocatori/…` portano alla scheda. Le **presenze e l'RPE di una seduta** si segnano dentro la seduta di Train (stesso dato
  di `attendance`); il calendario di Squad le tiene per chi non ha Train e per le partite.
- **«Oggi»** (`src/today/`, `#/oggi`, pagina d'ingresso dopo l'accesso): solo ciò che attraversa i prodotti o chiede un'azione oggi
  (cose da fare con il colore del prodotto, seduta di oggi, prossima partita, chi c'è, la settimana in numeri, «da allenare», lavagne
  recenti). Il dettaglio resta dentro i prodotti; l'assistente AI resta in Train.
- **Moduli**: `board`, `train`, `squad`, `club` (vista del DS e impostazioni della società), `player` (area giocatore e genitore: RPE,
  benessere, convocazioni, consensi), `admin` (dashboard della beta, solo per l'amministratore: `docs/BETA_ADMIN.md`, approvata il 25/11). Rosa, calendario e presenze sono **nucleo**: si vedono con qualsiasi modulo attivo.
- **Offline**: solo la modalità campo di Train (dati della seduta in IndexedDB, coda di operazioni idempotenti, tutto cancellato al logout;
  mai i valori di benessere). Il resto dell'app richiede la rete.
- **Regola**: un modulo legge il nucleo, scrive solo le proprie tabelle e arricchisce gli altri solo se attivi (`TRAINMIND_SCORPORO.md` §6).

### 4.2 Pacchetti di `mind`

| Pacchetto | Stato | Note |
|---|---|---|
| `board-core`, `board-render`, `board-editor`, `board-player`, `board-export`, `board-store` | fatti | Regia da portare in export e player |
| `core-data` | fatto | client e tipi del nucleo |
| `method`, `lineup` | fatti | le RPC SQL devono dare gli stessi risultati (test di confronto) |
| `tokens` | fatto | copiato in `matchmind` con `sync:matchmind` |
| `plans` | fatto (20/11) | catalogo (solo il piano gratuito), diritti, limiti; genera la migrazione di `plan_limits` (`plans:sync`) |
| `ui` | fatto (23/11, piano 2.0 T3) | componenti React della suite (base, struttura, calcio) con stili solo dai token (`ui.css`, classi `tu-`); catalogo e screenshot di controllo in `apps/board-demo` (`catalog.html`, `pnpm --filter board-demo catalog`); Trama Match tiene i suoi `components/` con la stessa specifica |
| `contracts` | da fare | schemi Zod di `match-analysis/1`, modello di gioco, licenza di Match; esporta JSON Schema per Python |

Nessun pacchetto dipende da un'app (regola ESLint); i pacchetti di logica non dipendono dal DOM né da React; `ui` è l'unico pacchetto React e usa `board-render` per le miniature.

### 4.3 Funzioni server (Vercel)

| Rotta | Cosa fa | Documento |
|---|---|---|
| `POST /api/billing/webhook` | eventi di Paddle firmati → `billing_apply_event` (solo chiave segreta: idempotenza, ordine, `subscriptions`) → `refresh_entitlements` dal trigger | `TRAINMIND_SCORPORO.md` §12.5, `PIANO_VENDITA.md` V2 |
| `POST /api/billing/portal` | portale cliente di Paddle per l'abbonamento dell'organizzazione (letto col token dell'utente: solo i proprietari) | `PIANO_VENDITA.md` V3 |
| `POST /api/licenses/issue`, `/renew` | licenza di Match firmata Ed25519 (chiave privata solo nelle variabili d'ambiente) | §12.7 |
| `POST /api/ai` | fatto (21/11): proposta della settimana (`week`), esercizi della seduta (`session`), assistente (`chat`); la richiesta con un nome della rosa viene rifiutata; dal 25/11 crediti mensili per persona secondo il piano (`plan_limits.ai_credits_monthly`: gratuito 20, Pro e Club 60; domanda 1, seduta 2, settimana 4) e tetto in euro di ciò che il piano gratuito spende in un mese (`private.ai_settings`, 20 € per partire): `ai_begin` prima della chiamata, `ai_end` dopo con i token e il costo vero, `ai_usage` non più leggibile né scrivibile dall'API (migrazione `20261125150000_ai_credits.sql`). L'amministratore non ha limiti e resta fuori dal tetto | `TRAIN_STAGIONE_E_GIOCATORI.md` §8 |
| `GET /b/:slug` (progetto del sito) | lavagna condivisa come pagina HTML con lettore e anteprima, `noindex`, cache CDN 60 s; legge `get_shared_board` con la chiave pubblica; `/b/:slug.png` immagine Open Graph 1200 × 630 | `BOARDMIND_PROGETTAZIONE.md` §9.2, `PIANO_SITO.md` §4, §7c |
| `GET /libreria`, `/libreria/:slug`, `/sitemap.xml` (progetto del sito) | libreria pubblica e sitemap, cache CDN 5 min; leggono `library_boards` con la chiave pubblica (RLS, sola lettura); `/libreria/:slug.png` immagine Open Graph (resvg in WebAssembly dentro la funzione, caratteri TTF di `@trama/tokens`) | `PIANO_SITO.md` §5, §7c |
| `POST /api/push/*` | iscrizioni e invio delle notifiche Web Push | `TRAIN_STAGIONE_E_GIOCATORI.md` F3 |
| cron | clip scadute (Storage), solleciti RPE | `MATCH_TRAIN_COLLEGAMENTO.md` §4 |
| `GET /api/beta-digest` (cron del lunedì) | riepilogo della beta per email agli admin: `beta_digest()` con la chiave segreta, invio con Resend | `BETA_ADMIN.md` §10 |

Ogni funzione usa la chiave dell'utente per leggere (RLS) e la chiave di servizio solo dove serve davvero (webhook, cron).

### 4.4 Supabase

Aree (tabelle in `public` con RLS, funzioni di supporto in `private`):

| Area | Tabelle principali | Stato |
|---|---|---|
| nucleo | `orgs`, `teams`, `members`, `players`, `player_guardians`, `events`, `attendance`, `availability` | fatto |
| board | `boards`, `drills` (+ `drill_meta`, `drill_principles` di F2), `library_boards` (libreria pubblica del sito, sola lettura per tutti, `PIANO_SITO.md` §5) | fatto (`library_boards` dal 03/12) |
| train | stagioni, cicli, principi, sedute (`sessions`, documento `session/1`, poi `session/2`), carichi, benessere, valutazioni, `week_reviews` | `sessions` (blocco 5), `consents` e `wellness` (blocco 5b), `principles`, `seasons`, `cycles`, `cycle_principles` (F1), `session_ratings`, `evaluation_templates`, `evaluations` (F9, F4), `client_ops`, `session_timers` (F6), `share_links` (F5) fatti |
| squad | `callups`, `lineups`, `match_players`, `discipline_rules` (`docs/SQUAD_BASE.md`) | base fatta (20/11) |
| match | `match_analyses`, `match_findings`, `tag_principle_map`, `session_clips` | da fare |
| billing | `subscriptions`, `entitlements`, `plan_limits`, `plan_prices`, `trials_used`, `webhook_events`, `licenses` | fatto tranne `licenses` (20/11, applicato al progetto); `plan_prices` e `billing_apply_event` dal 03/12 (`PIANO_VENDITA.md` V2) |
| privacy | consensi (tipo, chi, quando, revoca), registro delle cancellazioni | da fare |
| beta | `private.admins`, `beta_testers`, `usage_events`, `usage_daily`, `feedback`, `client_errors`; RPC `track`, `report_error`, `admin_*` (`docs/BETA_ADMIN.md`) | P1, P2 e P3 fatte (25/11) |

Storage privato: `session-clips` (URL firmati di 10 minuti), `exports`, `photos`, `feedback` (immagini delle segnalazioni della beta, coperte dal tester, lette solo dall'admin). Conservazione con `pg_cron` secondo
`TRAIN_STAGIONE_E_GIOCATORI.md` §8.

### 4.5 Trama Match (`matchmind`)

Com'è oggi: interfaccia React in una finestra nativa (pywebview), motore FastAPI locale con SQLite per progetto, modelli ONNX installati a
parte, rose e cronaca da ESPN, xG da Understat, report con chiave AI dell'analista, aggiornamento con `git pull`. Va benissimo per uso personale.

**Nessun passo indietro.** L'analisi AI (pre-analisi, visione, proposte tarate, ordine per importanza, metriche), l'editor, l'export e il
report restano come sono e continuano a crescere nel loro repo. Entrare nella suite vuol dire **aggiungere** un collegamento, non riscrivere né
spostare: niente di Match passa nel monorepo, niente viene semplificato per somigliare alle app web.

Cosa aggiungere per entrare nella suite:
1. **`trama_link`** nel motore (A11): accesso, modello di gioco in cache, coda degli invii, clip per le sedute.
2. **Principi sulle clip** e mappatura dei tag (`MATCH_TRAIN_COLLEGAMENTO.md` R2), con lo schema da `@trama/contracts`.
3. **Token del marchio** dalla copia generata `vendor/trama/` al posto dei valori scritti in `global.css`.
4. **Licenza** verificata all'avvio (§12.7): solo quando si vende; fino ad allora Match funziona come oggi.

Cosa serve **prima di venderla** (non prima di collegarla, e senza toccare l'uso personale). Per i modelli la strada è riaddestrare
modelli equivalenti con licenza permissiva sugli stessi dati, o comprare la licenza commerciale: **le prestazioni attuali sono il riferimento
da non peggiorare**, misurate con gli strumenti di `scripts/eval/`.

| Ostacolo | Oggi | Strada |
|---|---|---|
| Licenza dei modelli | sagome con un modello AGPL-3.0, rilevatore e punti del campo addestrati con lo stesso strumento, punti del campo senza licenza chiara | modelli con licenza permissiva riaddestrati sugli stessi dati, oppure licenza commerciale; verifica legale prima del primo incasso |
| Fonti dei dati | servizi non ufficiali (ESPN, Understat, FotMob) | fonte con licenza commerciale per la versione venduta; quelle attuali solo in uso personale |
| Chiave AI | dell'analista, in `segreti.json` | passa da `/api/ai/*` con il limite della licenza; la chiave propria resta un'opzione |
| Distribuzione | avviatore firmato + `git pull` | `.app` autonoma (Python, ffmpeg e modelli dentro), firmata e notarizzata, costruita su GitHub Actions macOS, con aggiornamenti automatici |

### 4.6 Piani

| Piano | Diritti concessi | Quando si vende |
|---|---|---|
| Free | `board: free` (ogni organizzazione nasce così) | da subito |
| Pro | `board: pro` | fine fase B |
| Coach | `train: pro`, `squad: pro`, `board: pro` | fine fase C |
| Club | `train: club`, `squad: club`, `board: club`, posti | fase E, con una società pilota |
| Match | `match: pro` + licenza desktop | fase D, dopo gli ostacoli di §4.5 |

Il catalogo vive solo in `packages/plans`; il database lo riceve da una migrazione generata. Scaduto = sola lettura.

### 4.7 Ambienti e flusso

| Ambiente | App | Database | Uso |
|---|---|---|---|
| locale | `pnpm dev`, senza variabili = archivio del browser | Postgres locale per `test:db` | sviluppo e test |
| anteprima | Vercel, una per PR | nessuno (archivio del browser) | prove dell'interfaccia |
| in uso | l'indirizzo Vercel attuale, poi `app.tramafootball.com` | `mind` | Stefano: Vis Nova, colleghi in prova |

- Un ramo e una PR per blocco, merge solo con la CI verde; nelle sessioni cloud `gh` autenticato.
- Una worktree per sessione; prima di iniziare un blocco, la riga «in corso» in `docs/STATO.md`.
- `matchmind` ha la sua CI; un test di contratto in ciascun repo legge gli stessi esempi di `@trama/contracts`.

## 5. Flussi principali

1. **Partita → settimana.** Match invia `match-analysis/1` → `match_findings` per principio → Train mostra «visti in partita» nella copertura
   e suggerisce gli esercizi → le sedute possono avere clip allegate.
2. **Settimana → partita.** Presenze e RPE (giocatori) → carichi e prontezza (`method`) → formazione proposta in Squad (`lineup`).
3. **Lavagna ovunque.** Un documento `board/n` si disegna con lo stesso motore nell'editor, nelle sedute, nel lettore pubblico, negli export e,
   in futuro, da un'azione di Match («Da partita a lavagna»).
4. **Pagamento → moduli.** Checkout con `org_id` → webhook → `subscriptions` → `entitlements` → l'app accende i moduli; Match riceve la licenza.

## 6. Prossimi passi, in ordine

Ogni riga è un blocco che una sessione chiude con una PR. Il criterio di uscita della fase A resta: **una squadra programma una settimana intera
sull'app nuova** (dal 03/12 partendo da un account pulito, `ROADMAP.md` §0).

| # | Blocco | Repo | Uscita |
|---|---|---|---|
| 1 | `gh` autenticato nelle sessioni cloud, `pnpm db:dump` per la copia dei dati | mind | una PR aperta e chiusa da una sessione; una copia ripristinata in locale |
| 2 | `packages/plans` + area billing (senza MoR) + `my_entitlements` | mind | test RLS: un'organizzazione nuova ha solo `board: free` |
| 3 | Moduli e diritti nell'app unica: `src/modules/<modulo>`, rotte a richiesta, navigazione accesa da `my_entitlements` | mind | un'organizzazione senza `train` non vede Train; le e2e di oggi restano verdi |
| 4 | Import di un backup di TrainMind nel nucleo, confronto con TrainMind classic | mind | stessi carichi e presenze sul backup reale |
| 5 | Train: settimana (calendario MD, carichi, prontezza) | mind | una squadra pianifica una settimana |
| 6 | Train: seduta con lavagna, stampa per il campo | mind | una seduta stampata e usata in campo |
| 7 | Regia in `board-export` e `board-player` | mind | cartelli e video con barre tagliate e riquadro di fase |
| 8 | `pnpm sync:matchmind` (comando fatto il 21/11, da lanciare sul repo di Match): token e contratti copiati in `matchmind/vendor/trama/`; l'interfaccia di Match legge i colori da lì | mind, matchmind | nessun colore scritto a mano in `global.css`; analisi AI e taratura invariate |
| 9 | Verifica delle licenze di modelli e fonti dati di Match (solo indagine, in parallelo) | matchmind | elenco delle sostituzioni con costi |

Dopo il blocco 6 si chiude la fase A e si apre la B (pagamenti, Board Pro, sito, Train F1) come da `ROADMAP.md`.

## 7. Cosa non fare

- Non mettere logica nelle app che serve anche al database o a Match: va in un pacchetto puro.
- Non leggere tabelle da Match: solo RPC.
- Non aggiungere un terzo backend (funzioni Supabase, server propri) finché Vercel + Supabase bastano.
- Non vendere Match con modelli o fonti dati senza licenza commerciale.
- Non mandare nomi di giocatori all'AI, né dati veri nelle anteprime.
- Non togliere né semplificare nulla di Trama Match per farla entrare nella suite: l'integrazione è solo un'aggiunta (§4.5).

## 8. Quando si vende

Da decidere al primo cliente pagante, non prima:
- secondo progetto Supabase (`trama-prod` con backup e ripristino a un istante; l'attuale diventa sviluppo) e accordi per il trattamento dei dati;
- pagamenti con il MoR e licenze di Match (le tabelle di billing e `plans` esistono già dal blocco 2, con i soli piani gratuiti);
- GitHub Packages al posto della copia generata, se ci sarà un secondo sviluppatore;
- per Match: modelli e fonti dati con licenza commerciale, chiave AI dal server, `.app` autonoma firmata.
