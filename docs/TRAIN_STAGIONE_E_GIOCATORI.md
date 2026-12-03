# Trama Train: stagione, campo, giocatori

> Stato: **bozza v0.2, in approvazione** (20 novembre 2026). v0.1: F1–F5. v0.2: aggiunte F6–F12 e la sezione del piano Club.
> Dipende da: `TRAINMIND_SCORPORO.md` (nucleo comune, moduli, diritti), `BOARDMIND_PROGETTAZIONE.md` (libreria esercizi),
> `MATCH_TRAIN_COLLEGAMENTO.md` (dalla partita all'allenamento), `BRAND.md`. Ordine di sviluppo in `ROADMAP.md`.
> Origine: confronto con YouCoach (piano Coach 9 $/mese, Pro 54–77 $/mese) e uso reale con una squadra U19. Si prendono le funzioni
> utili, non il modello delle stagioni preconfezionate a pagamento.

---

## 1. Obiettivo

Portare Trama Train dalla programmazione della **settimana** a quella della **stagione**, farlo usare **in campo** e non solo alla
scrivania, e far entrare nel sistema i dati che oggi l'allenatore chiede a voce.

| # | Funzione | Perché |
|---|---|---|
| F1 | Stagione, cicli e principi di gioco | un livello sopra il morfociclo: cosa alleno in questo periodo e quanto l'ho allenato davvero |
| F2 | Suggerimento esercizi | la seduta si costruisce più in fretta partendo dalla propria libreria |
| F3 | RPE e benessere inseriti dai giocatori, prontezza del giorno | carico calcolato su dati veri; l'allenatore vede chi è in difficoltà prima della seduta |
| F4 | Valutazioni periodiche e confronto | crescita del giocatore, colloqui con famiglie e società |
| F5 | Condivisione: seduta ai giocatori, settimana al DS | meno PDF mandati a mano |
| F6 | **Modalità campo**, anche senza rete | l'app si usa ogni giorno, non solo la domenica sera |
| F7 | **Gruppi differenziati** nella stessa seduta | recupero, portieri, chi ha giocato 90 minuti: carichi diversi, calcolati giusti |
| F8 | **Riepilogo stagione per giocatore** | presenze, minuti, carico, valutazioni in una pagina e in un PDF |
| F9 | **Voto rapido per seduta** | dati per le valutazioni senza compilare schede |
| F10 | **Settimane con due partite** | il morfociclo si adatta da solo a gare infrasettimanali e recuperi |
| F11 | **Ruoli dello staff** | preparatore atletico, dei portieri, analista: ognuno lavora sulla sua parte |
| F12 | **Riepilogo della settimana con l'AI** | proposta della settimana successiva da carichi, prontezza, copertura e partita |

**Posizionamento:** in YouCoach il monitoraggio del carico è solo nel piano Pro. In Trama Train sRPE, monotonia, benessere,
prontezza e modalità campo sono nel piano base del modulo. I **modelli di stagione li crea l'allenatore** e si condividono gratis.
Il vantaggio che YouCoach non può copiare è il collegamento con Trama Match (`MATCH_TRAIN_COLLEGAMENTO.md`): i problemi visti in
partita diventano principi da allenare.

### Fuori ambito
- Libreria di migliaia di esercizi pronti (base curata + generazione AI + import).
- Analisi video (è di Trama Match).
- Dati antropometrici, REST API pubblica, app con il marchio del club.
- Qualsiasi indicazione medica: prontezza e proposte dell'AI sono segnali per l'allenatore, non valutazioni sanitarie.

---

## 2. Requisiti

### F1. Stagione, cicli e principi

- **Modello di gioco dell'organizzazione:** principi divisi per fase (possesso, non possesso, transizione positiva, transizione
  negativa, palle inattive), con sotto-principi a un livello.
- **Stagione** per squadra (inizio e fine) divisa in **cicli** consecutivi (di norma 3–6 settimane) senza sovrapposizioni. Ogni ciclo
  ha nome, obiettivi in testo e da 1 a 6 **principi in evidenza** con peso 1–3.
- Le settimane si collocano nel ciclo che contiene il loro lunedì. Il modo di costruire la settimana non cambia.
- **Copertura dei principi:** per un periodo mostra i minuti di esercitazione per principio, confrontati con i principi in evidenza
  del ciclo e, se c'è Trama Match, con i problemi visti nelle ultime partite. Un esercizio con più principi divide i minuti in parti uguali.
- **Modelli di stagione:** principi, cicli con durate relative e settimana tipo per giorno MD, senza date né giocatori; export JSON
  (`trama-season/1`), link di condivisione, import su un'altra squadra con ricalcolo delle date.

### F2. Suggerimento esercizi

- Gli esercizi della libreria hanno **etichette**: principi, obiettivo (tecnico, tattico, fisico, misto), carico 1–3, giocatori
  minimi e massimi, spazio, giorni MD adatti, categorie d'età.
- Il pannello «Suggeriti» propone fino a 8 esercizi ordinati per punteggio, **ciascuno con il motivo**.
- Suggerimento **deterministico** (§5.3), senza AI. L'AI resta per generare un esercizio nuovo quando la libreria non basta.
- Gli esercizi usati nelle ultime 2 settimane scendono di punteggio.

