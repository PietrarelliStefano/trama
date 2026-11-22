# Dalla partita all'allenamento: collegamento Trama Match → Trama Train

> Stato: **bozza v0.1, in approvazione** (20 novembre 2026).
> Tocca due repo: `matchmind` (Trama Match, app Mac offline) e `mind` (Supabase, Trama Train, Trama Board).
> Dipende da: `TRAIN_STAGIONE_E_GIOCATORI.md` (principi, copertura, suggerimenti, F12), `TRAINMIND_SCORPORO.md` §12.7 (licenza di Match),
> `BOARDMIND_PROGETTAZIONE.md` §11 («Da partita a lavagna»).
> ⚠️ Il modello dei tag di Trama Match è descritto qui per come serve al collegamento: va verificato sul codice di `matchmind` prima
> di implementare (§10, decisione 1).

---

## 1. Obiettivo

Chiudere il giro che oggi l'allenatore fa a mente: **guardo la partita → vedo cosa non funziona → lo alleno in settimana → lo
ritrovo (o no) nella partita dopo.**

È la funzione che giustifica la suite: YouCoach, easy2coach e le lavagne non hanno un'analisi partita collegata alla
programmazione; Nacsport, Once e Hudl non hanno la programmazione.

In concreto:
1. In Trama Match le clip si etichettano con i **principi di gioco** dello stesso modello usato in Train.
2. A fine analisi Match invia a Trama un **riepilogo** (non il video): per ogni principio quante clip positive e negative, e per quanti secondi.
3. Train usa il riepilogo: copertura dei principi con la colonna «visti in partita», suggerimenti di esercizi, riepilogo AI della settimana.
4. L'analista può allegare **poche clip brevi** a una seduta, che i giocatori vedono nella propria app.
5. Da un'azione si apre la lavagna già posizionata («Da partita a lavagna», Trama Board v0.3).
6. Nel tempo si vede l'**andamento** di un principio partita dopo partita, accanto ai minuti allenati.

### Fuori ambito
- Caricare in cloud le partite intere (costi di archiviazione e banda, diritti sulle riprese).
- Analisi automatica dei principi (riconoscimento dalle tracce): è un'evoluzione di Match, non di questo collegamento.
- Match su Windows o web.

---

## 2. Requisiti

### R1. Collegare Match all'account Trama
- In Match: Impostazioni › «Collega a Trama». Accesso con l'account Trama (Supabase Auth, flusso PKCE nel browser di sistema con ritorno
  all'app tramite URL scheme `trama-match://auth`). Il token di aggiornamento si salva nel **Portachiavi di macOS**.
- Dopo l'accesso si sceglie organizzazione e squadra predefinita.
- Senza collegamento Match funziona come oggi, interamente offline. Il collegamento è **facoltativo** e richiede la licenza `match` della stessa
  organizzazione (`org_id` della licenza = organizzazione scelta), altrimenti messaggio chiaro.

### R2. Principi in Match
- Match scarica il **modello di gioco** dell'organizzazione (principi e sotto-principi con fase) e lo tiene in cache locale con la data di
  aggiornamento. Si aggiorna all'apertura se c'è rete; offline usa la cache.
