# Scorporo di TrainMind in moduli: fattibilità

> Stato: **analisi di fattibilità, in approvazione** (deciso: interfaccia React + TS). Ultimo aggiornamento: 19 novembre 2026 (limiti di BoardMind rivisti).
> Nomi (20 novembre 2026, `BRAND.md` §1): suite **Mind XI**; app Mind Board, Mind Train, Mind Squad (ex ClubMind, modulo `squad`), Mind Match; piani Free, Pro, Coach, Club. Qui «TrainMind» indica il programma attuale da scorporare.
> Base: TrainMind al commit corrente (`app/src/core.js`, `board.js`, `app.js` circa 1.400 righe, `supabase/schema.sql`).

---

## 1. Obiettivo

Dividere TrainMind in **moduli distinti** che:
- si possano **vendere separatamente o in pacchetti** (allenatore singolo, staff, club);
- funzionino **anche tutti insieme** in un'unica app, con i dati che passano da un modulo all'altro;
- obblighino a **ridisegnare in modo pulito** l'attuale TrainMind, oggi un'unica pagina con stato globale.

**Risposta breve: è fattibile, e conviene.** Le funzioni di TrainMind sono già separate nel codice per area. Il problema non è la logica: sono **tre punti in cui i dati sono annidati nel posto sbagliato** (sezione 3). Si risolvono introducendo un **nucleo comune** (organizzazione, squadra, rosa, calendario) di cui nessun modulo è proprietario.

---

## 2. Cosa c'è oggi in TrainMind

| Area | Dove nel codice | Dati (collezioni in `docs`) |
|---|---|---|
| Metodo: morfociclo, giorni MD, modelli di seduta, carichi obiettivo, monotonia | `core.js` (`MD_INFO`, `mdLabel`, `TIPI`, `CATS`) | regole in `squadra` |
| Settimana e sedute | `app.js` (`vSettimana`, `openSess`, `newSess`, `ensureAtt`) | `settimane` |
| Libreria esercizi | `core.js` (`BASE_DRILLS`), `app.js` (`vEsercizi`, `saveToLibrary`) | `esercizi` |
| Lavagna degli esercizi | `board.js` (`svgBoard`, `autoSchema`, `SCHEMA_SPEC`), `app.js` (`openBoard`, `drawBoard`) | dentro `esercizi[].schema` |
| Rosa e disponibilità | `app.js` (`vRosa`, `plDialog`, `autoReturns`, `markReturn`) | `giocatori` |
| Partite e classifica | `app.js` (`vPartite`, `vClassifica`, `nextMatch`, `lastMatch`) | `partite`, classifica in memoria |
| Presenze | `app.js` (`attendance`) | **dentro `settimane[].sessioni[].presenti`** |
| Carichi sRPE e feedback | `app.js` (`weekChart`, `multiWeekChart`, `fbDialog`, `feedbackText`) | dentro `settimane` |
| Squadre di seduta e formazione | `app.js` (`proposeSessionTeams`, `optimize`, `proposeFormation`, `proposeTitolari`) | calcolate da `giocatori` + presenze |
| Assistente AI | `app.js` (`aiGenerate`, `chatSend`, `teamContext`), `api/ai.js` | `chat` |
| PDF da campo | `app.js` (`exportPdf`, `exportPdfField`) | — |
| Impostazioni | `app.js` (`vImpostazioni`) | `squadra` |

Database: una tabella `docs (user_id, collection, doc_id, data jsonb)` con RLS su `user_id`, più `ai_usage`. Ogni allenatore è un'isola.

---

## 3. I tre punti di accoppiamento da sciogliere

1. **Presenze dentro le sedute.** `attendance(pid)` scorre tutte le settimane e conta `sessioni[].presenti`. Le presenze sono un dato della **squadra e del calendario** (servono anche a Mind Squad per convocazioni e statistiche), non della programmazione. Se il cliente compra solo la gestione squadra, oggi le presenze non avrebbero dove stare.
2. **Esercizi copiati nelle sedute.** Una seduta contiene gli esercizi per intero (con `schema`). Va deciso il rapporto tra libreria (BoardMind/Sedute) e programmazione (TrainMind): riferimento o copia.
3. **Stato globale unico.** `S` contiene tutto (`S.players`, `S.weeks`, `S.drills`, `S.matches`, `S.chat`…) e `render()` ridisegna tutta la pagina. Nessun confine tra aree.