### F3. RPE e benessere dai giocatori, prontezza

- Il giocatore con account (ruolo `player`, o `guardian` per un minore) inserisce il proprio **RPE 1–10** dopo ogni evento, da fine
  evento a 24 ore dopo; oltre, solo lo staff.
- Questionario di **benessere** (Hooper) al mattino: sonno, stress, fatica, dolori muscolari, ognuno 1 (ottimo) – 7 (pessimo); indice
  4–28. Nessun campo di testo libero per il giocatore. Decisione del 20/11/2026: finché i giocatori non hanno l'account, allenatore,
  vice e preparatore inseriscono il benessere a mano, con una nota facoltativa sullo stato fisico (massimo 300 caratteri, nessuna
  diagnosi richiesta); il consenso raccolto su carta lo registra lo staff (`granted_as = 'staff'`, chi e quando).
- Solo con **consenso** registrato (del giocatore maggiorenne o del genitore). Senza consenso lo staff vede «nessun consenso».
- **Prontezza del giorno** come semaforo nella seduta e nella rosa (regola in §5.2). Testo: «da guardare», mai «a rischio infortunio».
- Fonte dell'RPE per il carico: giocatore → staff → stima attuale (segnata come stima).

### F4. Valutazioni e confronto

- **Schede** dell'organizzazione: criteri raggruppati (tecnica, tattica, fisico, atteggiamento), scala 1–5; una predefinita modificabile.
- Valutazione per giocatore quando serve (di solito 2–4 a stagione). Nel modulo di compilazione si vede l'andamento dei voti rapidi
  (F9) del periodo.
- **Confronto** tra due valutazioni (radar e tabella delle differenze) con presenze, minuti e carico del periodo.
- Visibile al giocatore o al genitore solo se segnata come condivisa.

### F5. Condivisione

- **Seduta ai giocatori:** link in sola lettura o vista nell'app, con orario, luogo, esercizi e lavagne del **gruppo del giocatore**
  (F7), senza note dello staff né dati di carico. Se allegate, le clip della partita (vedi `MATCH_TRAIN_COLLEGAMENTO.md`).
- **Settimana al DS:** PDF (sedute, presenze, carico di squadra, principi lavorati) e link in sola lettura con scadenza.
- Link revocabili, scadenza predefinita 30 giorni.

### F6. Modalità campo

- Vista per telefono e iPad aperta dalla seduta del giorno (`/campo/:eventId`), pensata per l'uso in piedi, al sole, con i guanti:
  tema chiaro predefinito, bersagli ≥ 56 px, schermo sempre acceso (Wake Lock API dove disponibile).
- **Funziona senza rete.** Quando la seduta viene aperta online (o in automatico la sera prima, se l'app è installata come PWA),
  si scaricano: seduta con gruppi ed esercizi, lavagne (`BoardDoc`, disegnate con `board-player`), rosa con numeri, semaforo di
  prontezza del mattino.
- Azioni possibili offline:
  - presenze, ritardi e uscite anticipate con un tocco per giocatore;
  - **timer per esercizio**: avvio, pausa, fine; la durata reale sostituisce quella prevista nel calcolo del carico;
  - spostare un giocatore da un gruppo all'altro (F7);
  - RPE inserito dallo staff a fine seduta (griglia 1–10 per giocatore);
  - voto rapido (F9);
  - nota breve sulla seduta (testo, massimo 500 caratteri).
- Le azioni vanno in una coda locale con id generati sul dispositivo; al ritorno della rete si sincronizzano una sola volta
  (idempotenza, §4). Indicatore sempre visibile: «tutto salvato» / «3 modifiche da inviare».
- Un solo dispositivo «guida» per seduta non è richiesto: più membri dello staff possono usare la modalità campo insieme; i conflitti
  si risolvono come in §9.

### F7. Gruppi differenziati

- Una seduta ha un **gruppo principale** e da 0 a 4 gruppi aggiuntivi, ognuno con nome, tipo (recupero, portieri, individuale,
  altro), membro dello staff responsabile, giocatori ed esercizi propri.
- **Proposta automatica** all'apertura della seduta (l'allenatore conferma o modifica, §5.5): recupero per chi ha giocato ≥ 60 minuti
  nelle 48 ore prima o ha il semaforo rosso; portieri nel gruppo portieri se esiste un preparatore dei portieri.
- Il carico di ogni giocatore si calcola sugli esercizi e sui minuti del **suo** gruppo.
- La copertura dei principi (F1) conta solo il gruppo principale.

### F8. Riepilogo stagione per giocatore

- Pagina del giocatore con, per stagione o periodo: presenze agli allenamenti (%), assenze per motivo, partite (convocazioni, titolarità,
  minuti; da Trama Squad se attivo, altrimenti da `attendance.minutes`), carico settimanale nel tempo, giorni di indisponibilità,
  valutazioni (F4) e andamento dei voti rapidi (F9).
- **PDF del giocatore** per i colloqui con la famiglia o con il DS, senza benessere né note dello staff.
- Il giocatore o il genitore vedono una versione ridotta (presenze, minuti, valutazioni condivise) se lo staff la abilita.

### F9. Voto rapido per seduta

