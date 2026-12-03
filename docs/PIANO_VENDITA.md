# Trama: piano di azione della vendita (corsia 4)

Stato al 03/12/2026, su `trama` (`b352b2a`). Origine: `docs/ROADMAP.md` v3 §0 (corsia 4) e §3, `docs/TRAINMIND_SCORPORO.md` §12,
`docs/ARCHITETTURA.md` A13, §4.3 e §4.6. Chi prende un blocco scrive in `docs/STATO.md` «in corso: corsia 4, blocco, data».

## Obiettivo
Rendere Trama vendibile senza venderla ancora: Merchant of Record **Paddle** in sandbox, checkout dall'app, webhook firmati che
scrivono `subscriptions` (il database ricava da sé gli `entitlements`), **Trama Board Pro** come primo prodotto, pagina dei piani
nell'app; poi il pacchetto **Coach**. Il passaggio alla produzione (account Paddle con i dati fiscali, prezzi veri, variabili di
Production) è un blocco a parte che si fa solo con la conferma di Stefano.

## Perché Paddle
Merchant of Record: incassa a suo nome e versa IVA e imposte in tutti i paesi (OSS compreso), emette le fatture al cliente e gestisce
rimborsi e contestazioni; per una ditta individuale vuol dire niente registrazioni IVA estere. Lemon Squeezy sta passando a Stripe
Managed Payments (proposta del 20/11 in `STATO.md`). Paddle Billing ha sandbox completa (`sandbox-api.paddle.com`,
`sandbox-buy.paddle.com`), checkout in sovrimpressione con Paddle.js, webhook firmati HMAC-SHA256 e portale cliente.

## Requisiti comuni
- **Il server decide** (§12.1): l'app apre il checkout e poi legge `my_entitlements`; diritti e abbonamenti li scrive solo il
  database, a partire dal webhook. Nessuno scrive `subscriptions` o `entitlements` dall'API (come oggi).
- **Chiavi solo nelle variabili di Vercel**, mai nel repo né nei test (nei test un segreto finto generato al momento). Quando una
  chiave serve, ci si ferma e la si chiede a Stefano, dicendo nome della variabile e ambiente (Preview o Production).
- **Spento di base.** Senza `VITE_PADDLE_ENV` l'app non mostra acquisti né cambia comportamento: un merge su `main` (che Vercel
  pubblica) non cambia nulla per chi usa l'app oggi. In Preview con `VITE_PADDLE_ENV=sandbox` si vede tutto. Accendere la vendita in
  Production è il blocco V7.
- **Un solo progetto Supabase** (A8): la sandbox scrive abbonamenti di prova nel database vero, solo per le organizzazioni di prova di
  Stefano. Le migrazioni sono una alla volta, con `pnpm db:dump` e `pnpm db:restore-check` legati con `&&` prima di `pnpm db:push`, e
  `db:push` solo dopo il sì di Stefano.
- **Prima di ogni PR** rebase su `main`; conflitti solo in `STATO.md`, risolti tenendo tutte le righe.
- **Proprietà dei file** (ROADMAP §0): la corsia 1 possiede `packages/ui`, `packages/tokens` e `styles.css`. Qui si usano i componenti
  che ci sono, senza restilizzare; le stringhe in `it.ts`.
- **Prezzi fuori dal codice**: l'app mostra i prezzi che Paddle calcola per il paese del cliente (`PricePreview`, IVA compresa);
  nel catalogo stanno solo gli id dei prezzi, che non sono segreti.

## Blocchi