- Su ogni clip, oltre ai tag di Match già esistenti, si possono mettere: **uno o più principi** e un **esito** (positivo / negativo /
  neutro). ~~Scorciatoia: tasto `P` apre la ricerca dei principi, `+` / `−` / `0` per l'esito.~~ Cambiato il 22/11: in Match `P` e `0`
  sono già della pulsantiera (momento ed evento), quindi principi ed esito si scelgono nel riquadro della clip («Principi (Trama)»,
  ricerca con Invio, tre pulsanti d'esito), senza tasti globali. Fatto in `matchmind` (migrazione v14).
- **Mappatura dei tag:** l'analista può associare un tag esistente di Match (es. «Perdita palla – riaggressione») a un principio, così le
  clip già taggate prendono il principio senza rifare il lavoro. La mappatura è per organizzazione e si sincronizza.
- Un principio eliminato in Train resta sulle clip locali come «principio non più nel modello» e non viene inviato.

### R3. Invio del riepilogo della partita
- Pulsante «Invia a Trama» nell'analisi; si può reinviare dopo modifiche (sostituisce l'invio precedente della stessa analisi).
- Contenuto: avversario, data, competizione, risultato (se noto), squadra, eventuale evento-partita del calendario di Trama (proposto per
  data e avversario, confermato dall'analista), e per ogni coppia principio + esito: numero di clip, secondi totali, minuti di gioco delle clip
  (per collocarle nel tempo della partita).
- **Nessun video, nessun fotogramma, nessuna traccia, nessun nome di giocatore** nel riepilogo.
- Se non c'è rete il riepilogo resta in coda e parte alla prima connessione.

### R4. Uso in Trama Train
- **Copertura dei principi** (Train F1): per ciascun principio, accanto ai minuti allenati, le clip negative e positive delle ultime N partite
  (predefinito 3, scelta 1–6) e un indicatore «da allenare» quando le negative superano la soglia (§5.1).
- **Suggerimenti** (Train F2): +3 al punteggio per ogni principio con problemi nell'ultima partita (già previsto in `TRAIN_STAGIONE_E_GIOCATORI.md` §5.3).
- **Riepilogo AI della settimana** (Train F12): i 3 principi con più problemi entrano nel contesto aggregato.
- **Andamento di un principio:** grafico partita per partita delle clip negative e positive (normalizzate sui minuti analizzati), con sotto
  i minuti allenati su quel principio nella settimana precedente ogni partita. Non è una prova di causa ed effetto e l'interfaccia lo dice.

### R5. Clip allegate alle sedute
- Da Match l'analista esporta **fino a 6 clip per seduta**, ciascuna al massimo 30 secondi, in 720p H.264, con eventuali disegni di Match già
  incisi nel video. Le carica su Trama scegliendo la seduta (o «la prossima seduta»).
- In Train le clip compaiono nella seduta, nel gruppo scelto; i giocatori le vedono nella propria app e nel link condiviso (Train F5) **solo se**
  la società ha confermato di avere le liberatorie per le riprese e, per i minori, se c'è il consenso `video` del genitore (§6).
- Le clip si cancellano in automatico **60 giorni** dopo la seduta.

### R6. Da partita a lavagna
- Su un'azione con le tracce disponibili, «Apri in Trama Board» crea una lavagna con le fasi calcolate come in `BOARDMIND_PROGETTAZIONE.md` §11
  e la salva nella libreria dell'organizzazione; il principio della clip diventa etichetta della lavagna.
- Le posizioni delle tracce passano da Match a Board come `BoardDoc` (coordinate in metri, nessuna immagine); l'invio usa la stessa sessione del
  collegamento.
- *Fatto il 22/11:* in Match «Apri in Trama Board» nel riquadro della clip (`ai/toBoard.ts`, `POST /api/trama/board`). La lavagna va tra quelle
  personali dell'utente (tabella `boards`, sua RLS: nessuna migrazione), non ancora in una libreria dell'organizzazione (arriva con
  `boards.org_id`); i principi della clip diventano `meta.tags`. Il formato arriva a Match con `pnpm sync:matchmind` (`board-2.schema.json`,
  `board-limits.json`).

---

## 3. Modello dati (Supabase, repo `mind`)

```sql
create table public.match_analyses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  event_id uuid null references public.events (id) on delete set null,   -- partita del calendario, se collegata
  client_id uuid not null,                     -- id dell'analisi in Match: rende l'invio idempotente
  opponent text not null,
  played_on date not null,
  competition text,
  score_for smallint, score_against smallint,
  analyzed_minutes smallint not null check (analyzed_minutes between 1 and 150),   -- per normalizzare
  app_version text not null,
  sent_by uuid not null references auth.users (id),
  sent_at timestamptz not null default now(),
  unique (org_id, client_id)
);

create table public.match_findings (
  analysis_id uuid not null references public.match_analyses (id) on delete cascade,
  principle_id uuid not null references public.principles (id) on delete cascade,
  outcome text not null check (outcome in ('positive','negative','neutral')),
  clip_count smallint not null check (clip_count >= 0),
  total_seconds integer not null check (total_seconds >= 0),
  minutes smallint[] not null default '{}',    -- minuto di gioco di ogni clip
  primary key (analysis_id, principle_id, outcome)
);

create table public.tag_principle_map (
  org_id uuid not null references public.orgs (id) on delete cascade,
  match_tag text not null,                     -- nome del tag in Match (normalizzato: minuscolo, spazi compressi)
  principle_id uuid not null references public.principles (id) on delete cascade,
  default_outcome text check (default_outcome in ('positive','negative','neutral')),
  primary key (org_id, match_tag, principle_id)
);

create table public.session_clips (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,  -- seduta
  group_id text not null default 'main',       -- gruppo della seduta (session/2)
  analysis_id uuid null references public.match_analyses (id) on delete set null,
  principle_id uuid null references public.principles (id) on delete set null,
  title text not null check (char_length(title) <= 80),
  storage_path text not null,                  -- bucket privato 'session-clips'
  duration_s smallint not null check (duration_s between 1 and 30),
  size_bytes integer not null check (size_bytes <= 25000000),
  sort smallint not null default 0,
  uploaded_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  delete_after date not null                   -- data della seduta + 60 giorni
);

alter table public.orgs
  add column video_release_confirmed_at timestamptz,   -- la società dichiara di avere le liberatorie per le riprese
  add column video_release_confirmed_by uuid references auth.users (id);
```

**RLS:**
- `match_analyses`, `match_findings`, `tag_principle_map`: lettura dei membri dell'organizzazione; scrittura solo tramite le RPC di §4, per
  membri con funzione `analyst`, `head_coach` o `assistant` e con `has_module(org, 'match')`.
- `session_clips`: lettura dello staff; lettura di un giocatore o genitore solo se è nel gruppo della seduta, `orgs.video_release_confirmed_at`
  non è nullo e, per i minori, c'è un consenso `video` attivo. Scrittura solo tramite `register_session_clip`.
- Storage `session-clips`: privato; URL firmati di 10 minuti generati da `clip_url(p_clip)` che ripete gli stessi controlli.

---

## 4. API

| Funzione | Chi | Cosa fa |
|---|---|---|
| `match_teams()` | Match collegato | le squadre a cui l'utente può inviare analisi (per sceglierne una dopo l'accesso) |
| `match_model(p_org)` | Match collegato | principi, sotto-principi, mappatura dei tag e loro versione (`updated_at` massimo): Match scarica solo se è cambiata |
| `upsert_tag_mapping(p_org, p_rows jsonb)` | analista, allenatore | sostituisce la mappatura dei tag dell'organizzazione |
| `submit_match_analysis(p_payload jsonb)` | analista, allenatore, vice | crea o sostituisce (stesso `client_id`) l'analisi e i suoi risultati in una transazione; valida principi dell'organizzazione e limiti; restituisce l'id |
| `suggest_match_event(p_team, p_played_on, p_opponent)` | Match collegato | eventi-partita del calendario vicini per data (±3 giorni) e avversario simile |
| `principle_trend(p_team, p_principle, p_last_n)` | staff | serie partita per partita (negative e positive ogni 90 minuti analizzati) e minuti allenati nei 7 giorni precedenti ogni partita |
| `register_session_clip(p_event, p_group, p_meta jsonb)` | analista, allenatore, vice | restituisce un URL firmato di caricamento (Storage) e crea la riga dopo la conferma del caricamento; controlla il limite di 6 clip per seduta e la quota del piano |
| `clip_url(p_clip)` | staff, giocatori autorizzati | URL firmato di lettura, 10 minuti |
| `delete_expired_clips()` | job giornaliero | cancella file e righe con `delete_after` passata |