- A fine seduta, in modalità campo o dopo, lo staff può dare un voto a un giocatore: **sotto / in linea / sopra** (1–3), con un principio
  facoltativo («sopra — pressione dopo la perdita»). Non è obbligatorio votare tutti: si segnala chi si è distinto o chi ha faticato.
- I voti alimentano F4 (andamento nel modulo di valutazione) e F8. Non sono mai visibili ai giocatori.

### F10. Settimane con due partite

- Il giorno MD si calcola rispetto **alla partita precedente e alla successiva** (§5.4): con due gare vicine la settimana diventa
  «compressa» e i giorni si rietichettano (es. sabato–mercoledì–sabato).
- Train riconosce la settimana compressa dal calendario e propone il **modello di settimana compressa** dell'organizzazione (uno
  predefinito: MD+1 recupero, MD−1 attivazione, niente giorni di carico alto), con un avviso se il carico pianificato su MD+1 o MD−1
  supera la soglia del metodo.
- Vale anche per amichevoli e recuperi inseriti dopo: la settimana si ricalcola e le sedute già create restano, con l'avviso.

### F11. Ruoli dello staff

- Oltre al ruolo di accesso (`owner`, `coach`, `staff`), ogni membro ha una **funzione**: allenatore, vice, preparatore atletico,
  preparatore dei portieri, analista, team manager.
- Permessi in Train:
  - allenatore e vice: tutto;
  - preparatore atletico: carichi, RPE, gruppo recupero, parte atletica delle sedute; vede benessere e prontezza (con consenso);
  - preparatore dei portieri: gruppo portieri e suoi esercizi;
  - analista: copertura, collegamento con Trama Match, sola lettura delle sedute;
  - team manager: sola lettura (lavora in Trama Squad).
- Piano Pro di Train: **4 posti staff** per squadra (allenatore + 3), come riferimento il piano Coach di YouCoach (fino a 3 membri). *Fatto il 22/11 (`20261122193600_staff_seats.sql`): un posto è una persona con ruolo proprietario, allenatore o staff sulla squadra (anche di tutta la società); osservatori e giocatori non contano; gli inviti aperti contano; controllo su inviti, accettazioni e aggiunte dirette; Club senza limite; senza Train nessun conteggio. Nella pagina Staff «Posti dello staff: N di 4».*
- Decisione del 21/11/2026: lo staff entra con un **link d'invito** (ruolo e funzione, 7 giorni, una persona) creato dal proprietario o
  dall'allenatore, non con un'email: nessun servizio di posta da gestire.

### F12. Riepilogo della settimana con l'AI

- Decisione del 21/11/2026 (Stefano: «fondamentale l'AI per la programmazione e per l'assistente»): oltre alla proposta della
  settimana, l'AI genera gli esercizi di una seduta e c'è un **assistente** in Train che risponde sulla settimana, i carichi, i
  principi e gli esercizi. Stesse regole: contesto anonimo, richiesta rifiutata se contiene un nome della rosa.

- A fine settimana (o su richiesta) l'AI riceve un **contesto aggregato**: carichi giornalieri e monotonia della squadra, numero di giocatori per
  colore del semaforo, copertura dei principi rispetto al ciclo, problemi principali dell'ultima partita (se c'è Trama Match),
  calendario della settimana successiva con i giorni MD.
- Restituisce, in un formato fisso (JSON validato): 3–5 osservazioni brevi, i principi da mettere in evidenza, e una **bozza della
  settimana successiva** (per ogni giorno: tipo di seduta, carico obiettivo, principi). L'allenatore la accetta tutta, in parte o la scarta;
  accettarla crea le sedute in bozza.
- **Nessun nome né dato di benessere individuale** nel contesto: solo aggregati e id; i giocatori citati nelle osservazioni sono id che il
  client traduce in nomi.
- Conta nel limite AI del piano.

---

## 3. Modello dati

Tabelle nuove su Supabase, nello stesso schema del nucleo (`TRAINMIND_SCORPORO.md` §5). Le migrazioni si aggiungono in coda.