| PR | Cosa | Dipende da | Chiavi | Migrazione |
|---|---|---|---|---|
| V1 ✅ 03/12 | Paddle in sandbox: configurazione, verifica della firma, prodotti nel catalogo | — | no (servono per la prova a mano) | no |
| V2 | Webhook firmati su `subscriptions` | V1 | `PADDLE_WEBHOOK_SECRET`, `SUPABASE_SECRET_KEY` (Preview) | sì: `billing_apply_event` |
| V3 | Checkout dall'app e ritorno «Attivazione in corso…», portale cliente | V2 | `VITE_PADDLE_CLIENT_TOKEN`, `PADDLE_API_KEY` (Preview) | no |
| V4 | Trama Board Pro: limiti del gratuito applicati, prodotto nel catalogo | V1 | no | sì: catalogo generato |
| V5 | Pagina dei piani nell'app | V3, V4 | no | no |
| V6 | Pacchetto Coach | V5 e decisione sul gratuito | no | sì: catalogo generato |
| V7 | Passaggio in produzione | tutto, conferma di Stefano | live (Production) | eventuale |

### V1 — Paddle in sandbox
- **Obiettivo:** il codice sa parlare con Paddle (sandbox o produzione) senza che una chiave entri nel repo.
- **Configurazione** (`apps/web/api/_billing/paddle.ts`): ambiente da `PADDLE_ENV` (`sandbox` | `production`, nessun valore = vendita
  spenta), indirizzo dell'API di conseguenza; `PADDLE_API_KEY` e `PADDLE_WEBHOOK_SECRET` letti solo lì. Elenco delle variabili mancanti
  per nome (mai il valore), come `beta-digest`.
- **Firma:** `Paddle-Signature: ts=…;h1=…`, HMAC-SHA256 di `ts:corpo grezzo` con il segreto; confronto a tempo costante; rifiuto se
  `ts` è più vecchio di 5 minuti (replay). Più `h1` ammessi (rotazione del segreto).
- **Catalogo** (`packages/plans`): `Product` prende `paddle: { sandbox?: string[]; production?: string[] }` (id dei prezzi `pri_…`) e
  `interval` (`month` | `year`) al posto di `morVariantIds`; funzioni `productOfPrice(priceId)` e `priceOf(prodotto, ambiente)` per
  l'app. `catalogProblems` rifiuta un id non valido e lo stesso prezzo in due prodotti. Il webhook non importa il catalogo (le funzioni
  Vercel non risolvono gli import senza `.js` dei pacchetti): la corrispondenza prezzo → prodotto arriva al database con la migrazione
  generata, nella tabella `plan_prices` (V2 la crea, V4 la riempie).
- **Accettazione:** test della firma (giusta, sbagliata di un byte, scaduta, segreto ruotato), test del catalogo.
- **A Stefano** (per la prova a mano, non per il merge): account sandbox su `sandbox-vendors.paddle.com`; prodotto «Trama Board Pro»
  con due prezzi (mensile e annuale) in euro; gli id `pri_…` si scrivono nel catalogo in V4.

### V2 — Webhook firmati su `subscriptions`
- **Rotta:** `POST /api/billing/webhook` (§12.5). Legge il corpo **grezzo** (la firma è sul testo esatto), verifica la firma, poi
  chiama la RPC `billing_apply_event` con la chiave segreta di Supabase. 200 entro 5 s; firma non valida 401; errore del database 500
  (Paddle ritenta).
- **Eventi:** `subscription.created`, `.updated`, `.activated`, `.trialing`, `.past_due`, `.paused`, `.resumed`, `.canceled`; tutti
  portano l'abbonamento intero. Gli altri si registrano e basta. Dal dato di Paddle: `id`, `status`, `custom_data.org_id`, prezzo del
  primo elemento → prodotto del catalogo, `current_billing_period.ends_at`, `customer_id`, `scheduled_change`.