Formato `p_payload` di `submit_match_analysis` (`match-analysis/1`):

```json
{
  "schema": "match-analysis/1",
  "client_id": "6f1c…",
  "team_id": "…", "event_id": null,
  "opponent": "Avversario", "played_on": "2026-11-15", "competition": "Juniores Regionale",
  "score_for": 2, "score_against": 1, "analyzed_minutes": 94,
  "app_version": "1.8.0",
  "findings": [
    { "principle_id": "…", "outcome": "negative", "clip_count": 6, "total_seconds": 71, "minutes": [8, 23, 31, 55, 70, 88] }
  ]
}
```

Lato Match (repo `matchmind`): un modulo `trama-link` con client Supabase, gestione del token nel Portachiavi, cache del modello in locale,
coda degli invii; nessuna dipendenza nuova nel resto dell'app.

---

## 5. Calcoli

### 5.1 Indicatore «da allenare»
Per un principio, nelle ultime N partite analizzate:
- `neg90 = clip negative / minuti analizzati × 90`, `pos90` analogo;
- **da allenare** se `neg90 ≥ 3` e `neg90 > pos90`, oppure se nell'ultima partita `neg90` è almeno il doppio della media delle N partite
  (solo con almeno 2 clip negative nell'ultima partita e più negative che positive: una clip isolata non basta, precisazione del 21/11);
- le soglie stanno nel metodo dell'organizzazione e sono modificabili: dipendono da quanto l'analista è minuzioso nel taggare.

### 5.2 Andamento
Per ogni partita: `neg90`, `pos90`, e minuti allenati sul principio nei 7 giorni precedenti (dalla copertura di Train). Il grafico mostra le due
serie; nessuna correlazione calcolata, nessuna frase del tipo «l'allenamento ha funzionato».

---

## 6. Privacy, diritti e costi

- **Riepilogo della partita:** solo conteggi per principio; nessun dato personale. Rischio basso.
- **Clip allegate:** contengono immagini di giocatori, spesso minorenni. Servono:
  - dichiarazione della società di avere le liberatorie per le riprese (`video_release_confirmed_at`), senza la quale le clip sono visibili solo
    allo staff;
  - per i minori, consenso `video` del genitore (stessa tabella `consents` di Train) per vederle nell'app del giocatore;
  - nessun link pubblico permanente: URL firmati di 10 minuti, cancellazione dopo 60 giorni.
- **Riprese di terzi** (partite riprese da altri, emittenti locali): la responsabilità resta della società; nei termini d'uso si chiede di
  caricare solo riprese proprie o autorizzate.
- **Costi:** 6 clip × 30 s × ~2,5 MB/s ≈ 15 MB ogni 30 secondi di clip, quindi circa 90 MB a seduta piena e 60 giorni di vita. Con 3 sedute a settimana
  sono al massimo circa 2,3 GB per squadra. Quota del piano: **3 GB per squadra** (Pro), controllata in `register_session_clip`. Supabase Storage
  a questi volumi costa pochi centesimi per squadra al mese; la banda dipende da quanti giocatori aprono le clip (stima: 20 visioni a clip).
- **Sicurezza del collegamento:** token nel Portachiavi, mai in file; scadenza della sessione come per la web app; disconnessione da
  Impostazioni che revoca il token di aggiornamento.

---

## 7. Interfaccia

**Trama Match**
- Barra della clip: campo «Principi» con ricerca e chip colorate per fase; esito con tre pulsanti.
- Pannello «Riepilogo per principi» nell'analisi: tabella principio × esito con conteggi, uguale a quello che verrà inviato; pulsante «Invia a Trama»
  con stato (inviato il…, modifiche non inviate).
- Esporta clip: selezione multipla → «Allega a una seduta» → scelta della seduta e del gruppo → caricamento con avanzamento.

**Trama Train**
- Copertura: colonna «Visti in partita» con negative/positive e il segno «da allenare».
- Seduta: sezione «Video della partita» con le clip allegate, trascinabili tra i gruppi.
- Scheda del principio: grafico dell'andamento.
- App giocatore: le clip della sua seduta, riproducibili in linea.

---

## 8. Casi limite

| Caso | Comportamento |
|---|---|
| Analisi inviata due volte | stesso `client_id`: la seconda sostituisce la prima in una transazione |
| Principio eliminato in Train dopo l'invio | i risultati con quel principio si cancellano (cascade); l'andamento storico perde quel principio |
| Principio eliminato in Train ma ancora su clip locali di Match | resta sulla clip come «non più nel modello», escluso dagli invii successivi, con avviso |
| Match offline al momento dell'invio | il riepilogo resta in coda; nell'analisi «da inviare» |
| Modello di gioco cambiato mentre Match era offline | all'invio, i principi sconosciuti vengono rifiutati per riga con motivo; il resto passa |
| Licenza `match` di un'altra organizzazione | collegamento rifiutato con messaggio |
| Analisi senza partita del calendario | consentita; `event_id` nullo; può essere collegata dopo |
| Due analisti analizzano la stessa partita | due analisi distinte; la copertura usa la più recente per partita (per `event_id`, o per data + avversario) |
| `analyzed_minutes` molto basso (es. solo primo tempo) | normalizzazione sui minuti analizzati; sotto i 30 minuti la partita è esclusa dall'indicatore «da allenare» |
| Clip oltre 30 s o oltre 25 MB | rifiutata prima del caricamento con messaggio |
| Settima clip sulla stessa seduta | rifiutata: limite 6 |
| Quota di 3 GB raggiunta | caricamento rifiutato con proposta di eliminare clip vecchie |
| Società senza liberatorie confermate | clip visibili solo allo staff; nell'app del giocatore il messaggio «video non disponibile» |
| Consenso `video` revocato | il giocatore minore non vede più le clip da subito |
| Seduta eliminata | clip eliminate (cascade + job di pulizia dei file) |

---

## 9. Criteri di accettazione

1. Senza collegamento, Match funziona come prima e non fa chiamate di rete (verifica con monitor di rete).
2. Il collegamento con una licenza `match` di un'altra organizzazione viene rifiutato.
3. Il token di aggiornamento è nel Portachiavi e in nessun file dell'app (verifica sul disco).
4. Una mappatura tag → principio applica il principio a tutte le clip esistenti con quel tag, e il riepilogo lo conta.
5. Il riepilogo inviato contiene solo i campi di `match-analysis/1`: nessun nome, fotogramma o traccia (test sul payload).
6. Inviare tre volte la stessa analisi lascia una sola riga in `match_analyses` con i risultati dell'ultimo invio.
7. La copertura di Train mostra le clip negative e positive delle ultime 3 partite e segna «da allenare» secondo §5.1 (dati di prova calcolati a mano).
8. Un principio «da allenare» nell'ultima partita fa salire gli esercizi con quel principio tra i suggeriti.
9. Una clip allegata a una seduta è visibile al giocatore del gruppo solo con liberatorie confermate e, se minorenne, con consenso `video`;
   altrimenti no (test RLS e di `clip_url`).
10. L'URL della clip scade dopo 10 minuti.
11. Le clip con `delete_after` passata spariscono da tabella e Storage dopo il job.
12. «Apri in Trama Board» da un'azione con 5 istanti chiave crea una lavagna con 5 fasi e il principio come etichetta.

---

## 10. Decisioni aperte

1. ~~**Modello dei tag in Match**~~ Chiusa il 22/11: campo a parte sulla clip (`event.principles`, `event.outcome`), che vince sulla
   mappatura del tag nel riepilogo.
2. Valore di N predefinito per la copertura (3 partite) e soglie di §5.1: da tarare con le analisi della Vis Nova e della Cosov.
3. Clip allegate: incluse nel piano Train Pro o solo se l'organizzazione ha anche la licenza Match (proposta: solo con Match, perché è Match che le genera).
4. Riepilogo per giocatore (clip negative e positive per giocatore): utile, ma introduce dati personali di valutazione dalla partita. Rimandato a
   una versione successiva, con le stesse regole delle valutazioni (Train F4).