```sql
-- F1: modello di gioco e stagione ------------------------------------------------
create table public.principles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  parent_id uuid null references public.principles (id) on delete cascade,  -- un solo livello
  phase text not null check (phase in ('possession','non_possession','transition_pos','transition_neg','set_pieces')),
  name text not null check (char_length(name) between 1 and 80),
  description text,
  sort smallint not null default 0
);

create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  name text not null,                         -- "2026/27"
  starts_on date not null,
  ends_on date not null check (ends_on > starts_on)
);

create table public.cycles (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  name text not null,
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  goals text,
  exclude using gist (season_id with =, daterange(starts_on, ends_on, '[]') with &&)   -- niente sovrapposizioni
);

create table public.cycle_principles (
  cycle_id uuid not null references public.cycles (id) on delete cascade,
  principle_id uuid not null references public.principles (id) on delete cascade,
  weight smallint not null default 2 check (weight between 1 and 3),
  primary key (cycle_id, principle_id)
);

create table public.season_templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  name text not null,
  doc jsonb not null,                         -- trama-season/1
  share_slug text unique,
  created_at timestamptz not null default now()
);

-- F2: etichette degli esercizi (la tabella drills è di Trama Board) -------------
create table public.drill_meta (
  drill_id uuid primary key references public.drills (id) on delete cascade,
  objective text check (objective in ('technical','tactical','physical','mixed')),
  load_level smallint check (load_level between 1 and 3),
  players_min smallint, players_max smallint check (players_max is null or players_max >= players_min),
  space_w numeric(5,1), space_h numeric(5,1),  -- metri
  md_days smallint[],                          -- es. {-4,-3}; 0 = gara, +1 = giorno dopo
  categories text[]
);

create table public.drill_principles (
  drill_id uuid not null references public.drills (id) on delete cascade,
  principle_id uuid not null references public.principles (id) on delete cascade,
  primary key (drill_id, principle_id)
);

-- F3: dati dai giocatori -----------------------------------------------------------
alter table public.attendance
  add column rpe_source text check (rpe_source in ('player','staff')),
  add column rpe_at timestamptz,
  add column late_min smallint,               -- F6: ritardo
  add column left_early_min smallint;         -- F6: uscita anticipata (minuti prima della fine)

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  kind text not null check (kind in ('wellness','video')),   -- 'video': clip della partita (MATCH_TRAIN_COLLEGAMENTO §6)
  granted_by uuid not null references auth.users (id),
  granted_as text not null check (granted_as in ('player','guardian')),
  policy_version text not null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index consents_active on public.consents (player_id, kind) where revoked_at is null;

create table public.wellness (
  player_id uuid not null references public.players (id) on delete cascade,
  day date not null,
  sleep smallint not null check (sleep between 1 and 7),
  stress smallint not null check (stress between 1 and 7),
  fatigue smallint not null check (fatigue between 1 and 7),
  soreness smallint not null check (soreness between 1 and 7),
  hooper smallint generated always as (sleep + stress + fatigue + soreness) stored,
  entered_by uuid not null references auth.users (id),
  entered_at timestamptz not null default now(),
  primary key (player_id, day)
);

-- F4: valutazioni ------------------------------------------------------------------
create table public.evaluation_templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  name text not null,
  criteria jsonb not null                     -- [{ "id": "pass_short", "label": "Passaggio corto", "group": "technical" }]
);

create table public.evaluations (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  template_id uuid not null references public.evaluation_templates (id),
  template_snapshot jsonb not null,
  evaluated_on date not null,
  evaluator uuid not null references auth.users (id),
  scores jsonb not null,                      -- valori 1–5
  note text,
  shared_with_player boolean not null default false
);

-- F5: link condivisi ---------------------------------------------------------------
create table public.share_links (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  kind text not null check (kind in ('session','week','season_template','player_summary')),
  target_id uuid not null,
  target_ref text,                            -- 'week': lunedì 'YYYY-MM-DD'; 'session': id del gruppo (F7) se il link è per un gruppo
  slug text not null unique,
  expires_at timestamptz not null default now() + interval '30 days',
  revoked_at timestamptz,
  created_by uuid not null references auth.users (id)
);

-- F6: idempotenza della modalità campo ---------------------------------------------
create table public.client_ops (
  op_id uuid primary key,                     -- generato sul dispositivo
  org_id uuid not null references public.orgs (id) on delete cascade,
  user_id uuid not null references auth.users (id),
  device_id text not null,
  kind text not null,                         -- 'attendance' | 'timer' | 'group_move' | 'rpe' | 'rating' | 'note'
  payload jsonb not null,
  client_at timestamptz not null,             -- ora del dispositivo (ordine delle azioni)
  applied_at timestamptz not null default now()
);

create table public.session_timers (
  event_id uuid not null references public.events (id) on delete cascade,
  item_id text not null,                      -- id dell'esercizio nella seduta (session/2)
  group_id text not null,
  actual_seconds integer not null check (actual_seconds between 0 and 14400),
  updated_at timestamptz not null,
  primary key (event_id, group_id, item_id)
);

-- F9: voto rapido ------------------------------------------------------------------
create table public.session_ratings (
  event_id uuid not null references public.events (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  rater uuid not null references auth.users (id),
  value smallint not null check (value between 1 and 3),
  principle_id uuid null references public.principles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (event_id, player_id, rater)
);

-- F11: funzione dello staff ---------------------------------------------------------
alter table public.members
  add column staff_function text check (staff_function in
    ('head_coach','assistant','fitness','goalkeeping','analyst','team_manager'));

-- F12: riepiloghi AI -----------------------------------------------------------------
create table public.week_reviews (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  week_start date not null,                   -- lunedì della settimana analizzata
  context_hash text not null,                 -- hash del contesto inviato: stesso contesto, nessuna nuova chiamata
  output jsonb not null,                      -- formato week-review/1
  accepted_items jsonb,                       -- quali giorni della bozza sono stati accettati
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  unique (team_id, week_start, context_hash)
);
```

**Contenuto della seduta (`sessions.doc`, documento JSONB di Train): nuova versione `session/2`** con migrazione da `session/1`
(un solo gruppo principale con gli esercizi attuali):

```ts
interface SessionDocV2 {
  schema: "session/2";
  groups: Array<{
    id: string;                     // "main" per il gruppo principale
    name: string;
    kind: "main" | "recovery" | "goalkeepers" | "individual" | "other";
    ownerUserId?: string;           // membro dello staff responsabile
    playerIds: string[] | "rest";   // "rest" = tutti i presenti non assegnati ad altri gruppi (solo per "main")
    items: SessionItem[];           // esercizi: riferimento + copia (drill_id, drill_version, snapshot), minuti previsti, RPE obiettivo
  }>;
  notes?: string;
}
```