Più un quarto, di prodotto: **una sola squadra per account** e nessun ruolo. Per staff e club servono organizzazioni, squadre multiple e membri con ruoli.

---

## 4. Proposta di moduli

| Modulo | Contenuto | Dati di cui è proprietario | Vendibile da solo |
|---|---|---|---|
| **Nucleo Mind** (non si vende) | account, organizzazione, squadre, membri e ruoli, **rosa**, **calendario** (partite e allenamenti), **presenze**, disponibilità | `orgs`, `teams`, `members`, `players`, `events`, `attendance`, `availability` | — |
| **BoardMind** | lavagna animata, **libreria esercizi**, **planner di seduta singola** con PDF | `boards`, `drills`, `session_plans` | ✅ (con piano gratuito) |
| **TrainMind** | metodo e morfociclo, settimana, sedute collegate al calendario, carichi sRPE, monotonia, feedback, assistente AI per la settimana | `methods`, `weeks`, `sessions` (→ `events`), `loads` | ✅ (include l'uso di BoardMind per disegnare) |
| **Mind Squad** | convocazioni con risposta, distinta, risultati e statistiche, squalifiche, report partita, formazione e titolari proposti, classifica | `callups`, `lineups`, `match_reports`, `discipline_rules` | ✅ |
| **MatchMind** | analisi video (app Mac, separata) | progetti locali | ✅ (licenza desktop) |

Perché il **planner di seduta singola** va in BoardMind e non in TrainMind: è la porta d'ingresso gratuita (come il session planner di TFS). Chi lo usa e vuole programmare la settimana passa a TrainMind, che usa la stessa libreria.

Perché **squadre di seduta e formazione proposta** vanno in Mind Squad: servono il giorno della partita e per dividere il gruppo in allenamento. Usano la rosa e le presenze (nucleo); se c'è anche TrainMind, usano in più i carichi per bilanciare (sezione 6).

---

## 5. Nucleo comune: modello dati

Su Supabase (stesso progetto per tutta la suite), tabelle relazionali e non più una sola tabella di documenti per tutto. JSONB solo dove il contenuto è un documento (lavagne, sedute).

```sql
-- Organizzazione = club, oppure "spazio personale" dell'allenatore singolo
create table public.orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('personal','club')),
  created_at timestamptz not null default now()
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  name text not null,                 -- "Juniores Regionale U19"
  season text not null,               -- "2026/27"
  category text,                      -- LND: Juniores, Prima Categoria, ...
  match_weekday smallint              -- giorno partita abituale (per i giorni MD)
);

create table public.members (
  org_id uuid not null references public.orgs (id) on delete cascade,
  team_id uuid null references public.teams (id) on delete cascade,   -- null = tutta l'organizzazione
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner','coach','staff','viewer','player','guardian')),
  primary key (org_id, user_id, team_id)
);

create table public.players (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  first_name text, last_name text not null,
  number smallint, positions text[], foot text,
  birth_year smallint,                -- solo l'anno: serve per le categorie, minimizza i dati dei minori
  user_id uuid null references auth.users (id)   -- account del giocatore (facoltativo)
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  kind text not null check (kind in ('match','training','other')),
  starts_at timestamptz not null,
  duration_min smallint,
  title text, location text,
  match jsonb,                        -- avversario, casa/trasferta, competizione, risultato
  source text, source_uid text        -- import iCal: aggiornamento senza duplicati
);

create table public.attendance (
  event_id uuid not null references public.events (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  status text not null check (status in ('present','absent','excused','injured','late')),
  rpe smallint null check (rpe between 1 and 10),   -- scritto da TrainMind, se attivo
  minutes smallint null,
  primary key (event_id, player_id)
);

create table public.availability (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  status text not null check (status in ('injured','ill','absent','suspended','doubtful','first_team')),
  from_date date not null, to_date date null, matches smallint null,
  note text                           -- testo libero: nessuna diagnosi obbligatoria
);

-- Moduli attivi per organizzazione: entitlements, subscriptions, plan_limits → sezione 12.3
```

RLS: funzione `is_member(org_id, roles[])` usata da tutte le policy; i moduli aggiungono la condizione `has_module(org_id, 'train')` sulle proprie tabelle. Il giocatore (`role = player`) vede solo i propri dati e gli eventi della squadra; il genitore (`guardian`) quelli del figlio.

---

## 6. Come i moduli lavorano insieme

Regola: **un modulo legge il nucleo, scrive solo le proprie tabelle, e arricchisce gli altri solo se sono attivi.**

| Se c'è… | …allora |
|---|---|
| solo BoardMind | lavagne e sedute singole; la rosa (nucleo) dà nomi e numeri ai giocatori |
| TrainMind | ogni seduta della settimana è un `event` di tipo `training`; l'RPE si scrive su `attendance`; gli esercizi vengono dalla libreria di BoardMind |
| Mind Squad | convocazioni e distinta sugli `event` di tipo `match`; risultati e minuti scritti su `attendance` |
| TrainMind + Mind Squad | la formazione proposta tiene conto del carico della settimana; i minuti giocati entrano nel carico (oggi TrainMind usa una stima) |
| Mind Squad senza TrainMind | presenze senza RPE; formazione proposta su disponibilità e presenze |

**Esercizi nelle sedute (accoppiamento 2):** la seduta salva il **riferimento** all'esercizio di libreria **più una copia** al momento dell'inserimento (`drill_id`, `drill_version`, `snapshot`). Modificare la libreria non cambia le sedute già fatte (storico corretto); l'interfaccia segnala «esercizio aggiornato in libreria, vuoi riprendere la nuova versione?».

**App unica:** la stessa app web mostra in navigazione solo i moduli attivi (`entitlements`). Moduli venduti separatamente = stessa app, voci diverse; niente app distinte da mantenere. Si possono pubblicare pagine d'ingresso diverse (boardmind.app, trainmind.app) che portano tutte alla stessa app.

---

## 7. Pacchetti possibili

| Pacchetto | Moduli | Per chi |
|---|---|---|
| BoardMind Free | lavagna limitata, planner di seduta | porta d'ingresso, social, SEO |
| BoardMind Pro | lavagna completa, export senza marchio, PDF | allenatori e creator di contenuti |
| TrainMind | TrainMind + BoardMind Pro | allenatore che programma la settimana |
| Mind Squad | Mind Squad (+ BoardMind Free) | allenatore o team manager che gestisce la squadra |
| Coach | TrainMind + Mind Squad + BoardMind Pro | allenatore completo, staff |
| Club | tutto, per più squadre, con ruoli e accesso giocatori/genitori | società dilettantistica (paga il club) |
| MatchMind | licenza desktop | match analyst |

Prezzi da definire dopo la validazione (social + ebook). Come i pacchetti diventano diritti di accesso: sezione 12.

---

## 8. Riprogettazione del codice

Lo scorporo è l'occasione per portare TrainMind nel monorepo `mind` (vedi `BOARDMIND_PROGETTAZIONE.md`, sezione 3.1):

```
mind/
  packages/
    core-data/      tipi e accesso al nucleo (orgs, teams, players, events, attendance), RLS testate
    method/         logica pura di core.js: giorni MD, modelli, carichi, monotonia (con test)
    lineup/         logica pura: squadre di seduta, formazione, titolari (da app.js, con test)
    board-*/        BoardMind
  apps/
    mind/           app unica (shell, navigazione per moduli attivi, impostazioni, account)
      modules/board, modules/train, modules/club
```

- **Logica pura prima:** `core.js` è già quasi tutto funzioni pure; `optimize`, `proposeFormation`, `proposeSessionTeams`, `attendance` si estraggono con test prima di toccare l'interfaccia. È la parte meno rischiosa e quella che migliora di più l'attuale TrainMind.
- **Interfaccia: React 18 + TypeScript + Vite** (decisione del 18 novembre 2026), come MatchMind: un solo modo di lavorare nella suite, componenti e regole riusabili (`useCommands`, `notify`, `autosave`, token CSS, glossario). L'editor di BoardMind resta un Web Component, usato da React con un wrapper sottile. La logica pura (`method`, `lineup`, `core-data`) non dipende da React.
- **Artifact claude.ai:** la versione artifact attuale resta come «TrainMind classic» finché la nuova non è pronta; la migrazione dei dati passa dal backup JSON già esistente (`Impostazioni › Account › Importa un backup`).

### Migrazione dei dati
Script `migrate-trainmind.ts`: legge il backup JSON e scrive nel nucleo:
- `squadra` → `orgs` (personal) + `teams` + impostazioni del metodo (`methods`);
- `giocatori` → `players` + `availability` (stati e `assenteDal`/`rientratoIl`);
- `partite` → `events` (match);
- `settimane[].sessioni[]` → `events` (training) + `sessions` (contenuto) + `attendance` (da `presenti`, con RPE dal feedback);
- `esercizi[].schema` → `drills.board` (conversione `fromTrainMind`, BoardMind §10);
- `chat` → `ai_threads` di TrainMind.
Test: andata da un backup anonimizzato e confronto di presenze per giocatore e carichi settimanali prima e dopo (devono coincidere).

---

## 9. Rischi

| Rischio | Impatto | Mitigazione |
|---|---|---|
| Riscrittura troppo ampia, TrainMind fermo per mesi | alto: chi lo usa ogni settimana resta senza | versione artifact attiva fino al passaggio; scorporo per tappe (logica pura → nucleo → moduli) |
| Modello del nucleo sbagliato all'inizio | alto: tutti i moduli ci poggiano | progettarlo con i casi d'uso di Mind Squad già in mente (convocazioni, genitori), prima di scrivere codice |
| Dati di minori (giovanili) con accesso giocatori/genitori | alto (GDPR) | solo anno di nascita, note sulla disponibilità senza diagnosi, informativa per le famiglie, dati in UE, DPA con Supabase e Anthropic; l'AI riceve iniziali o id, non nomi, quando possibile |
| Costi AI per utente a pagamento | medio | crediti mensili per piano (`ai_credits_monthly`, dal 25/11) e tetto della spesa del piano gratuito; costo vero registrato per richiesta; modelli più economici per i compiti semplici (da provare) |
| Troppi pacchetti, offerta confusa | medio | all'avvio 3 piani: Free, Coach, Club; i moduli singoli dopo |
| Tempo | alto | vedi sezione 10: BoardMind prima, lo scorporo lo segue |

---

## 10. Ordine consigliato

1. **BoardMind fase 0–1** (`board-core`, `board-render`, conversione dagli esercizi di TrainMind): il primo pacchetto condiviso, e serve subito anche a TrainMind.
2. **Nucleo Mind** (schema, RLS, `core-data`) progettato insieme a Mind Squad, ma con solo ciò che serve a TrainMind e BoardMind.
3. **Estrazione della logica pura** di TrainMind (`method`, `lineup`) con test.
4. **App unica** con BoardMind (editor, export, sedute singole) e TrainMind sul nucleo; import dei backup di TrainMind.
5. **Mind Squad** sul nucleo già in uso.
6. Pagamenti ed `entitlements` quando c'è un primo modulo da vendere (BoardMind Pro).

---

## 11. Decisioni da prendere
1. ~~Framework dell'interfaccia~~: **deciso React + TypeScript** (18 novembre 2026).
2. Esercizi nelle sedute: riferimento + copia (consigliato) o solo copia come oggi.
3. Accesso giocatori/genitori dal primo rilascio di Mind Squad o dopo.
4. ~~Nome del modulo squadra~~: **deciso Mind Squad** (20 novembre 2026), modulo `squad`; «Club» è solo il piano per le società.

---

## 12. Piani, moduli e diritti

### 12.1 Principi
- **Il pacchetto non esiste nel database.** Esistono solo diritti per modulo (`board`, `train`, `squad`, `match`) con un livello (`free`, `pro`, `club`). Un pacchetto è la lista di diritti che un prodotto del Merchant of Record (MoR) concede.
- **Il server decide.** Accesso ai dati e limiti di quantità si controllano in Postgres (RLS, trigger). Nel client si controlla solo ciò che avviene nel browser (marchio sull'export, risoluzione), ed è accettato che sia aggirabile.
- **Scaduto = sola lettura.** Quando un diritto scade i dati restano leggibili ed esportabili; non si creano e non si modificano contenuti di quel modulo.
- **Un'app unica**, con pagine di presentazione per prodotto (`boardmind.app`, `trainmind.app`) che portano alla stessa app con il marchio di provenienza. Eccezione: planner di seduta gratuito senza account, build leggera a sé per la SEO.

### 12.2 Catalogo
Un solo file, `packages/plans/catalog.ts`, versionato nel repo:

```ts
type Module = "board" | "train" | "squad" | "match";
type Tier = "free" | "pro" | "club";

interface Product {                 // ciò che si vende sul MoR
  id: string;                       // "mind-coach-monthly"
  mor_variant_ids: string[];        // id delle varianti Lemon Squeezy / Paddle
  grants: { module: Module; tier: Tier }[];   // dipendenze già espanse
  seats?: number;                   // posti inclusi (piani club)
  trial_days?: number;
}

// Limiti per modulo e livello: unica fonte, copiata nel database da una migrazione generata
const LIMITS: Record<Module, Record<Tier, Record<string, number | boolean>>> = {
  board: {
    // rivisti il 19/11/2026 (BOARDMIND_PROGETTAZIONE §9.3): gratuito generoso, marchio piccolo sul video
    free: { boards_max: -1, phases_max: 40, export_max_height: 1080, video_watermark: true, pdf_watermark: true, svg: false, effects: false, presentation: false, ai_monthly: 3 },
    pro:  { boards_max: -1, phases_max: 40, export_max_height: 2160, video_watermark: false, pdf_watermark: false, svg: true, effects: true, presentation: true, ai_monthly: -1 },
    club: { boards_max: -1, phases_max: 40, export_max_height: 2160, video_watermark: false, pdf_watermark: false, svg: true, effects: true, presentation: true, ai_monthly: -1 },
  },
  train: { /* ai_daily, teams_max, … */ },
  squad: { /* teams_max, players_with_account, … */ },
  match: { /* licenza desktop: sezione 12.7 */ },
};
```

Dipendenze espanse nel catalogo, non nel codice: TrainMind concede `train: pro` + `board: pro`; Mind Squad concede `squad: pro` + `board: free`. `-1` = illimitato.

Uno script (`pnpm plans:sync`) genera la migrazione SQL che riempie `plan_limits`: catalogo e database non possono divergere senza una migrazione nel repo.

### 12.3 Modello dati

```sql
create table public.subscriptions (            -- stato grezzo dal MoR
  id text primary key,                         -- id abbonamento del MoR
  org_id uuid not null references public.orgs (id) on delete cascade,
  product_id text not null,                    -- id del catalogo
  status text not null check (status in ('trialing','active','past_due','paused','canceled','expired')),
  current_period_end timestamptz,
  seats smallint,
  updated_from_event_at timestamptz not null   -- per scartare eventi arrivati fuori ordine
);

create table public.entitlements (             -- derivati da subscriptions + piani gratuiti
  org_id uuid not null references public.orgs (id) on delete cascade,
  module text not null check (module in ('board','train','squad','match')),   -- «Club» è un piano, non un modulo (ARCHITETTURA.md A13)
  tier text not null check (tier in ('free','pro','club')),
  status text not null check (status in ('trialing','active','grace','expired')),
  valid_until timestamptz,                     -- null = senza scadenza (free)
  seats smallint,
  source text not null,                        -- 'free' | 'subscription:<id>' | 'manual'
  primary key (org_id, module)
);

create table public.plan_limits (
  module text not null, tier text not null, key text not null, value jsonb not null,
  primary key (module, tier, key)
);

create table public.trials_used (              -- una prova per modulo per organizzazione
  org_id uuid not null references public.orgs (id) on delete cascade,
  module text not null,
  used_at timestamptz not null default now(),
  primary key (org_id, module)
);

create table public.webhook_events (           -- idempotenza
  id text primary key,                         -- id evento del MoR
  received_at timestamptz not null default now(),
  payload jsonb not null
);
```

- Ogni organizzazione nasce con `board: free` (fonte `free`).
- Più abbonamenti sullo stesso modulo: vince il livello più alto ancora valido (ricalcolo in `refresh_entitlements(org_id)`).
- `grace`: 7 giorni dopo un pagamento fallito (`past_due`), accesso pieno con avviso nell'app.

### 12.4 Funzioni e regole di accesso

```sql
-- Modulo utilizzabile in scrittura?
create function public.has_module(p_org uuid, p_module text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from entitlements e
    where e.org_id = p_org and e.module = p_module
      and e.status in ('trialing','active','grace')
      and (e.valid_until is null or e.valid_until > now())
  )
$$;

-- Limite del piano attivo (null se il modulo non è attivo)
create function public.limit_of(p_org uuid, p_module text, p_key text) returns jsonb ...
```

Schema delle policy su ogni tabella di modulo (esempio `sessions` di TrainMind):
- `select`: `is_member(org_id, …)` — **senza** `has_module`, così i dati restano leggibili dopo la scadenza;
- `insert` / `update` / `delete`: `is_member(org_id, ['owner','coach','staff']) and has_module(org_id, 'train')`.

Limiti di quantità con trigger `before insert` (esempio: `boards` conta le lavagne dell'organizzazione e confronta con `limit_of(org, 'board', 'boards_max')`; con `-1` il controllo passa sempre). L'errore ha un codice stabile (`MIND_LIMIT:boards_max`) che il client traduce in un messaggio con proposta di passare a un piano superiore.

Le tabelle del nucleo (rosa, calendario, presenze) non dipendono da un modulo: sono scrivibili se l'organizzazione ha **almeno un** modulo attivo.

### 12.5 Webhook del MoR
`POST /api/billing/webhook` (funzione Vercel):
1. verifica la firma (segreto solo nelle variabili d'ambiente);
2. `insert` in `webhook_events`; se l'id esiste già → 200 senza fare nulla;
3. se l'evento è più vecchio di `subscriptions.updated_from_event_at` → ignora lo stato, registra solo l'evento;
4. aggiorna `subscriptions`, poi `refresh_entitlements(org_id)`;
5. risponde 200 entro 5 s; gli errori → 500, così il MoR ritenta.

L'organizzazione si collega all'acquisto tramite `custom_data.org_id` passato al checkout dall'app (mai dall'email: un utente può avere più organizzazioni).

### 12.6 Client
- `rpc('my_entitlements')` all'avvio e dopo ogni ritorno dal checkout; stato in un contesto React.
- `useEntitlement(module)` → `{ active, tier, status, validUntil }`; `useLimit(module, key)`.
- Navigazione: moduli attivi in chiaro; moduli non attivi come anteprima con «Prova 7 giorni» (se `trials_used` lo permette) o «Scopri i piani».
- Ritorno dal checkout: «Attivazione in corso…» con nuove letture ogni 2 s per massimo 60 s (il webhook può arrivare in ritardo), poi messaggio con link al supporto.

### 12.7 MatchMind (licenza desktop)
App offline: niente RLS. Licenza = file JSON firmato Ed25519 dal server (`/api/licenses/issue`), con chiave pubblica incorporata nell'app:
`{ licensee, org_id, product: "match", tier, issued_at, valid_until, devices_max, nonce }` + firma.
- Verifica locale a ogni avvio; rinnovo online quando mancano meno di 30 giorni alla scadenza.
- Senza rete: funziona fino a `valid_until` + 14 giorni di tolleranza, poi solo apertura ed export dei progetti esistenti (stesso principio della sola lettura).
- Attivazione su un numero limitato di dispositivi (`devices_max`), revocabile dal portale.

### 12.8 Casi limite

| Caso | Comportamento |
|---|---|
| Declassamento con più lavagne del nuovo limite | tutte restano leggibili e modificabili; bloccata solo la creazione di nuove finché si è sopra il limite |
| Rimborso o chargeback | diritto `expired` subito (evento del MoR) |
| Cambio piano a metà periodo | ripartizione dei costi fatta dal MoR; i diritti si ricalcolano all'evento |
| Pacchetto che include un modulo già acquistato a parte | nessun conflitto: vince il livello più alto; l'interfaccia suggerisce di disdire il doppione |
| Club oltre i posti acquistati | inviti bloccati con messaggio; i membri esistenti non perdono l'accesso |
| Seconda prova sullo stesso modulo | non concessa (`trials_used`) |
| Webhook duplicati o fuori ordine | idempotenza su id evento, confronto su `updated_from_event_at` |
| Utente in più organizzazioni | diritti sempre per organizzazione attiva, scelta nell'app |
| Dati di un abbonamento scaduto da 12 mesi | email di avviso a 30 giorni, poi cancellazione (scritto nei termini) |

### 12.9 Criteri di accettazione
1. Un'organizzazione nuova ha solo `board: free`: crea lavagne senza limite, ma la quarta lavagna generata dall'AI nello stesso mese viene rifiutata dal server con `MIND_LIMIT:ai_monthly`, anche con chiamata diretta all'API.
2. Un acquisto di «Coach» (evento di test del MoR) attiva `train`, `squad` e `board: pro` entro 5 s dalla ricezione del webhook.
3. Lo stesso evento ricevuto due volte non cambia nulla la seconda volta.
4. Un evento `canceled` vecchio arrivato dopo un `active` più recente non disattiva il modulo.
5. A modulo scaduto le sedute di TrainMind si leggono e si esportano, ma creazione, modifica e cancellazione falliscono per RLS (test SQL con `pgTAP` o test d'integrazione su un database locale).
6. Un utente di un'altra organizzazione non vede i diritti né i dati (test RLS).
7. `catalog.ts` e `plan_limits` coincidono: il test fallisce se manca la migrazione generata da `plans:sync`.
8. MatchMind con una licenza alterata di un solo byte rifiuta la licenza; con licenza valida e senza rete funziona fino a scadenza + 14 giorni.