- **Migrazione** `billing_events` (una sola): tabella `plan_prices` (`price_id`, `product_id`, `env`; scritta solo dalla migrazione
  generata, letta da chi ha un account); colonne nuove di `subscriptions` (`customer_id`, `price_id`, `cancel_at` dalla
  disdetta programmata, `updated_at`); funzione `public.billing_apply_event(p_event jsonb)` eseguibile **solo** da `service_role`, in
  una transazione: (1) `insert` in `webhook_events`, se l'id c'è già esce con `duplicate`; (2) se l'organizzazione non esiste o il
  prodotto non è nel catalogo registra l'evento ed esce con `ignored`; (3) se `occurred_at` è più vecchio di
  `updated_from_event_at` esce con `stale`; (4) `upsert` in `subscriptions` (il trigger esistente ricalcola i diritti). `webhook_events`
  tiene il corpo per 90 giorni (pulizia con la stessa funzione), senza email né indirizzi: si salva solo ciò che serve a ripetere
  l'evento (id, tipo, data, id dell'abbonamento e del cliente, stato, prezzo, organizzazione).
- **Stati:** Paddle `active`, `trialing`, `past_due`, `paused`, `canceled` = i nostri; `canceled` porta a `expired` nei diritti (sola
  lettura). Una disdetta programmata resta `active` fino a fine periodo, con `cancel_at` per l'avviso nell'app.
- **Rimborso o contestazione** (§12.8): da Paddle si disdice con effetto immediato, che manda `subscription.canceled`. Rimborsi
  automatici dagli eventi `adjustment.*` solo se servirà.
- **Accettazione** (§12.9 punti 2–4): test SQL in `supabase/tests/zz_billing_events.sql` (attivazione entro la stessa transazione,
  evento doppio senza effetto, `canceled` vecchio dopo un `active` nuovo che non disattiva, organizzazione inesistente, prodotto
  sconosciuto, nessun permesso per `anon` e `authenticated`); test della funzione con fetch simulato (firma, corpo grezzo, 401, 500).