**Versione `session/3` (23/11/2026, confronto con TrainMind):** come la 2, e ogni esercizio può avere
`teams?: "teams" | "sub" | "none"`: come le squadre del giorno giocano quell'esercizio («Squadre», «Sottogruppi A/B» su due
campi, «Nessuna divisione»), come `modoSquadre` di TrainMind; senza scelta l'app lo deduce dall'esercizio (`teamsMode`). La
2 si legge come 3 (`migrateSessionDocV2`: stessi gruppi, esercizi e id); l'app scrive solo la 3. Le funzioni del database che
leggono il documento (`apply_field_op`, `get_shared`, `session_rest`, `drill_usage`) accettano 2 e 3 (migrazione
`20261124090000_session_v3`).

**RLS (oltre alle regole del nucleo):**

| Tabella | Lettura | Scrittura |
|---|---|---|
| `principles`, `seasons`, `cycles`, `cycle_principles`, `season_templates`, `drill_meta`, `drill_principles` | membri dell'organizzazione | `owner`, `coach`, `staff` con `has_module(org, 'train')` (etichette degli esercizi: anche con `board`) |
| `consents` | staff della squadra; il giocatore e il genitore per sé | solo RPC `grant_consent` / `revoke_consent` |
| `wellness` | giocatore e genitore per sé; staff con funzione allenatore, vice o preparatore atletico **solo con consenso attivo** | giocatore o genitore tramite `submit_wellness`; dal 20/11/2026 anche allenatore, vice e preparatore a mano (`source = 'staff'`, con nota facoltativa sullo stato fisico), sempre con consenso attivo |
| `attendance.rpe` | come oggi | staff sempre; giocatore solo tramite `submit_rpe` nella finestra |
| `evaluations`, `session_ratings` | staff; valutazioni anche a giocatore e genitore se `shared_with_player`; voti mai | `owner`, `coach`, `staff` |
| `share_links` | staff | staff; lettura pubblica solo da `get_shared(slug)` |
| `client_ops`, `session_timers` | staff | solo tramite `apply_field_ops` |
| `week_reviews` | staff | solo tramite la funzione `/api/ai/week-review` |

Permessi per funzione (F11): funzione SQL `has_staff_function(p_org, p_team, p_functions text[])` usata nelle RPC che modificano gruppi,
carichi e sedute; i permessi fini (chi modifica quale gruppo) si controllano in `apply_field_ops` e nel salvataggio della seduta.

---

## 4. API

| Funzione | Chi | Cosa fa |
|---|---|---|
| `grant_consent` / `revoke_consent(p_player, p_kind, p_policy_version)` | giocatore maggiorenne o genitore | registra o revoca il consenso |
| `submit_wellness(p_player, p_day, sleep, stress, fatigue, soreness)` | giocatore o genitore | controlla il consenso, `p_day` oggi o ieri (Europe/Rome), upsert |
| `submit_rpe(p_event, p_rpe)` | giocatore o genitore | controlla presenza e finestra di 24 ore |
| `readiness(p_team, p_day)` | staff (allenatore, vice, prep. atletico) | semaforo con motivi per ogni giocatore (§5.2) |
| `principle_coverage(p_team, p_from, p_to)` | staff | minuti per principio, principi in evidenza, problemi visti in partita (se c'è Match) |
| `suggest_drills(p_event, p_group, p_limit)` | staff | esercizi ordinati con i motivi (§5.3); stessa logica in `packages/method` |
| `import_season_template(p_doc, p_team, p_starts_on)` | staff | crea stagione, cicli, principi mancanti |
| `create_share` / `revoke_share`, `get_shared(p_slug)` | staff / chiunque | link condivisi; `get_shared` restituisce solo campi pubblicabili |
| `apply_field_ops(p_ops jsonb)` | staff | applica in ordine di `client_at` le azioni della modalità campo; salta gli `op_id` già presenti in `client_ops`; restituisce per ogni azione `applied` / `duplicate` / `rejected` con motivo |
| `field_bundle(p_event)` | staff | tutto ciò che serve offline in un'unica risposta: seduta, lavagne, rosa, semaforo del mattino (solo colore e motivi brevi) |
| `propose_groups(p_event)` | staff | proposta di gruppi (§5.5), non salvata |
| `player_season_summary(p_player, p_from, p_to)` | staff; versione ridotta per giocatore e genitore se abilitata | dati di F8 |
| `week_context(p_team, p_week_start)` | staff | contesto aggregato per F12, già anonimo |

Funzioni Vercel:
- `/api/ai` (esistente): genera un esercizio o una seduta.
- `POST /api/ai/week-review` (F12): riceve `team_id` e `week_start`, chiama `week_context` con il token dell'utente, calcola
  `context_hash`; se esiste già una revisione con lo stesso hash la restituisce senza chiamare il modello; altrimenti chiama il modello,
  valida l'output con lo schema `week-review/1`, salva in `week_reviews`, scala il limite AI. Timeout 30 s, errore chiaro all'utente.

Il contesto inviato all'AI usa id, ruoli, giorni MD e aggregati, **mai nomi né dati di benessere individuali**.

---

## 5. Calcoli

Logica pura in `packages/method` (e `packages/lineup` per i gruppi), con test; le RPC SQL la replicano e un test confronta i risultati.

### 5.1 Carico
- Carico della seduta per giocatore = RPE × minuti effettivi (sRPE). Minuti effettivi = somma delle durate reali degli esercizi del suo
  gruppo (`session_timers`, altrimenti previste) meno ritardo e uscita anticipata.
- Carico 7 giorni = somma degli ultimi 7 giorni compreso oggi. Riferimento = media dei carichi settimanali delle 4 settimane precedenti
  (giorni da −35 a −8); servono almeno 3 settimane di dati.
- Monotonia e strain restano come oggi.

### 5.2 Prontezza (semaforo)
Con `z = (hooper_oggi − media_28) / max(dev_std_28, 1)`:
- **rosso «da guardare»** se `z ≥ 1,5`, o una voce vale 6–7, o carico 7 giorni > 1,5 × riferimento;
- **giallo** se `z ≥ 0,75`, o carico 7 giorni > 1,3 × riferimento;
- **verde** altrimenti;
- **grigio** senza compilazione di oggi, con meno di 7 compilazioni in 28 giorni, o senza consenso.
Ogni semaforo riporta i motivi. Soglie in una costante versionata, da tarare sui dati della prima stagione.

### 5.3 Punteggio dei suggerimenti
Per ogni esercizio, rispetto a seduta e gruppo (giorno MD, presenti nel gruppo, ciclo attivo, categoria):
- +3 × peso per ogni principio in evidenza nel ciclo, +1 per altri principi del modello, **+3 per ogni principio con problemi
  nell'ultima partita** (se c'è Trama Match);
