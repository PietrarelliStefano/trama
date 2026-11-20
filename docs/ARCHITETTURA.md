# Trama: architettura di riferimento

> Stato: **approvata come riferimento** il 20 novembre 2026, dopo l'analisi dei repo `mind` e `matchmind` e dei documenti di
> progettazione. È lo schema su cui si decidono i prossimi passi: un blocco di lavoro che non ci sta dentro cambia prima questo documento.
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
│ app unica (oggi apps/boardmind)     apps/site                 │  repo mind
│  guscio: accesso, diritti, Regia    sito, lavagne condivise,  │
│  moduli: Board · Train · Squad ·    planner di seduta (SEO)   │
│          Club (DS) · Area giocatore                           │
└──────────────┬────────────────────────────────┬───────────────┘
               │ pacchetti @mind/*              │
┌──────────────┴───────────────┐   ┌────────────┴───────────────┐
│ logica pura: board-core,     │   │ Trama Match (app Mac)      │  repo matchmind
│ method, lineup, core-data,   │   │  interfaccia React         │
│ plans, contracts             │   │  motore Python locale:     │
│ interfaccia: board-render,   │   │  video, visione, report    │
│ -editor, -player, -export,   │   │  trama_link (collegamento) │
│ -store, tokens               │   └────────────┬───────────────┘
└──────────────┬───────────────┘   tokens e contracts da GitHub Packages
               │                                │ solo RPC, mai tabelle
┌──────────────┴────────────────────────────────┴───────────────┐
│ Funzioni server (Vercel, cartella api/): pagamenti, licenze   │  repo mind
│ di Match, AI senza nomi, lavagne condivise, notifiche, cron   │
├───────────────────────────────────────────────────────────────┤
│ Supabase UE, un progetto per ambiente: Auth · Postgres + RLS  │
│ (nucleo, board, train, squad, match, billing, privacy) ·      │
│ RPC di calcolo · Storage privato · pg_cron                    │
└───────────────────────────────────────────────────────────────┘
  Esterni: Merchant of Record · fornitore AI · Web Push · GitHub (CI, Packages, macOS) · Apple (firma) · fonti dati con licenza
```

## 3. Decisioni

| # | Decisione | Perché | Alternativa scartata |
|---|---|---|---|
| A1 | **Due repo**: `mind` (web, pacchetti, backend, funzioni) e `matchmind` (app Mac) | Match è Python + video + modelli locali, gira offline e ha un altro ciclo di rilascio | monorepo unico: CI pesante e due linguaggi in ogni PR, senza nulla di condiviso a runtime |
| A2 | Tra i repo solo **contratti versionati**: `@mind/contracts` (schemi Zod esportati anche in JSON Schema) e `@mind/tokens`, pubblicati su GitHub Packages privato | il formato dell'invio di Match e quello di Train non possono divergere senza che un test fallisca | copiare i tipi a mano nei due repo |
| A3 | **Un'app web unica** (decisione di Stefano del 20/11: `apps/boardmind` diventa l'app di Trama, la cartella si rinomina solo se servirà) con moduli in `src/modules/<modulo>/`, caricati a richiesta e accesi dai diritti | un login, una navigazione, un deploy; il piano Coach è una lista di diritti, non tre app | un'app per prodotto; moduli come pacchetti separati (troppa cerimonia per codice che usa solo l'app) |
| A4 | `apps/site` separato: sito, pagine dei piani, lettore delle lavagne condivise, planner di seduta gratuito | SEO e velocità senza caricare l'app; il lettore è `board-player` | pagine pubbliche dentro l'app |
| A5 | **Area giocatore e genitore nella stessa app**, rotte proprie con un bundle minimo | stesso accesso e stessi consensi; un solo codice per le notifiche | app separata per i giocatori |
| A6 | **Funzioni server su Vercel** (cartella `api/` del progetto dell'app, TypeScript), che usano i pacchetti puri | coerente con i documenti di funzione e con `api/ai.js` di TrainMind; stessi tipi del client | Supabase Edge Functions (Deno, secondo ambiente da tenere allineato) |
| A7 | **Job sul database con `pg_cron`**; job che toccano lo Storage con Vercel Cron | la conservazione limitata non deve dipendere da un servizio esterno | tutto da Vercel Cron |
| A8 | **Un progetto Supabase per ambiente**: `trama-dev` (dati finti, test RLS, anteprime) e `trama-prod` (backup giornalieri, ripristino a un istante prima dei dati dei giocatori) | i dati dei minori non passano mai da un ambiente di prova | un solo progetto con schemi separati |
| A9 | **Permessi e limiti nel database** (RLS, trigger, RPC `security definer`); il client controlla solo ciò che avviene nel browser | già deciso in `TRAINMIND_SCORPORO.md` §12.1; vale anche per Match | controlli nell'app |
| A10 | **Match parla con Trama solo via RPC** (`match_model`, `submit_match_analysis`, `register_session_clip`), mai con le tabelle | si può cambiare lo schema senza rompere le versioni di Match installate | accesso diretto alle tabelle con RLS |
| A11 | **Il collegamento di Match vive nel motore Python** (`engine/matchmind/trama_link/`): accesso PKCE con ritorno su `http://127.0.0.1:<porta>/auth` (il motore è già un server locale), token nel Portachiavi con `keyring` | i token non entrano nella WebView; niente URL scheme da registrare nell'avviatore | URL scheme `trama-match://` (fragile con l'avviatore attuale); token nell'interfaccia |
| A12 | **Il video resta sul Mac**: a Trama arrivano conteggi per principio e, su richiesta, clip brevi (≤ 30 s) nello Storage privato | costi, privacy, liberatorie | caricare le partite intere |
| A13 | **Moduli dei diritti**: `board`, `train`, `squad`, `match`; livelli `free`, `pro`, `club` | allinea §12.3 (che diceva `club` come modulo) a `BRAND.md` §1: «Club» è solo un piano | `club` come modulo |
| A14 | **Formati versionati** (`board/n`, `session/n`, `match-analysis/n`) con migrazione e test; migrazioni SQL solo in coda | regola già in `CLAUDE.md`; ora vale anche per i contratti tra i repo | — |
| A15 | **TrainMind classic** resta in uso fino al passaggio della Cosov, poi sola lettura e spento dopo una stagione | nessuna perdita per il primo cliente | doppio sviluppo |

## 4. I blocchi, uno per uno

### 4.1 L'app unica (`apps/boardmind`)
- **Guscio**: accesso con Google (Apple con le app per iPad), scelta dell'organizzazione e della squadra, rotte per modulo, contesto dei diritti
  (`my_entitlements`, `useEntitlement`, `useLimit`), layout Regia, avvisi, salvataggi, errori in italiano.
- **Oggi** (PR #22): barra della suite con Lavagne e Squadra (rosa, calendario, presenze con RPE e minuti sul nucleo), spazio personale al
  primo accesso, `MemoryCoreData` senza account.
- **Moduli**: `board`, `train`, `squad`, `club` (vista del DS e impostazioni della società), `player` (area giocatore e genitore: RPE,
  benessere, convocazioni, consensi). Rosa, calendario e presenze sono **nucleo**: si vedono con qualsiasi modulo attivo.
- **Offline**: solo la modalità campo di Train (dati della seduta in IndexedDB, coda di operazioni idempotenti, tutto cancellato al logout;
  mai i valori di benessere). Il resto dell'app richiede la rete.
- **Regola**: un modulo legge il nucleo, scrive solo le proprie tabelle e arricchisce gli altri solo se attivi (`TRAINMIND_SCORPORO.md` §6).

### 4.2 Pacchetti di `mind`

| Pacchetto | Stato | Note |
|---|---|---|
| `board-core`, `board-render`, `board-editor`, `board-player`, `board-export`, `board-store` | fatti | Regia da portare in export e player |
| `core-data` | fatto | client e tipi del nucleo |
| `method`, `lineup` | fatti | le RPC SQL devono dare gli stessi risultati (test di confronto) |
| `tokens` | fatto | da pubblicare per `matchmind` |
| `plans` | da fare | catalogo, diritti, limiti; genera la migrazione di `plan_limits` (`plans:sync`) |
| `contracts` | da fare | schemi Zod di `match-analysis/1`, modello di gioco, licenza di Match; esporta JSON Schema per Python |

Nessun pacchetto dipende da un'app; i pacchetti di logica non dipendono dal DOM né da React.

### 4.3 Funzioni server (Vercel)

| Rotta | Cosa fa | Documento |
|---|---|---|
| `POST /api/billing/webhook` | eventi del MoR → `subscriptions` → `refresh_entitlements` | `TRAINMIND_SCORPORO.md` §12.5 |
| `POST /api/licenses/issue`, `/renew` | licenza di Match firmata Ed25519 (chiave privata solo nelle variabili d'ambiente) | §12.7 |
| `POST /api/ai/*` | esercizio, seduta, riepilogo della settimana, lavagna da testo; pseudonimi al posto dei nomi, limiti dal piano | `TRAIN_STAGIONE_E_GIOCATORI.md` §8 |
| `GET /api/b/:slug` | lavagna condivisa per il lettore (cache CDN) | `BOARDMIND_PROGETTAZIONE.md` §9.2 |
| `POST /api/push/*` | iscrizioni e invio delle notifiche Web Push | `TRAIN_STAGIONE_E_GIOCATORI.md` F3 |
| cron | clip scadute (Storage), solleciti RPE | `MATCH_TRAIN_COLLEGAMENTO.md` §4 |

Ogni funzione usa la chiave dell'utente per leggere (RLS) e la chiave di servizio solo dove serve davvero (webhook, cron).

### 4.4 Supabase

Aree (tabelle in `public` con RLS, funzioni di supporto in `private`):

| Area | Tabelle principali | Stato |
|---|---|---|
| nucleo | `orgs`, `teams`, `members`, `players`, `player_guardians`, `events`, `attendance`, `availability` | fatto |
| board | `boards`, `drills` | `boards` fatto |
| train | stagioni, cicli, principi, sedute (`session/2`), carichi, benessere, valutazioni, `week_reviews` | da fare |
| squad | convocazioni, distinte, risultati, squalifiche | da fare |
| match | `match_analyses`, `match_findings`, `tag_principle_map`, `session_clips` | da fare |
| billing | `subscriptions`, `entitlements`, `plan_limits`, `trials_used`, `webhook_events`, `licenses` | da fare |
| privacy | consensi (tipo, chi, quando, revoca), registro delle cancellazioni | da fare |

Storage privato: `session-clips` (URL firmati di 10 minuti), `exports`, `photos`. Conservazione con `pg_cron` secondo
`TRAIN_STAGIONE_E_GIOCATORI.md` §8.

### 4.5 Trama Match (`matchmind`)

Com'è oggi: interfaccia React in una finestra nativa (pywebview), motore FastAPI locale con SQLite per progetto, modelli ONNX installati a
parte, rose e cronaca da ESPN, xG da Understat, report con chiave AI dell'analista, aggiornamento con `git pull`. Va benissimo per uso personale.

Cosa aggiungere per entrare nella suite:
1. **`trama_link`** nel motore (A11): accesso, modello di gioco in cache, coda degli invii, clip per le sedute.
2. **Principi sulle clip** e mappatura dei tag (`MATCH_TRAIN_COLLEGAMENTO.md` R2), con lo schema da `@mind/contracts`.
3. **Token del marchio** da `@mind/tokens` al posto della copia in `global.css`.
4. **Licenza** verificata all'avvio (§12.7); senza licenza resta l'uso personale offline.

Cosa serve **prima di venderla** (non prima di collegarla):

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
| anteprima | Vercel, una per PR | `trama-dev` | prove con dati finti |
| produzione | `app.tramafootball.com`, sito su `tramafootball.com` | `trama-prod` | Cosov, beta, clienti |

- Un ramo e una PR per blocco, merge solo con la CI verde; nelle sessioni cloud `gh` autenticato.
- Una worktree per sessione; prima di iniziare un blocco, la riga «in corso» in `docs/STATO.md`.
- `matchmind` ha la sua CI; un test di contratto in ciascun repo legge gli stessi esempi di `@mind/contracts`.

## 5. Flussi principali

1. **Partita → settimana.** Match invia `match-analysis/1` → `match_findings` per principio → Train mostra «visti in partita» nella copertura
   e suggerisce gli esercizi → le sedute possono avere clip allegate.
2. **Settimana → partita.** Presenze e RPE (giocatori) → carichi e prontezza (`method`) → formazione proposta in Squad (`lineup`).
3. **Lavagna ovunque.** Un documento `board/n` si disegna con lo stesso motore nell'editor, nelle sedute, nel lettore pubblico, negli export e,
   in futuro, da un'azione di Match («Da partita a lavagna»).
4. **Pagamento → moduli.** Checkout con `org_id` → webhook → `subscriptions` → `entitlements` → l'app accende i moduli; Match riceve la licenza.

## 6. Prossimi passi, in ordine

Ogni riga è un blocco che una sessione chiude con una PR. Il criterio di uscita della fase A resta: **la Cosov programma una settimana intera
sull'app nuova**.

| # | Blocco | Repo | Uscita |
|---|---|---|---|
| 1 | Progetti `trama-dev` e `trama-prod`, variabili su Vercel per ambiente, `gh` nelle sessioni | mind | anteprima di una PR collegata a `trama-dev` |
| 2 | `packages/plans` + area billing (senza MoR) + `my_entitlements` | mind | test RLS: un'organizzazione nuova ha solo `board: free` |
| 3 | Moduli e diritti nell'app unica: `src/modules/<modulo>`, rotte a richiesta, navigazione accesa da `my_entitlements` | mind | un'organizzazione senza `train` non vede Train; le e2e di oggi restano verdi |
| 4 | Import del backup Cosov nel nucleo, confronto con TrainMind classic | mind | stessi carichi e presenze sul backup reale |
| 5 | Train: settimana (calendario MD, carichi, prontezza) | mind | la Cosov pianifica una settimana |
| 6 | Train: seduta con lavagna, stampa per il campo | mind | una seduta stampata e usata in campo |
| 7 | Regia in `board-export` e `board-player` | mind | cartelli e video con barre tagliate e riquadro di fase |
| 8 | `@mind/tokens` e `@mind/contracts` su GitHub Packages; `matchmind` usa i token | mind, matchmind | nessun colore copiato in `global.css` |
| 9 | Verifica delle licenze di modelli e fonti dati di Match (solo indagine, in parallelo) | matchmind | elenco delle sostituzioni con costi |

Dopo il blocco 6 si chiude la fase A e si apre la B (pagamenti, Board Pro, sito, Train F1) come da `ROADMAP.md`.

## 7. Cosa non fare

- Non mettere logica nelle app che serve anche al database o a Match: va in un pacchetto puro.
- Non leggere tabelle da Match: solo RPC.
- Non aggiungere un terzo backend (funzioni Supabase, server propri) finché Vercel + Supabase bastano.
- Non vendere Match con modelli o fonti dati senza licenza commerciale.
- Non portare dati di giocatori reali in `trama-dev`, né nomi verso l'AI.