- **A Stefano:** in Paddle sandbox una destinazione delle notifiche verso l'indirizzo Preview della PR
  (`…/api/billing/webhook`, eventi `subscription.*`); su Vercel, ambiente **Preview**: `PADDLE_ENV=sandbox`,
  `PADDLE_WEBHOOK_SECRET`, `SUPABASE_SECRET_KEY` (c'è già per `beta-digest`, va controllato che sia anche in Preview).

### V3 — Checkout dall'app
- **Paddle.js** con il pacchetto `@paddle/paddle-js` (carica lo script dal CDN di Paddle, che non si può ospitare in proprio: è
  l'unica eccezione alla regola «niente CDN», che riguarda i caratteri). Caricato solo quando si apre un acquisto.
- **Checkout** in sovrimpressione: prezzo del prodotto scelto, `customData: { org_id, user_id }`, email dell'account precompilata,
  lingua italiana. Solo i **proprietari** dell'organizzazione comprano (come oggi solo loro vedono `subscriptions`); il webhook comunque
  accetta solo organizzazioni esistenti.
- **Ritorno:** all'evento `checkout.completed` l'app mostra «Attivazione in corso…» e rilegge `my_entitlements` ogni 2 s per 60 s
  (§12.6); se il diritto arriva, «Trama Board Pro è attivo»; altrimenti messaggio con il collegamento al supporto. `RightsProvider`
  prende un `refresh()`.
- **Portale cliente:** `POST /api/billing/portal` con il token dell'utente: controlla che sia proprietario, prende `customer_id`
  dall'abbonamento, chiede a Paddle una sessione del portale e restituisce l'indirizzo (metodo di pagamento, fatture, disdetta).
- **CSP** in `vercel.json`: `script-src https://cdn.paddle.com`, `frame-src` per `buy.paddle.com` e `sandbox-buy.paddle.com`,
  `connect-src` per le API dei prezzi; `Permissions-Policy` `payment` per l'origine del checkout (Apple Pay, Google Pay).
- **Accettazione:** e2e con Paddle.js simulato (apertura con `org_id` giusto, ritorno con diritto che arriva alla terza lettura,
  ritorno senza diritto dopo 60 s con orologio finto); test della funzione del portale (non proprietario 403, senza abbonamento 404).
- **A Stefano:** in Paddle sandbox un token lato client e una chiave API; su Vercel Preview `VITE_PADDLE_ENV=sandbox`,
  `VITE_PADDLE_CLIENT_TOKEN`, `PADDLE_API_KEY`. In Paddle, l'indirizzo Preview tra i domini approvati del checkout.

### V4 — Trama Board Pro
- **Prodotti:** `trama-board-pro-monthly` e `trama-board-pro-yearly`, ciascuno `board: pro`, con gli id dei prezzi sandbox. Limiti di
  `board.pro` da §12.2 (export fino a 2160 px, niente marchio su video e PDF, SVG, effetti, presentazione, AI illimitata). Migrazione
  generata da `pnpm plans:sync` (riempie `plan_products`, `plan_limits` e, da qui, `plan_prices`): innocua per chi usa l'app, perché nessuno ha un abbonamento.
- **Limiti del gratuito nell'app** (il marchio sul video e sul PDF c'è già): altezza massima dell'export, SVG, effetti, presentazione,
  ciascuno con la proposta «Passa a Trama Board Pro». **Applicati solo con la vendita accesa** (`VITE_PADDLE_ENV`), perché oggi chi
  usa l'app ha SVG e presentazione col gratuito e toglierli è una decisione di Stefano (V7). Nel client sono aggirabili, ed è
  accettato (§12.1).
- **AI della lavagna:** oggi «Dall'AI» richiede Board a pagamento o Train attivo (`useAi`): resta così; con Board Pro si apre.
- **Prova:** niente prova gratuita in V4 (con Paddle servirebbe un secondo prezzo con prova e il controllo di `trials_used` prima del
  checkout). Si aggiunge se Stefano vuole «30 giorni ai primi N» (ROADMAP §5.4).
- **Accettazione:** test del catalogo e della migrazione generata; test delle funzioni che decidono i limiti (vendita spenta: tutto
  come oggi; accesa e gratuito: SVG e presentazione chiusi; Pro: aperti).

### V5 — Pagina dei piani
- **Dove:** `#/piani`, da Squadra › Impostazioni («Piano») e dalle proposte «Passa a…». Visibile solo con la vendita accesa.
- **Contenuto:** piano attuale dell'organizzazione con stato (attivo, in prova, pagamento non riuscito con i giorni di tolleranza,
  disdetto il…), confronto Gratuito / Board Pro (poi Coach) dalle voci dei limiti, mensile / annuale con i prezzi di Paddle
  (`PricePreview`), «Acquista» (proprietario) o «Chiedi al proprietario», «Gestisci l'abbonamento» (portale).
- **Componenti:** solo `@trama/ui`; nessuna regola nuova in `styles.css`. La pagina pubblica dei piani è della corsia 5 (sito).
- **Accettazione:** e2e: gratuito vede l'offerta, Pro vede «Gestisci», non proprietario non vede «Acquista», vendita spenta = rotta
  «Sezione non attiva».

### V6 — Pacchetto Coach
- **Prodotti:** `trama-coach-monthly` e `trama-coach-yearly` = `train: pro`, `squad: pro`, `board: pro` (§12.2, A13 §4.6); limiti di
  `squad.pro` da scrivere (oggi `squad` non ha limiti).
- **Decisione di Stefano prima del codice:** prezzo (ROADMAP §3, da rivedere con Cutback a 39 €/anno: §5.3) e piano gratuito alla
  vendita (oggi `board` e `train` gratuiti con 20 crediti AI; il catalogo dice «alla vendita torna `board: free`»). Finché non decide,
  V6 si ferma alla specifica.
- **Accettazione:** §12.9 punto 2 (un acquisto di Coach attiva `train`, `squad` e `board: pro`), test SQL con l'evento di prova.