- +2 se il giorno MD è tra i `md_days`, −2 se l'esercizio ha `md_days` e il giorno non c'è;
- +2 se i presenti del gruppo stanno tra minimo e massimo, esclusione se sono meno del minimo;
- +1 per la categoria; per gruppi di recupero solo esercizi con carico 1;
- −2 se usato nelle ultime 2 settimane, −1 se già nella settimana;
- a parità, ordine per nome. Esercizi senza etichette in fondo, solo se mancano risultati.

### 5.4 Giorni MD con più partite
Per ogni giorno `d`: `prev` = giorni dalla partita precedente, `next` = giorni alla successiva.
- se `prev ≤ 2` e `prev ≤ next` → **MD+prev**;
- altrimenti → **MD−next**;
- giorno di gara → **MD**.
Settimana **compressa** se tra due partite ci sono meno di 5 giorni. Soglie del metodo per i giorni MD+1 e MD−1 di una settimana compressa:
carico obiettivo massimo = 50% del giorno di carico più alto della settimana standard (modificabile nel metodo).

### 5.5 Proposta dei gruppi
In ordine, ogni giocatore presente va nel primo gruppo che lo prende:
1. **portieri** → gruppo portieri, se c'è un membro con funzione `goalkeeping` assegnato alla squadra;
2. **recupero** se ha giocato ≥ 60 minuti in una gara terminata meno di 48 ore prima dell'inizio della seduta, oppure ha il semaforo rosso,
   oppure ha una disponibilità `injured`/`ill` in corso con nota «rientro graduale»;
3. **principale** per tutti gli altri.
Se un gruppo proposto avrebbe un solo giocatore e nessun responsabile, il giocatore resta nel principale con un avviso.

---

## 6. Interfaccia (sintesi)

- **Stagione:** linea del tempo con i cicli come blocchi e le settimane sotto; copertura dei principi con, se c'è Match, la colonna
  «visti in partita».
- **Modello di gioco:** Impostazioni › Metodo, cinque fasi a colonne.
- **Seduta:** schede dei gruppi in alto («Principale 16», «Recupero 3», «Portieri 2»); pannello «Suggeriti» per il gruppo selezionato;
  semaforo accanto a ogni nome.
- **Modalità campo:** una schermata per fase della seduta: elenco presenze a tessere grandi, esercizio corrente con lavagna a schermo
  intero e timer, griglia RPE e voti a fine seduta; barra in alto con lo stato della sincronizzazione.
- **Rosa:** colonne prontezza, carico 7 giorni, ultima valutazione; scheda giocatore con il riepilogo stagione (F8).
- **Riepilogo settimana (F12):** pannello nella vista settimana, «Proponi la prossima settimana»; la bozza si mostra come settimana
  in trasparenza da accettare giorno per giorno.
- **App giocatore** (ruolo `player`/`guardian`, vista per telefono): «Oggi» con il questionario (meno di 20 secondi), «Sedute» con la
  prossima seduta del proprio gruppo, l'RPE da inserire e le clip allegate.
- Stringhe in `it.ts`; colori da `@trama/tokens`; semaforo verde `#4DB582`, giallo con l'arancio di avviso `#F08A3C` e icona, rosso
  `#F2615C` con icona, mai l'ambra.

---

## 7. Piani

