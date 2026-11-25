# Trama: beta e dashboard amministratore

> Stato: **approvata** il 25 novembre 2026 (decisioni di Stefano in §11). Nessun codice scritto: si parte da P1 (§10).
> Perché: con la beta (colleghi in prova adesso, poi i 10 allenatori di `ROADMAP.md` fine fase B) serve sapere **chi prova
> Trama, cosa usa, dove si ferma e cosa si rompe**, senza fare il lavoro a mano in SQL e senza dare dati della rosa a nessuno.
> Tocca: `ARCHITETTURA.md` (nuova area `beta` nel database, nuovo modulo `admin`), `TRAIN_STAGIONE_E_GIOCATORI.md` §8 (privacy).

---

## 1. In una frase

**Registriamo azioni, non contenuti:** un elenco chiuso di eventi («ha creato una seduta», «ha esportato un video») con poche
proprietà a valori fissi, più le segnalazioni scritte dai tester e gli errori dell'app. La dashboard, visibile solo a Stefano,
legge solo conteggi e cronologie attraverso RPC; non apre mai lavagne, sedute, rose o note di nessuno.

## 2. Domande a cui risponde

| Domanda | Dove la trovi |
|---|---|
| Quanti tester ho e quanti l'hanno usata questa settimana? | Panoramica |
| Chi è fermo da giorni, chi sta calando? | Tester (stato) |
| Chi è arrivato al punto in cui Trama gli serve davvero (una settimana programmata)? | Tester (tappe), Imbuto |
| Cosa usa ognuno, in che giorni, da che dispositivo? | Scheda del tester |
| Quali funzioni nessuno tocca? Dove si bloccano nel primo giro? | Funzioni, Imbuto |
| Cosa mi hanno scritto? | Segnalazioni |
| Cosa si è rotto, a chi, in che versione? | Errori |
| Chi torna dopo 1, 2, 4 settimane? | Panoramica (ritorno per settimana d'ingresso) |

## 3. Scelte

| # | Scelta | Perché | Alternativa scartata |
|---|---|---|---|
| B1 | **Eventi nel nostro Supabase** (tabella `usage_events`), nessun servizio di analisi esterno | dati in UE con lo stesso titolare, nessun nuovo fornitore da mettere nell'informativa, nessun cookie di terzi; per 10–50 tester Postgres basta e avanza; `ARCHITETTURA.md` §7: niente terzo backend | PostHog/Plausible/Amplitude: comodi, ma un fornitore in più, script esterno nell'app, e la tentazione di registrare tutto |
| B2 | **Elenco chiuso di eventi** (§5), con nome e proprietà validati sia nel client (Zod) sia nel database (`check` + RPC) | un testo libero o un id di giocatore non può entrare per sbaglio; l'elenco è anche la documentazione di cosa misuriamo | cattura automatica di clic e campi |
| B3 | **Niente registrazione dello schermo** (session replay) né «entra come utente» | sullo schermo ci sono rose, anni di nascita, disponibilità, note: dati di minori di un altro titolare | replay con mascheramento: un campo dimenticato basta |
| B4 | **Amministratore nel database**: tabella `private.admins`, funzione `private.is_admin()`, RPC `admin_*` `security definer` che restituiscono solo aggregati e cronologie di eventi | stessa regola di A9: i permessi stanno nel database; nessuna policy RLS si allarga, le tabelle dei tester restano invisibili anche all'admin | flag nel client; chiave di servizio nel browser |
| B5 | **Dashboard dentro l'app** (`#/admin`, modulo `admin` caricato a richiesta, non in colonna per chi non è admin) con i componenti di `@trama/ui` | stesso accesso Google, stesso deploy, stessi componenti | app separata o pannello di Supabase |
| B6 | **Sapere chi è il tester** (nome ed email dell'account Google, organizzazione, squadre) sì; **cosa c'è dentro** no | il tester è un adulto che ha accettato la prova e va contattato; i suoi giocatori no | metriche anonime: inutili con 10 persone |
| B7 | **Informativa, non consenso** (decisione di Stefano, 25/11): al primo accesso un avviso che dice cosa si misura, con «Ho capito»; chi non vuole può **opporsi** in Impostazioni › Prova e da lì nessun evento. L'account di Stefano escluso dai numeri | misurare l'uso per migliorare il prodotto, senza contenuti, rientra nel legittimo interesse se la persona è informata e può opporsi; i numeri non si gonfiano con l'uso di chi sviluppa | consenso esplicito con «Accetto»; misura silenziosa senza avviso |
| B8 | **Conservazione limitata**: eventi 12 mesi, errori 90 giorni, poi cancellati da `pg_cron` (come `purge_wellness`) | minimizzazione; dopo la beta servono gli andamenti, non le righe | conservazione illimitata |

## 4. I dati

### 4.1 Tabelle nuove (area `beta`)

```
private.admins        user_id (pk), added_at                        -- oggi: Stefano
beta_testers          user_id (pk), cohort text ('colleghi', 'social-1', 'spontanei', …), joined_at, source ('invito', 'spontaneo'),
                      status ('attivo', 'in pausa', 'uscito'), admin_note text ≤ 500 (solo admin), notice_seen_at, opted_out_at
                      -- una riga per ogni account, creata dal trigger su auth.users (anche chi entra con Google senza invito:
                      -- coorte 'spontanei', source 'spontaneo'); l'admin la sposta di coorte.
                      -- La migrazione crea le righe anche per gli account già esistenti (coorte 'colleghi')
usage_events          id, user_id, org_id null, session_id uuid (scheda del browser), name text, props jsonb ≤ 1 KB,
                      route text (modello, es. '#/settimana/seduta/:id'), device ('telefono','tablet','computer'),
                      standalone bool (app installata), app_version text, created_at
usage_daily           user_id, day, name, n                         -- riassunto notturno con pg_cron, per i grafici
feedback              id, user_id, org_id, kind ('problema','idea','domanda','altro'), body text ≤ 2000, route, app_version,
                      device, screenshot_path null (bucket privato 'feedback'), status ('nuovo','letto','in lavoro','fatto','scartato'),
                      admin_reply text null, created_at, updated_at
client_errors         id, user_id null, fingerprint text, message text ≤ 300, stack text ≤ 4000, route, app_version,
                      device, browser ('safari','chrome',…), created_at
```

- `usage_events`, `client_errors`: si scrivono solo con le RPC `track(batch)` e `report_error(...)`; nessun `select` per gli
  utenti normali (neanche delle proprie righe: non servono e meno superficie). Nessuna `update`/`delete`.
- `feedback`: il tester legge e scrive le sue (vede lo stato e la risposta); l'admin le legge tutte via RPC.
- `track` scarta in silenzio se l'utente si è opposto (`opted_out_at`) o è admin: il client non deve ricordarselo.
- `props` ammette solo le chiavi dichiarate per quell'evento (§5), con valori enum, numeri o booleani; mai testo libero,
  mai id di giocatori. Un test confronta l'elenco TS con il `check` SQL (come `method`/`lineup` con le RPC).
- Il `route` si salva come **modello** (`:id` al posto degli uuid): dice dove, non cosa.

### 4.2 Cosa si ricava dalle tabelle che esistono già

Le RPC dell'admin contano (solo `count`, mai righe) dalle tabelle esistenti, così le tappe valgono anche per ciò che il tester ha fatto
prima che esistessero gli eventi: giocatori in rosa, eventi in calendario, sedute (`sessions`), presenze segnate (`attendance`), lavagne
(`boards`), convocazioni e distinte (`callups`, `lineups`), uso dell'AI (`ai_usage`), membri dello staff invitati (`members`).

### 4.3 RPC dell'amministratore

Tutte `security definer`, prima riga `if not private.is_admin() then raise exception ...`, mai una colonna di contenuto.

| RPC | Restituisce |
|---|---|
| `admin_overview(from, to)` | tester totali/attivi 7 g/attivi 28 g, nuovi, attivati, segnalazioni nuove, errori 24 h, attivi per giorno, ritorno per settimana d'ingresso |
| `admin_testers()` | una riga per tester: nome, email, coorte, stato, organizzazione, diritti, ingresso, ultimo uso, giorni attivi su 14, tappe raggiunte, dispositivi, segnalazioni aperte, errori 7 g |
| `admin_tester(user_id, from, to)` | conteggi della §4.2, eventi per giorno e per prodotto, cronologia degli ultimi 200 eventi, sessioni (durata), segnalazioni, errori |
| `admin_features(from, to)` | per evento: tester che l'hanno usato almeno una volta, volte totali, mediana per tester |
| `admin_funnel(cohort)` | tester per tappa (§6) e tempo mediano tra una tappa e l'altra |
| `admin_feedback(status)`, `admin_feedback_update(id, status, reply)` | casella delle segnalazioni |
| `admin_errors(from, to)` | errori raggruppati per `fingerprint`: messaggio, volte, tester colpiti, prima/ultima volta, versioni, pagine |
| `admin_set_tester(user_id, cohort, status, note)` | gestione della beta |
| `admin_grant(org_id, module, level, until)` | accende o spegne moduli (`entitlements`, `source = 'manual'`): sostituisce l'SQL a mano di oggi |

## 5. Eventi (prima versione)

Nomi `oggetto.azione`, in un solo file (`apps/web/src/telemetry/events.ts`, schemi Zod) da cui si genera il `check` della migrazione.
Etichette italiane per la dashboard in `apps/web/src/modules/admin/it.ts`.

| Evento | Proprietà ammesse | Etichetta |
|---|---|---|
| `app.open` | `entry` (`link`, `diretto`, `pwa`) | Ha aperto Trama |
| `page.view` | — (basta `route`) | Ha aperto una pagina |
| `onboarding.step` | `step` (`squadra`, `rosa`, `calendario`, `import`) | Primo avvio |
| `import.done` | `source` (`trainmind`, `ical`, `csv`), `n_players`, `n_events` | Ha importato dati |
| `player.created` | `bulk` | Ha aggiunto giocatori |
| `event.created` | `kind` (`allenamento`, `partita`, `altro`) | Ha aggiunto un evento |
| `attendance.saved` | `with_rpe` | Ha segnato le presenze |
| `week.planned` | `via` (`tipo`, `ai`, `mano`), `n_sessions` | Ha programmato la settimana |
| `session.created` / `session.opened` | `via` (`vuota`, `modello`, `ai`, `duplica`) | Seduta |
| `session.printed` | `format` (`pdf`, `campo`) | Ha stampato una seduta |
| `fieldmode.started` / `fieldmode.synced` | `offline` | Modalità campo |
| `drill.added` | `from` (`libreria`, `lavagna`, `nuovo`) | Esercizio nella seduta |
| `board.created` / `board.opened` | `from` (`vuota`, `modulo`, `seduta`) | Lavagna |
| `board.exported` | `format` (`mp4`, `webm`, `png`, `pdf`, `svg`), `ratio`, `seconds` | Ha esportato una lavagna |
| `board.shared` | — | Ha condiviso una lavagna |
| `ai.used` | `kind` (`week`, `session`, `chat`), `ok` | Ha usato l'assistente |
| `callup.sent` / `lineup.saved` / `result.saved` | — | Squad |
| `matchplan.exported` | — | Piano gara in PDF |
| `staff.invited` | `function` | Ha invitato lo staff |
| `search.used` | `target` (`pagina`, `giocatore`, `squadra`, `azione`) | ⌘K |
| `feedback.sent` | `kind` | Ha mandato una segnalazione |

Invio: coda in memoria, spedita ogni 10 s, al cambio di pagina e con `sendBeacon` alla chiusura; persa se offline (non serve
precisione contabile). In modalità campo offline non si accoda nulla oltre `fieldmode.*`.

## 6. Tappe dell'attivazione

L'imbuto del primo giro, uguale per tutti i tester, da tarare dopo i primi 5:

1. **Entrato**: primo accesso.
2. **Squadra pronta**: ≥ 15 giocatori in rosa e ≥ 1 evento in calendario.
3. **Prima seduta**: una seduta con almeno un esercizio.
4. **Prima lavagna**: una lavagna salvata (o un esercizio disegnato in seduta).
5. **Settimana programmata** (*attivato*): ≥ 3 sedute nella stessa settimana MD.
6. **Usata in campo**: presenze segnate su ≥ 3 sedute, oppure modalità campo usata.
7. **Abituale**: attivo in 3 settimane diverse su 4.

Stato del tester nella lista (ricalcolato a ogni lettura):
- **Nuovo**: entrato da meno di 7 giorni.
- **Attivo**: ≥ 3 giorni attivi negli ultimi 14.
- **In calo**: attivo prima, 1–2 giorni negli ultimi 14.
- **Fermo**: nessun uso da 10 giorni o più. → è il momento di scrivergli.
- «Giorno attivo» = almeno un evento diverso da `app.open` e `page.view` (aprire e chiudere non conta).

## 7. Le schermate

Rotta `#/admin/...`, voce «Amministrazione» in fondo alla colonna solo se `my_admin()` è vero. Colore della sezione: `slate` (è
informazione, non un prodotto). Bozza visiva: tela «Trama Admin — dashboard beta» (https://claude.ai/artifact/UxZo6r6eP8ujqhe39Tefck), dati di esempio.

1. **Panoramica** (`#/admin`): quattro numeri in alto (tester attivi 7 g su totali, attivati, segnalazioni nuove, errori 24 h,
   ciascuno con la differenza sulla settimana prima); grafico dei tester attivi per giorno (28 g); tabella del ritorno per
   settimana d'ingresso (righe = coorte, colonne = settimana 0…6, celle = % attivi); «Da guardare»: i tester fermi o in calo e
   gli errori nuovi, con un clic verso la scheda.
2. **Tester** (`#/admin/tester`): `DataTable` con nome, coorte, stato (pastiglia), ultimo uso, striscia dei 14 giorni (un
   quadratino per giorno, pieno se attivo), tappe (7 pallini), prodotti usati (icone), dispositivi, segnalazioni aperte.
   Filtri per coorte e stato, ordine per ultimo uso. Pulsante «Invita» che prepara il testo dell'invito con il link.
3. **Scheda del tester** (`#/admin/tester/:id`): intestazione con nome, email (`mailto:`), coorte, stato, nota dell'admin
   modificabile, diritti attivi con «Cambia»; tappe con la data in cui sono state raggiunte; i conteggi della §4.2; mappa
   dei giorni (8 settimane × 7, intensità = numero di azioni) e uso per prodotto; cronologia leggibile («mar 18:42 · telefono ·
   Ha segnato le presenze (con RPE)»), raggruppata per sessione con la durata; segnalazioni ed errori di quel tester.
4. **Funzioni** (`#/admin/funzioni`): per ogni evento, barra «tester che l'hanno usato» su totale e volte per tester; raggruppate
   per prodotto. Le funzioni a zero stanno in cima: sono le domande da fare ai tester.
5. **Imbuto** (`#/admin/imbuto`): le 7 tappe come barre decrescenti, con il tempo mediano tra una e l'altra, filtrabile per coorte.
6. **Segnalazioni** (`#/admin/segnalazioni`): casella con filtro per stato e tipo; ogni segnalazione mostra tester, pagina,
   versione, dispositivo, testo, immagine (URL firmato breve); risposta e cambio di stato. Il tester vede stato e risposta nella
   sua finestra «Segnala».
7. **Errori** (`#/admin/errori`): gruppi per impronta (messaggio normalizzato + prima riga utile della traccia), volte, tester
   colpiti, versioni, prima/ultima volta; apertura con traccia e ultime pagine visitate prima dell'errore (dagli eventi).

Telefono: Panoramica, Tester e Segnalazioni leggibili su schermo stretto (tabella → elenco), il resto pensato per il computer.

## 8. Lato tester

- **Informativa al primo accesso** di ogni account (finestra, non pagina): cosa misuriamo e cosa no, in cinque righe, con
  «Ho capito» (scrive `notice_seen_at`) e il collegamento a Impostazioni › Prova, dove c'è «Non misurare il mio uso»
  (scrive `opted_out_at`, reversibile). Gli eventi partono dal primo accesso, anche prima di «Ho capito»; segnalazioni ed errori
  restano anche per chi si oppone (le segnalazioni le manda lui, gli errori servono a far funzionare l'app: lo dice il testo).
- **«Segnala»** nel guscio (colonna, in fondo; su telefono nel menu): tipo, testo, «allega un'immagine dello schermo» facoltativo
  (cattura con `html2canvas` sulla sola pagina, mostrata prima dell'invio, con l'avviso di coprire i nomi), pagina e versione
  aggiunte da sole. Avviso fisso sotto il campo: «Non scrivere nomi di giocatori.»
- **Errori**: `ErrorBoundary` nel guscio e `window.onerror` / `unhandledrejection` → `report_error`, al massimo 20 per sessione;
  il messaggio all'utente resta quello di oggi.
- **Versione**: `app_version` = hash breve del commit (variabile di Vercel `VERCEL_GIT_COMMIT_SHA`), già utile per gli errori.

## 9. Privacy

- Informativa della beta (base: legittimo interesse, diritto di opposizione in Impostazioni): da far vedere al consulente insieme
  al resto (`ROADMAP.md` §4); per i colleghi di adesso basta l'avviso di §8 con la possibilità di opporsi.
- Mai nei dati della beta: nomi o id di giocatori, testi scritti dal tester dentro l'app, valori di benessere o RPE, contenuti di
  lavagne e sedute. Gli id che restano negli eventi sono solo quelli di utente, organizzazione e sessione del browser.
- Le segnalazioni sono testo libero: avviso nel campo, e l'admin può cancellare una segnalazione che contiene dati personali.
- Uscita dalla beta o cancellazione dell'account: eventi, segnalazioni ed errori cancellati in cascata (`on delete cascade`).
- Test RLS: un tester non legge eventi, errori né segnalazioni altrui; un non admin riceve errore da ogni `admin_*`; `track`
  rifiuta un evento fuori elenco, una proprietà non dichiarata, un valore fuori enum, `props` > 1 KB.

## 10. Fasi

| Fase | Cosa | Uscita |
|---|---|---|
| **P1 — prima di invitare** | `private.admins`, `beta_testers` (trigger su ogni nuovo account), informativa e opposizione; `usage_events` + `track` + 15 eventi principali; `client_errors`; «Segnala»; schermate Panoramica, Tester, Scheda | Stefano vede il primo collega comparire, le sue tappe e la sua cronologia |
| **P2 — con i primi 5** | Imbuto, Funzioni, Segnalazioni con stati e risposta, Errori raggruppati, `admin_grant`, `usage_daily` + conservazione con `pg_cron` | nessun SQL a mano per gestire la beta |
| **P3 — beta dei 10** | riepilogo settimanale per email a Stefano (Vercel Cron: attivi, fermi, segnalazioni, errori nuovi); domanda in app dopo 14 giorni («Quanto ti mancherebbe Trama?» 1–5 + perché) | decisione su prezzo e funzioni con i numeri della beta |

Stima: P1 un blocco serale lungo, P2 uno, P3 mezzo.

## 11. Decisioni di Stefano (25/11)

1. **Solo informativa**, niente consenso esplicito: avviso al primo accesso e opposizione in Impostazioni (B7, §8).
2. **Immagine dello schermo nelle segnalazioni: sì**, con anteprima prima dell'invio e invito a coprire i nomi (§8).
3. **Tutti gli account entrano nella beta**, anche chi si registra con Google senza invito (coorte `spontanei`, poi spostabile);
   nessuno resta fuori dalla misura salvo chi si oppone.
4. **Soglie confermate**: attivo = 3 giorni attivi su 14, fermo = 10 giorni senza uso, attivato = 3 sedute nella stessa settimana (§6).