### V7 — Passaggio in produzione (solo con la conferma di Stefano)
- Account Paddle live con i dati fiscali e la verifica del dominio: Paddle controlla che il sito abbia prezzi, termini di servizio,
  politica dei rimborsi e informativa privacy (corsia 5 e consulente privacy).
- Prezzi veri creati in Paddle live e scritti nel catalogo (`paddle.production`), migrazione generata.
- Variabili di **Production** su Vercel; destinazione delle notifiche verso `https://tramafootball.app/api/billing/webhook`.
- Decisioni: piano gratuito alla vendita, limiti del gratuito applicati a tutti, secondo progetto Supabase (`ARCHITETTURA.md` §8).
- Prova: un acquisto vero con rimborso.

## Variabili d'ambiente (nomi; i valori li mette Stefano su Vercel)

| Variabile | Dove | Blocco |
|---|---|---|
| `PADDLE_ENV` | server (`sandbox` / `production`) | V2 |
| `PADDLE_WEBHOOK_SECRET` | server | V2 |
| `SUPABASE_SECRET_KEY` | server (c'è già per `beta-digest`) | V2 |
| `PADDLE_API_KEY` | server | V3 |
| `VITE_PADDLE_ENV` | app (`sandbox` / `production`; vuota = vendita spenta) | V3 |
| `VITE_PADDLE_CLIENT_TOKEN` | app (token lato client, pubblico per natura ma comunque fuori dal repo) | V3 |

## Stato (03/12/2026)
- V1 su `main` (PR #191).
- V2–V5 scritti e provati in locale in una PR sola (la pagina dei piani non ha senso senza prodotti, i prodotti non si
  comprano senza la pagina): migrazioni `20261203150000_billing_events.sql` e `20261203150001_plan_catalog.sql` (generata:
  prodotti Board Pro senza prezzi, limiti `board.pro`, sezione `plan_prices`). Le due migrazioni sono applicate al progetto (03/12, con il sì di
  Stefano, dopo `db:dump` e `db:restore-check`), poi la PR è stata unita.
- Scelte nel codice oltre il piano: il portale risponde 404 sia a chi non è proprietario sia a chi non ha abbonamenti (RLS
  non distingue); nei test del browser senza account la vendita si accende con `localStorage["trama.memory.paddle"] =
  "sandbox"` e i prezzi con `trama.memory.paddle.prices` (come `trama.memory.grants`, mai con un account); a vendita
  accesa e piano gratuito SVG e presentazione portano alla pagina dei piani, il video in 4K compare solo con Pro.
- Restano a Stefano: prodotto «Trama Board Pro» in Paddle sandbox con i due prezzi (gli id `pri_…` vanno nel catalogo),
  le variabili di Preview (tabella sopra), la destinazione delle notifiche verso l'anteprima.

## Ordine
`V1 → V2 → V3 → V4 → V5`, poi `V6` dopo la decisione su prezzo e gratuito, `V7` solo con la conferma. V4 può andare in parallelo a
V2–V3 (tocca catalogo e lavagna, non il webhook).

## Decisioni aperte (Stefano)
- Prezzi di Board Pro e Coach (ROADMAP §3 e §5.3).
- Prova gratuita di Board Pro e «ai primi N».
- Piano gratuito alla vendita: resta `board` + `train` o torna solo `board`.
- Limiti del gratuito (SVG, presentazione, 4K) per chi usa l'app oggi.
- Secondo progetto Supabase prima del primo incasso.

## Avvio in Claude Code
> Leggi `CLAUDE.md`, `docs/STATO.md`, `docs/PIANO_VENDITA.md`. Prendi il primo blocco non fatto, scrivi in `STATO.md` «in corso:
> corsia 4, blocco, data», implementalo su un ramo nuovo con i test dell'accettazione, rebase su `main`, PR e CI verde. Fermati e
> chiedi quando servono chiavi o prima di qualunque cosa in produzione (`db:push`, variabili di Production).