| | Trama Train (Pro) | Trama Club |
|---|---|---|
| F1 stagione, cicli, principi, modelli | sì | sì, modello di gioco comune della società |
| F2 suggerimenti | sì | sì, anche dalla libreria del club |
| F3 RPE, benessere, prontezza | sì, fino a 35 account giocatore | sì, tutte le squadre |
| F4 valutazioni | sì | sì, schede comuni |
| F5 condivisione | sì | sì, logo del club nei PDF |
| F6 modalità campo | sì | sì |
| F7 gruppi | sì | sì |
| F8 riepilogo giocatore | sì | sì, anche vista del DS su tutte le squadre |
| F9 voto rapido | sì | sì |
| F10 settimane compresse | sì | sì |
| F11 ruoli dello staff | 4 posti staff per squadra | posti illimitati |
| F12 riepilogo AI | 4 al mese | 4 al mese per squadra |

Limiti nel catalogo (`packages/plans/catalog.ts`): `train.pro.player_accounts_max = 35`, `train.pro.staff_seats = 4`,
`train.pro.share_links_active_max = 50`, `train.pro.week_reviews_monthly = 4`. Gli account giocatore non consumano posti staff.

---

## 8. Privacy e sicurezza

- Benessere = **dati relativi alla salute** (art. 9 GDPR): consenso esplicito, informativa versionata, revoca in un tocco.
- **Minori:** consenso del genitore (`guardian`) per tutti i minorenni (scelta prudente, da confermare con un consulente).
- **Conservazione:** benessere cancellato dopo 12 mesi (`pg_cron`); RPE e presenze secondo le regole del nucleo.
- **Accesso:** benessere visibile solo ad allenatore, vice e preparatore atletico, con consenso attivo. I link condivisi e i PDF non
  contengono mai benessere, carico individuale o note.
- **Modalità campo (dati sul dispositivo):** in IndexedDB solo i dati della seduta del giorno e del giorno dopo; del benessere solo il colore
  del semaforo e i motivi brevi, mai i valori; tutto cancellato al logout e dopo 72 ore; la coda delle azioni non contiene dati di
  benessere. Il rischio residuo è il telefono perso con la sessione aperta: si accetta, è lo stesso di un'app di messaggistica.
- **AI:** solo id, ruoli, giorni MD e aggregati; un test intercetta le richieste e fallisce se compaiono nomi o campi di `wellness`.
- Dati in UE (Supabase Frankfurt), DPA con Supabase, Vercel e il fornitore AI; registro dei trattamenti aggiornato.

---

## 9. Casi limite

| Caso | Comportamento |
|---|---|
| Ciclo che si sovrappone a un altro | rifiutato dal vincolo `exclude` |
| Settimana a cavallo di due cicli | appartiene al ciclo del lunedì |
| Seduta fuori da qualsiasi ciclo | nella copertura come «senza ciclo» |
| Principio eliminato | sparisce da cicli ed esercizi; nella copertura storica «principio eliminato» con i minuti già fatti |
| Giocatore inserisce l'RPE dopo lo staff | vince il giocatore se entro la finestra; lo staff vede «modificato dal giocatore» |
| RPE per un evento in cui risultava assente | rifiutato; lo staff può correggere la presenza |
| Due compilazioni di benessere nello stesso giorno | la seconda sostituisce la prima |
| Consenso revocato | lo staff smette subito di vedere benessere e semaforo (grigio, «nessun consenso») |
| Due membri dello staff segnano la presenza dello stesso giocatore offline in modo diverso | vince l'azione con `client_at` più recente; l'altro vede «modificato da …» dopo la sincronizzazione |
| Azione offline inviata due volte (rete instabile) | il secondo invio torna `duplicate` e non cambia nulla |
| Orologio del dispositivo sbagliato di ore | `client_at` più di 12 ore nel futuro rispetto al server: azione accettata ma ordinata per `applied_at`, con avviso nel registro |
| Seduta modificata da casa mentre lo staff è in campo offline | al ritorno della rete le azioni del campo si applicano sulla versione nuova; un'azione su un esercizio o gruppo eliminato torna `rejected` con motivo |
| Timer dimenticato acceso | oltre 3 ore si ferma da solo e la durata torna quella prevista, con avviso |
| Giocatore spostato di gruppo a metà seduta | i minuti si dividono tra i due gruppi in base all'orario dello spostamento |
| Gruppo di recupero senza responsabile | consentito, con avviso; il carico si calcola comunque |
| Partita inserita dopo che le sedute della settimana sono già create | la settimana si ricalcola (MD e compressa), le sedute restano, avviso sui carichi fuori soglia |
| Due partite nello stesso giorno (torneo) | contano come una partita sola per il calcolo dei giorni MD |
| Membro con funzione «portieri» rimosso dalla squadra | il gruppo portieri resta senza responsabile; nelle sedute nuove non viene più proposto |
| Revisione AI richiesta due volte senza nuovi dati | stesso `context_hash`: si restituisce quella salvata, nessuna chiamata al modello |
| Output dell'AI non valido rispetto allo schema | un nuovo tentativo; se fallisce ancora, errore chiaro e nessun consumo del limite |
| Bozza dell'AI accettata su un giorno che ha già una seduta | la seduta esistente non viene toccata; il giorno della bozza resta da accettare a mano |
| Scheda di valutazione modificata | le valutazioni già fatte usano `template_snapshot` |
| Link scaduto o revocato | `get_shared` restituisce 404 subito |
| Fuso orario | date «di giorno» sempre in Europe/Rome |

