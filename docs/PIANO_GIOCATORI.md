# Piano della corsia 6: giocatori e società

> Stato: **v1, 3 dicembre 2026**. Corsia 6 della roadmap v3 (`ROADMAP.md` §0). Esegue, dietro i diritti spenti, le parti di
> `TRAIN_STAGIONE_E_GIOCATORI.md` (F3 dai giocatori, §8, §11 punti 1–3, §12), `SQUAD_BASE.md` (risposta alla convocazione) e
> `MATCH_TRAIN_COLLEGAMENTO.md` (R5, §6) che aspettavano gli account dei giocatori.
> Regola di Stefano (03/12): **nessun utente vero finché non lo dice lui.** In produzione nessuna società ha l'interruttore acceso; le prove
> si fanno sul database locale dei test e, se serve, su una società di prova di Stefano accesa a mano.

---

## 0. Regole di tutta la corsia

1. **Interruttore per società, nel database.** Tabella `private.org_features (org_id, feature, enabled_at, enabled_by, note)`, con
   `feature` in `players` (account di giocatori e genitori, consensi dall'app, F3 dai giocatori, risposta alla convocazione, notifiche) e
   `clips` (clip nelle sedute). Non ha permessi per l'API: si scrive solo dall'editor SQL di Supabase (Stefano). Nessuna riga = spento.
   Ogni funzione di questa corsia lo controlla nel database; l'app lo legge con `org_features(p_org)` solo per nascondere i pulsanti.
2. **Spento = come oggi.** Con l'interruttore spento `private.is_own_player` risponde sempre no: un collegamento rimasto tra un account e
   un giocatore non apre più nulla (taglio immediato, utile anche per richiudere dopo una prova).
3. **Informativa versionata.** Ogni consenso registra la versione del testo (`policy_version`). Finché il consulente non approva, la
   versione è `bozza-2026-12` e la funzione che registra i consensi rifiuta qualsiasi versione diversa da quella corrente
   (`private.policies`). Il testo approvato diventa una versione nuova e i consensi della bozza (solo prove) non valgono per l'apertura.
4. **Minori.** Il dato è solo l'anno di nascita, quindi l'età è un intervallo. Regola prudente, da confermare col consulente (§2.6):
   - **maggiorenne certo** = anno corrente − anno di nascita ≥ 19 (ha compiuto 18 anni anche se nato il 31 dicembre);
   - account del giocatore **solo da 14 anni certi** (anno corrente − anno ≥ 15) e con l'anno di nascita scritto in rosa;
   - **consensi (benessere, video) di un minore solo dal genitore**; il giocatore minore con account non li può dare né revocare
     (li vede); il genitore li revoca in un tocco;
   - senza anno di nascita il giocatore è trattato come minore.
5. **Mai dati di salute fuori posto.** Le notifiche non contengono benessere né RPE (solo «Come stai stamattina?»); la coda delle
   notifiche non contiene valori; lo staff vede il benessere solo con consenso attivo (regola di oggi).
6. **Una migrazione per blocco**, una alla volta su `main`: `pnpm db:dump`, `pnpm db:restore-check` sulla copia, poi `pnpm db:push`, legati
   con `&&` e senza pipe (`STATO.md`, errori da non ripetere). Orari diversi per migrazioni dello stesso giorno.
7. **Una PR per blocco**, rebase su `main` prima di aprirla; conflitti solo in `STATO.md`, tenendo tutte le righe. Merge con la CI verde.
8. Stringhe in `it.ts`; componenti di `@trama/ui` (la corsia 1 possiede l'aspetto: qui niente stili nuovi in `styles.css`).

---

## 1. Blocchi

| Blocco | Cosa | Migrazione | Uscita |
|---|---|---|---|
| **G0** | questo piano; **bozza di informativa e consensi** per il consulente (`docs/INFORMATIVA_BOZZA.md`) | — | documento pronto da mandare al consulente |
| **G1** | interruttore; account giocatore e genitore (inviti per giocatore); consensi dall'app; app del giocatore (guscio) | `…_players_accounts` | con l'interruttore acceso un genitore entra dal link, vede solo il figlio e dà il consenso; spento, nulla |
| **G2** | F3 dai giocatori: questionario del mattino, RPE dopo l'evento (finestra di 24 ore); **Web Push** con promemoria | `…_players_f3` | il giocatore compila in meno di 20 s; RPE a 23 h sì, a 25 h no; promemoria senza dati di salute |
| **G3** | convocazione con risposta del giocatore o del genitore; notifica della convocazione | `…_callup_response` | la risposta data dall'app compare allo staff con chi l'ha data |
| **G4** | clip nelle sedute: liberatorie della società, bucket privato, caricamento dallo staff, visione dei giocatori con le regole di §6 | `…_session_clips` | test RLS di `MATCH_TRAIN_COLLEGAMENTO.md` §9 punti 9–11 |
| **G5** | piano Club: specifica (§7) e primo pezzo senza pagamenti né persone nuove (vista del DS) | da decidere in G5 | specifica approvata da Stefano prima del codice oltre la vista del DS |

Prima dell'apertura a utenti veri (non in questa corsia): informativa approvata dal consulente, versione nuova in `private.policies`,
DPA firmati (Supabase, Vercel, servizio di notifiche del browser non ne ha bisogno: nessun dato personale nel contenuto), registro dei
trattamenti, decisione di Stefano società per società.

---

## 2. G0 — Bozza di informativa e consensi

Documento `docs/INFORMATIVA_BOZZA.md`, scritto per il consulente (non è un testo legale definitivo):
1. chi è il titolare (la società sportiva o l'allenatore che usa Trama) e chi è il responsabile (Trama, per conto della società);
2. informativa per giocatori maggiorenni e per genitori: dati, finalità, base giuridica, conservazione, destinatari, trasferimenti, diritti;
3. testi brevi dei consensi nell'app: **benessere** (art. 9: dati relativi alla salute), **video** (immagini nelle clip delle sedute);
4. testo per la società: dichiarazione delle liberatorie per le riprese;
5. tempi di conservazione (benessere 12 mesi, clip 60 giorni dalla seduta, RPE e presenze con la squadra, notifiche: solo l'indirizzo del
   dispositivo finché il giocatore non le spegne);
6. **domande per il consulente** (età del consenso del genitore, 14 o 18 anni; ruolo di Trama; consenso raccolto su carta dallo staff;
   giocatore minore con account; informativa nei confronti dei giocatori senza account di cui lo staff scrive i dati).

---

## 3. G1 — Interruttore, account giocatore e genitore, consensi

### 3.1 Dati
```sql
private.org_features (org_id → orgs, feature 'players'|'clips', enabled_at, enabled_by text, note; chiave (org_id, feature))
private.policies (version chiave, published_at, current boolean: una sola corrente)   -- 'bozza-2026-12' corrente
public.player_invites (id, org_id, team_id, player_id → players, role 'player'|'guardian', slug unico, expires_at (+14 giorni),
                       revoked_at, accepted_by, accepted_at, created_by, created_at)
```
`private.is_own_player(p_player)` torna vero solo se l'interruttore `players` della società del giocatore è acceso.

### 3.2 Funzioni
| Funzione | Chi | Cosa |
|---|---|---|
| `org_features(p_org)` | membri | interruttori accesi della società (per l'interfaccia) |
| `create_player_invite(p_player, p_role)` | owner, coach, staff della squadra | link di 14 giorni, una persona; rifiuta se l'interruttore è spento, se il giocatore ha meno di 14 anni certi (ruolo `player`) o se si supera `train.player_accounts_max` (conta i giocatori con almeno un account o un invito aperto: un giocatore con il genitore è un account) |
| `player_invite_info(p_slug)` | chiunque | squadra, nome del giocatore (nome e iniziale del cognome), ruolo; nulla se scaduto o spento |
| `accept_player_invite(p_slug)` | chi ha fatto l'accesso | `player`: collega `players.user_id` (rifiuta se è già di un altro account) e aggiunge il membro `player`; `guardian`: riga in `player_guardians` e membro `guardian`. Un membro dello staff della stessa squadra non diventa giocatore |
| `revoke_player_access(p_player, p_user)` | owner, coach, staff | scollega l'account; il membro `player`/`guardian` resta solo se ha altri giocatori nella squadra |
| `player_accounts(p_team)` | staff | per giocatore: account collegati (nome mostrato, ruolo), inviti aperti, consensi attivi |
| `my_players()` | chi ha fatto l'accesso | i giocatori collegati a me (squadra, nome, maggiorenne certo, consensi attivi, mio ruolo) |
| `grant_consent(p_player, p_kind, p_policy_version)` | giocatore maggiorenne o genitore | registra; `granted_as` lo decide il database; versione = quella corrente |
| `revoke_consent(p_player, p_kind)` | giocatore maggiorenne, genitore, staff che vede il benessere | revoca il consenso attivo |

La policy `consents_insert` di oggi lascia scrivere direttamente anche al giocatore: si restringe allo staff (`granted_as = 'staff'`);
giocatore e genitore passano solo dalle funzioni, che controllano età e versione.

### 3.3 App
- **Scheda del giocatore › «Account»** (solo con l'interruttore acceso): «Invita il giocatore» (solo da 14 anni certi), «Invita un
  genitore», link da copiare, account collegati con «Scollega», consensi attivi.
- **`#/giocatore/<slug>`**: pagina dell'invito (squadra, giocatore, ruolo) → accesso con Google o email → collegamento (come l'invito
  dello staff, con il link ricordato durante l'accesso).
- **App del giocatore** (chi ha solo ruoli `player`/`guardian`): vista per telefono con «Oggi», «Sedute», «Partite», «Privacy». In G1 c'è
  «Privacy» (consensi con il testo della bozza, dai/revoca) e il guscio; le altre schede si riempiono in G2–G4. Un genitore con più figli
  sceglie il figlio in alto.
- `CoreApi`: metodi nuovi in `supabase.ts` e `memory.ts` (in memoria l'interruttore è acceso solo se il test lo chiede).

### 3.4 Test
`supabase/tests/zz_players_accounts.sql`: spento = l'invito si rifiuta e un collegamento esistente non vede nulla; acceso = il genitore
vede solo il figlio, non la rosa né le note; il giocatore di 13 anni non riceve inviti; il minore non dà consensi, il genitore sì; versione
diversa rifiutata; limite di 35; un'altra società non vede nulla. Vitest per le funzioni pure (età) e per `memory.ts`.

---

## 4. G2 — F3 dai giocatori e Web Push

### 4.1 Dati
```sql
alter table attendance add rpe_source 'player'|'staff', add rpe_at timestamptz;
public.push_subscriptions (id, user_id → auth.users on delete cascade, endpoint unico, p256dh, auth, user_agent, created_at, last_ok_at)
public.push_outbox (id, user_id, kind 'wellness'|'rpe'|'callup', ref uuid, created_at, sent_at, failed text)   -- mai valori
```
### 4.2 Funzioni
- `submit_wellness(p_player, p_day, sleep, stress, fatigue, soreness)`: giocatore o genitore, consenso attivo, oggi o ieri (regole
  della tabella di oggi), `source = 'player'`.
- `submit_rpe(p_event, p_player, p_rpe)`: giocatore o genitore; presenza `present`/`late`; dalla fine dell'evento (inizio + durata, 90
  minuti se manca) a 24 ore dopo; scrive `rpe`, `rpe_source = 'player'`, `rpe_at`. Se lo staff riscrive l'RPE dopo il giocatore, la fonte
  diventa `staff` (vince l'ultimo; lo staff vede «inserito dal giocatore» finché non lo cambia).
- `my_day(p_player)`: per l'app del giocatore: benessere di oggi già inserito sì/no (senza valori dei giorni passati), eventi di oggi e
  di ieri con RPE da inserire e finestra.
- `save_push_subscription` / `delete_push_subscription`: solo le proprie.
- `private.queue_reminders()` (pg_cron ogni 10 minuti): alle 8:00 di Roma un promemoria `wellness` a chi ha il consenso attivo e non ha
  compilato; 30 minuti dopo la fine di un evento un promemoria `rpe` ai presenti. Solo società con l'interruttore acceso.
- `push_take(p_limit)` e `push_done(p_ids, p_gone_endpoints)`: solo per la chiave segreta (`service_role`), come `beta_digest`.

### 4.3 Funzione Vercel `api/push.ts`
Chiamata dal cron di Vercel (o da `pg_net`, se il piano di Vercel non permette cron frequenti: decisione di Stefano) con `CRON_SECRET`;
legge la coda con `SUPABASE_SECRET_KEY`, firma con le chiavi VAPID (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`) e manda il
messaggio (libreria `web-push`); gli indirizzi che rispondono 404/410 si cancellano. Testi fissi in `it.ts` della funzione, scelti dal
`kind`. Senza le variabili risponde 503 e non fa nulla. Il service worker (`pwa.ts`) mostra la notifica e al tocco apre `#/oggi`.
Su iPhone le notifiche arrivano solo con l'app aggiunta alla schermata Home (iOS 16.4+): l'app del giocatore lo spiega.

### 4.4 App
«Oggi» del giocatore: questionario (quattro voci 1–7 a pulsanti grandi, nessun testo libero), RPE degli eventi aperti (1–10),
«Attiva i promemoria». Lo staff vede nella presenza «RPE del giocatore».

### 4.5 Test
`zz_players_f3.sql`: RPE a 23 h accettato e a 25 h rifiutato; assente rifiutato; benessere senza consenso rifiutato; coda senza valori;
promemoria solo con interruttore acceso e consenso; `push_take` negato agli utenti. Vitest della funzione Vercel con `fetch` finto.

---

## 5. G3 — Convocazione con risposta

- `callups` aggiunge `responded_by uuid`, `response_source 'staff'|'player'|'guardian'`. Lo staff che cambia la risposta la segna `staff`.
- `respond_callup(p_event, p_player, p_response, p_note)`: giocatore o genitore, solo convocati, fino all'inizio della partita, risposta
  `yes`/`no`/`maybe`, nota ≤ 200 caratteri (come oggi; nessuna diagnosi richiesta).
- `notify_callup(p_event)`: lo staff (con `squad`) mette in coda una notifica `callup` per gli account dei convocati; una volta per
  partita ogni 6 ore al massimo.
- App del giocatore: «Partite» con le convocazioni (data, avversario, ritrovo se scritto nella partita), risposta a tre pulsanti e
  nota. Staff: nella Convocazione accanto alla risposta «dal giocatore» o «dal genitore» e «Avvisa i convocati» (solo con
  l'interruttore acceso).
- Test `zz_callup_response.sql`: risposta dopo l'inizio rifiutata; non convocato rifiutato; il giocatore non vede la distinta; spento,
  rifiutato.

---

## 6. G4 — Clip nelle sedute

Come `MATCH_TRAIN_COLLEGAMENTO.md` §3 e §6, con queste scelte:
- `orgs.video_release_confirmed_at / _by`: lo scrive solo un proprietario con `confirm_video_release(p_org)` (testo di G0).
- `session_clips` come nel documento; file nel bucket privato `session-clips`, percorso `org/evento/id.mp4`, 25 MB, `video/mp4`.
- Caricamento: lo staff (owner, coach, staff con funzione allenatore, vice o analista) carica il file nello Storage (policy di
  inserimento sul percorso della propria società, interruttore `clips` acceso) e poi registra la riga con `add_session_clip`, che
  controlla 6 clip per seduta, 30 secondi, 25 MB e la quota di 3 GB per squadra. Da Trama Match lo stesso flusso, più tardi.
- Lettura: URL firmati di 10 minuti chiesti allo Storage dal client; la policy di lettura dello Storage ripete le regole della tabella
  (staff; giocatore o genitore solo se nel gruppo della seduta, liberatorie confermate e, per i minori, consenso `video`).
- Conservazione: `delete_after` = giorno della seduta + 60. Una clip scaduta sparisce subito per tutti; `api/clips-purge.ts` (cron
  giornaliero di Vercel, chiave segreta) legge da `clips_expired()` (solo `service_role`) i file scaduti e quelli di righe già
  eliminate (dallo staff o con la seduta: il percorso resta in `private.clip_trash`), li cancella con l'API dello Storage e poi
  conferma con `clips_purged()`, che toglie le righe. Niente pg_cron per le clip: le righe si tolgono solo dopo i file, così non
  restano file senza riga (decisione del 03/12, G4).
- App: nella seduta (staff) la sezione «Video della partita» (carica, titolo, gruppo, elimina); nell'app del giocatore, in «Sedute», le
  clip della sua seduta o «video non disponibile».
- Test `zz_session_clips.sql`: settima clip rifiutata; giocatore senza liberatorie non vede; minore senza consenso `video` non vede; con
  entrambi vede solo il proprio gruppo; scadute cancellate; spento, nulla.

---

## 7. G5 — Piano Club

Da `TRAIN_STAGIONE_E_GIOCATORI.md` §12, solo con una società pilota (ROADMAP §1 punto 5). In questa corsia:
1. **Specifica** (fatta: `docs/PIANO_CLUB.md`), da approvare con Stefano: campi e fasce orarie,
   identità del club (logo e colori della società usati da PDF, link e video), libreria della società con approvazione, modello di gioco
   comune, vista del DS, registro delle indisponibilità esteso (rimandato: richiede informativa dedicata).
2. **Primo pezzo senza dati nuovi:** vista del DS (owner o coach di tutta la società): per ogni squadra presenze, carico di squadra e
   numero di valutazioni del periodo, **mai** benessere individuale. Se tocca il catalogo (tier `club`), lo fa insieme alla corsia 4.
Il resto aspetta la società pilota.

---

## 8. Cosa resta a Stefano

- Scegliere il consulente privacy e mandargli `docs/INFORMATIVA_BOZZA.md`.
- Gli interruttori, dall'editor SQL di Supabase (e `delete from private.org_features where ...` per spegnere):
  `insert into private.org_features (org_id, feature, enabled_by) values ('<id della società>', '<funzione>', 'stefano')`.
  `<funzione>` può essere:
  - `players`: account di giocatori e genitori, consensi, F3, convocazione dall'app;
  - `clips`: video nelle sedute;
  - `club`: vista della società.
- Notifiche:
  - generare le chiavi VAPID (`npx web-push generate-vapid-keys`);
  - su Vercel: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` e, per il client, `VITE_VAPID_PUBLIC_KEY`, oltre a `CRON_SECRET`
    e `SUPABASE_SECRET_KEY`, già presenti;
  - per far partire gli invii ogni 10 minuti, scrivere in `private.push_settings` l'indirizzo di `/api/push` e il segreto (pg_cron e
    pg_net, perché il piano Hobby di Vercel non ha cron frequenti).
- Clip:
  - il cron giornaliero `/api/clips-purge` usa `CRON_SECRET` e `SUPABASE_SECRET_KEY`;
  - decidere se le clip si allegano solo con la licenza Match (decisione aperta 3 di `MATCH_TRAIN_COLLEGAMENTO.md`) o anche con
    Train Pro. Oggi bastano l'interruttore e lo staff giusto;
  - per una società vera: il proprietario conferma le liberatorie dalla seduta, con il testo di `INFORMATIVA_BOZZA.md` §6.
- Piano Club: approvare o correggere `docs/PIANO_CLUB.md` e trovare la società pilota.

---

## 9. Frase di avvio

«Leggi CLAUDE.md, docs/STATO.md e docs/PIANO_GIOCATORI.md. Prendi il primo blocco G non fatto, scrivi in STATO.md "in corso: corsia 6,
blocco, data", eseguilo con i diritti spenti in produzione; migrazione con db:dump e db:restore-check prima di db:push; rebase su main
prima della PR.»