---

## 10. Criteri di accettazione

**F1–F5**
1. Un ciclo che si sovrappone a un altro viene rifiutato dal database anche con chiamata diretta all'API.
2. La copertura dei principi coincide con la somma manuale dei minuti (dati di prova con esercizi a 1 e 2 principi, e con gruppi: conta solo il principale).
3. Export e import di un modello di stagione: cicli e durate coincidono, date spostate, nessun principio duplicato.
4. `suggest_drills` dà lo stesso ordine a parità di input; TS e SQL danno lo stesso risultato.
5. Con 12 presenti nel gruppo un esercizio con `players_min = 14` non compare.
6. Senza consenso il giocatore non scrive in `wellness`; con consenso sì e lo staff lo vede; dopo la revoca non lo vede più.
7. Lo staff scrive il benessere di un giocatore solo con consenso attivo e solo come `staff` (mai a nome del giocatore); l'analista non lo vede (test RLS, decisione del 20/11/2026).
8. RPE del giocatore a 23 ore dalla fine: accettato; a 25 ore: rifiutato.
9. Il carico usa RPE del giocatore → staff → stima, e i minuti effettivi del suo gruppo.
10. Semaforo grigio con 6 compilazioni in 28 giorni; rosso con z = 1,6, con il motivo.
11. Nessuna tabella nuova è leggibile da un'altra organizzazione (test RLS).
12. Il link della seduta non contiene note, carichi né benessere, e mostra solo il gruppo indicato.
13. Il benessere più vecchio di 12 mesi viene cancellato dal job.
14. Il contesto inviato all'AI non contiene nomi né campi di `wellness`.
15. Il questionario si compila su iPhone in meno di 20 secondi (prova con 3 giocatori).

**F6–F12**
16. In modalità aereo si svolge un'intera seduta (presenze, timer di 6 esercizi, spostamento di un giocatore, RPE di 18 giocatori, 3 voti); al
    ritorno della rete tutto si sincronizza e i dati sul server coincidono con quelli del dispositivo.
17. Lo stesso pacchetto di azioni inviato tre volte produce lo stesso stato del server (idempotenza).
18. Due dispositivi offline segnano in modo diverso la presenza dello stesso giocatore: dopo la sincronizzazione vince l'azione più recente
    su entrambi i dispositivi.
19. Dopo il logout IndexedDB non contiene dati della squadra.
20. La proposta dei gruppi mette in recupero chi ha giocato 75 minuti 40 ore prima e lascia nel principale chi ne ha giocati 30.
21. Il carico di un giocatore del gruppo recupero è calcolato sugli esercizi del recupero, non su quelli del principale.
22. Con partite sabato e mercoledì, il giovedì è MD+1 e il martedì MD−1; la settimana risulta compressa e il carico pianificato oltre soglia su
    MD+1 genera l'avviso.
23. Il preparatore dei portieri modifica il gruppo portieri ma non il principale (test RLS/RPC).
24. Il riepilogo stagione di un giocatore coincide con le somme manuali di presenze, minuti e carico; il PDF non contiene benessere né note.
25. I voti rapidi non sono visibili con un account giocatore (test RLS).
26. Due richieste di riepilogo AI con gli stessi dati producono una sola chiamata al modello; un output non valido non consuma il limite.
27. Accettare la bozza dell'AI crea sedute in bozza solo nei giorni liberi.

---

## 11. Decisioni aperte

1. Limite degli account giocatore nel piano Pro (proposto 35) e se gli account dei genitori contano a parte.
2. Notifiche push ai giocatori (promemoria RPE e questionario) nella PWA: senza promemoria i tassi di compilazione calano molto. Proposta:
   insieme a F3, con Web Push (iOS 16.4+ con PWA installata).
3. Consenso del genitore per tutti i minorenni o solo sotto i 14 anni: da verificare con un consulente privacy.
4. Soglie del semaforo e della settimana compressa: fisse per la prima stagione o modificabili dall'allenatore.
5. Libreria di partenza: proposta 60–80 esercizi curati ed etichettati dalla libreria personale di Stefano, anonimizzata.
6. Nota vocale in modalità campo (registrazione trascritta): utile in piedi, ma porta audio e trascrizione sul server; rimandata.

---

## 12. Piano Club (dopo, quando si vende alle società)

Requisiti di massima, da trasformare in specifica quando ci sarà una società pilota:
- **Campi e orari:** campi della società con fasce orarie; le squadre prenotano le fasce; conflitti segnalati; calendario unico per il DS.
- **Identità del club:** logo e colori nei PDF, nei link condivisi e nei video di Trama Board.
- **Libreria della società** con flusso di approvazione: un esercizio proposto da un allenatore diventa «del club» dopo l'approvazione del
  responsabile tecnico; i suggerimenti (F2) possono pescare anche da lì.
- **Modello di gioco comune** imposto dalla società a tutte le squadre (F1), con principi aggiuntivi per squadra.
- **Vista del DS:** presenze, carichi e valutazioni di tutte le squadre, senza dati di benessere individuali.
- **Registro delle indisponibilità esteso:** giorni di stop per zona del corpo e tipo (trauma, sovraccarico), senza diagnosi; solo con
  informativa dedicata e accesso limitato a staff medico-atletico.
