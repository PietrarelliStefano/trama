# Trama: beta e dashboard amministratore

> Stato: **approvata** il 25 novembre 2026 (decisioni di Stefano in §11). **P1, P2 e P3 fatte** il 25/11 (§10): migrazioni
> `20261125090000_beta.sql`, `20261125140000_beta_p2.sql` e `20261125170000_beta_p3.sql`, `apps/web/api/beta-digest.ts`, `apps/web/src/telemetry/`, `apps/web/src/beta/`, `apps/web/src/modules/admin/`. Dove il codice ha
> precisato il progetto, questo documento è stato allineato (nomi degli eventi, valori in inglese nel database, niente trigger).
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

Valori in inglese nel database (come il resto dello schema), etichette italiane in `apps/web/src/it.ts` (`beta`, `admin`).

```
private.admins        user_id (pk), added_at        -- riempita a mano nell'editor SQL di Supabase (§10, P1)
private.event_catalog name (pk), props jsonb        -- l'elenco chiuso di §5
beta_testers          user_id (pk), cohort ('colleghi', 'social-1', 'spontanei', …), source ('invited', 'spontaneous'),
                      status ('active', 'paused', 'left'), admin_note ≤ 500 (solo admin), joined_at, notice_seen_at, opted_out_at,
                      origin, origin_detail, origin_at (provenienza `?da=`, PIANO_BETA_PUBBLICA.md blocco 3, 03/12)
usage_events          id, user_id, org_id null, session_id (visita), name, props jsonb ≤ 1 KB, route (modello),
                      device ('phone', 'tablet', 'desktop'), standalone (app installata), app_version, created_at
client_errors         id, user_id, fingerprint, message ≤ 300, stack ≤ 4000, route, app_version, device, browser, created_at
feedback              id, user_id, org_id null, kind ('problem', 'idea', 'question', 'other'), body ≤ 2000, route, app_version,
                      device, screenshot_path null (P2), status ('new', 'read', 'in_progress', 'done', 'dismissed'),
                      admin_reply null, created_at, updated_at
```

- **Una riga di `beta_testers` per ogni account**, senza trigger su `auth.users`: la migrazione la crea per gli account che
  esistono già (coorte `colleghi`, `invited`), le funzioni (`my_beta`, `track`, `send_feedback`) la creano al primo uso per
  quelli nuovi (coorte `spontanei`, `spontaneous`). L'admin la sposta di coorte dalla scheda.
- **Nessuna tabella si legge o si scrive dall'API**, neanche le proprie righe: tutto passa da funzioni `security definer`
  (`my_beta`, `beta_notice_seen`, `beta_set_opt_out`, `track`, `report_error`, `send_feedback`, `my_feedback`, `admin_*`).
- `track` rifiuta tutto l'invio se un evento è fuori elenco o ha una proprietà non dichiarata o fuori elenco (è un errore
  dell'app, un test deve vederlo); salta in silenzio admin e chi si è opposto; al massimo 50 eventi per invio e 3000 al giorno
  per account. `report_error` 200 al giorno, `send_feedback` 30.
- Il `route` si salva come **modello** (parole del percorso, `:id` al posto di id e codici): dice dove, non cosa. Il database
  accetta solo `#/` seguito da lettere, cifre, `/`, `:`, `_`, `-`.
- `usage_daily` (riassunto notturno) rimandata: con decine di tester le funzioni contano direttamente da `usage_events`.

### 4.2 Cosa si ricava dalle tabelle che esistono già

Le RPC dell'admin contano (solo `count`, mai righe) dalle tabelle esistenti, così le tappe valgono anche per ciò che il tester ha fatto
prima che esistessero gli eventi: giocatori in rosa, eventi in calendario, sedute (`sessions`), presenze segnate (`attendance`), lavagne
(`boards`), convocazioni e distinte (`callups`, `lineups`), uso dell'AI (`ai_usage`), membri dello staff invitati (`members`).

### 4.3 RPC dell'amministratore

Tutte `security definer`, prima riga `if not private.is_admin() then raise exception ...`, mai una colonna di contenuto.

| RPC | Restituisce |
|---|---|
| `admin_overview(days)` ✅ | tester, attivi nel periodo e nel periodo prima, nuovi, attivati, segnalazioni nuove per tipo, errori 24 h e tester colpiti, attivi per giorno (28 g), prodotti usati, ritorno per settimana d'ingresso (S0–S4) |
| `admin_testers()` ✅ | una riga per tester (admin esclusi): nome dal profilo Google o dall'email, email, coorte, stato, società, ingresso, ultimo uso, 14 giorni, giorni attivi, tappe con data, prodotti e dispositivi (28 g), segnalazioni aperte, errori 7 g, misura spenta |
| `admin_tester(user_id)` ✅ | profilo, società con squadre e moduli, conteggi della §4.2, tappe con data, 56 giorni, azioni per tipo, dispositivi, ultimi 200 eventi (senza `page.view`), segnalazioni, errori 30 g |
| `admin_features(days)` ✅ | per ogni evento dell'elenco, anche a zero: tester che l'hanno usato, volte, mediana per chi l'ha usato |
| imbuto ✅ | nessuna funzione: l'app lo calcola dalle tappe con data di `admin_testers()` (`funnel` in `beta/logic.ts`) |
| `admin_feedback(status)`, `admin_feedback_update(id, status, reply)`, `admin_feedback_delete(id)` ✅ | casella delle segnalazioni; l'eliminazione restituisce il percorso dell'immagine, che l'app toglie dal bucket |
| `admin_errors(days)` ✅ | errori raggruppati per impronta: messaggio, volte, tester, versioni, pagine, browser, dispositivi, prima e ultima volta, traccia, cosa ha fatto quel tester nei 5 minuti prima |
| `admin_set_tester(user_id, cohort, status, note)` ✅ | gestione della beta |
| `admin_grant(org_id, module, tier, until)` ✅ | accende un modulo a mano (`entitlements`, `source = 'manual'`) o, con `tier` nullo, lo restituisce al piano (`refresh_entitlements`) |
| `attach_feedback_screenshot(id)` ✅ | del tester: collega l'immagine caricata in `feedback/<utente>/<segnalazione>.jpg` alla propria segnalazione, una volta sola |
| `admin_ai_overview()` ✅, `admin_ai_set_cap(eur)` ✅ | spesa dell'AI del mese per piano (richieste, persone, crediti, euro) e tetto del piano gratuito, che l'admin cambia dalla Panoramica (migrazione `20261125150000_ai_credits.sql`, 25/11) |

## 5. Eventi (prima versione)

Nomi `oggetto.azione`, in un solo file (`apps/web/src/telemetry/events.ts`) uguale al blocco `$events$` della migrazione:
`events.test.ts` li confronta. Un evento nuovo vuol dire una migrazione nuova che riscrive `private.event_catalog`. Etichette
italiane in `it.admin.events`. Proprietà: solo elenchi di valori, numeri interi (0–100000) o sì/no.

Dove si contano (`apps/web/src/telemetry/instrument.ts`): dopo un salvataggio riuscito del nucleo o di una lavagna, così le
pagine non cambiano e ogni strada verso lo stesso salvataggio conta. I salvataggi automatici contano una volta per oggetto ogni
quarto d'ora (`trackOnce`). Fuori dal livello dei dati: export della lavagna, assistente AI, import, stampa della seduta, ⌘K,
segnalazione, informativa.

| Evento | Proprietà | Dove |
|---|---|---|
| `app.open` | `entry` (`direct`, `link`, `pwa`) | avvio della misura |
| `page.view` | — (basta `route`) | cambio di pagina |
| `notice.seen` | — | «Ho capito» |
| `player.created`, `event.created` (`kind`), `availability.saved` | | nucleo |
| `attendance.saved` | `with_rpe` | presenze |
| `session.saved`, `session.printed`, `week.saved`, `weekmodel.saved`, `drill.saved`, `season.saved`, `principle.saved`, `rating.saved`, `evaluation.saved` | | Train |
| `fieldmode.synced` | `ops` | modalità campo (sincronizzazione) |
| `board.saved`, `board.exported` (`format`: `mp4`, `webm`, `png`, `pdf`, `svg`) | | Board |
| `share.created` | `kind` (`session`, `week`) | condivisione |
| `ai.used` | `kind` (i tipi di `/api/ai`), `ok` | assistente |
| `import.done` | `source` (`trainmind`, `ical`) | import |
| `callup.saved`, `lineup.saved`, `result.saved`, `matchplan.saved` | | Squad |
| `staff.invited`, `search.used` | | staff, ⌘K |
| `feedback.sent` | `kind` | «Segnala» |

Invio: coda in memoria (al massimo 500), spedita ogni 10 s, al cambio di pagina e con `fetch(keepalive)` quando la pagina si
nasconde; persa se offline (non serve precisione contabile). `session_id` = una visita (un caricamento della pagina).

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
   gli errori nuovi, con un clic verso la scheda; in fondo «AI questo mese»: spesa del piano gratuito sul tetto, spesa per piano e il
   campo per cambiare il tetto (25/11).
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

- **Informativa al primo accesso** di ogni account (finestra, non pagina): cosa misuriamo e cosa no, con «Ho capito» (scrive
  `notice_seen_at`) e «Spegni la misura», che apre «Segnala». L'app non ha una pagina Impostazioni: l'interruttore «Registra
  quali funzioni uso» sta in fondo alla finestra «Segnala» (scrive `opted_out_at`, reversibile). Gli eventi partono dal primo accesso, anche prima di «Ho capito»; segnalazioni ed errori
  restano anche per chi si oppone (le segnalazioni le manda lui, gli errori servono a far funzionare l'app: lo dice il testo).
- **«Segnala»** nel guscio (colonna, in fondo): tipo, testo, pagina e versione aggiunte da sole, le ultime segnalazioni con
  stato e risposta, l'interruttore della misura. Avviso fisso sotto il campo: «Non scrivere nomi di giocatori.»
- **Immagine dello schermo** (decisione 2, P2): il tester fa la foto dello schermo come sempre e la sceglie; nell'anteprima
  trascina dei riquadri per coprire nomi e dati, e parte solo quello che vede (un JPEG ridisegnato dalla tela, al massimo
  1600 px, senza i metadati del file). Bucket privato `feedback` (2 MB, solo JPEG): il tester scrive solo nella propria cartella e
  non rilegge, l'admin legge con URL firmati di 10 minuti ed elimina. Il bucket e le sue regole si creano solo dove c'è lo
  Storage di Supabase (non nel database dei test locali).
- **Errori**: `CrashBoundary` nel guscio (al posto della pagina bianca: «Qualcosa non ha funzionato» e «Ricarica») e
  `window.onerror` / `unhandledrejection` → `report_error`, al massimo 20 per visita e una volta per impronta. L'impronta è il
  messaggio senza numeri né testi tra apici più la prima riga utile della traccia, senza posizioni.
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
| **P1 — prima di invitare** ✅ 25/11 | `private.admins`, `beta_testers`, informativa e opposizione; `usage_events` + `track` + 29 eventi; `client_errors`; «Segnala» (senza immagine); schermate Panoramica, Tester, Scheda con coorte, stato e nota; conservazione con `pg_cron` | Stefano vede il primo collega comparire, le sue tappe e la sua cronologia. **Per attivarla**: migrazione applicata (`pnpm db:dump && pnpm db:restore-check && pnpm db:push`) e Stefano in `private.admins` (sotto) |
| **P2 — con i primi 5** ✅ 25/11 | Funzioni, Imbuto, casella delle Segnalazioni con stati, risposta ed eliminazione, immagine dello schermo coperta, Errori raggruppati con la cronologia prima, Moduli dalla scheda del tester (`admin_grant`) | nessun SQL a mano per gestire la beta. **Per attivarla**: migrazione `20261125140000_beta_p2.sql` applicata come P1 |
| **P3 — beta dei 10** ✅ 25/11 | riepilogo del lunedì per email agli admin (Vercel Cron `13 6 * * 1`, `api/beta-digest.ts` → `beta_digest()` con la chiave segreta, invio con Resend: attivi, entrati, attivati, fermi con i giorni, segnalazioni per tipo, errori e tipi nuovi, risposte alla domanda; solo nomi e numeri, mai il testo delle segnalazioni); domanda in app dopo 14 giorni («Quanto ti mancherebbe Trama se da domani non ci fosse più?» 1–5 e perché, «Più tardi» la rimanda di 7 giorni, al massimo 3 volte; mai all'admin né a chi non l'ha mai usata), risposte in Panoramica e nella scheda | decisione su prezzo e funzioni con i numeri della beta. **Per attivarla**: migrazione `20261125170000_beta_p3.sql`; su Vercel `CRON_SECRET`, `SUPABASE_SECRET_KEY` (chiave segreta del progetto, solo lato server), `RESEND_API_KEY`, `BETA_DIGEST_FROM` (un mittente di un dominio verificato su Resend), facoltative `BETA_DIGEST_TO` e `APP_URL`. Senza variabili la funzione risponde 503 con i nomi di quelle che mancano |

Fasi della beta completate. Dopo: tarare soglie e tappe sui primi 5 tester (§6).

**Diventare amministratore** (una volta, nell'editor SQL di Supabase, con la propria email al posto di quella d'esempio; l'email
non va nel repo):

```sql
insert into private.admins (user_id) select id from auth.users where email = 'tua.email@esempio.it';
```

**Provare le pagine senza account**: in sviluppo, `localStorage.setItem("trama.memory.admin", "1")` e `#/admin` mostra dati
d'esempio (`apps/web/src/beta/demo.ts`).

**Email del lunedì: mittente sul dominio, Cloudflare per ricevere** (decisione di Stefano, 25/11). Il mittente è un indirizzo
di `tramafootball.com`, mai un'email personale; l'email personale dell'admin resta solo destinatario (o `BETA_DIGEST_TO`).
Cloudflare non spedisce a nome nostro (Email Routing riceve e inoltra; spedire dai Worker vorrebbe dire un terzo backend,
`ARCHITETTURA.md` §7): spedisce Resend, Cloudflare tiene il dominio e inoltra le risposte. Una volta:

1. **Resend**: account, poi Domains › Add domain › `tramafootball.com`. Resend mostra i record DNS (SPF, DKIM, eventuale
   MX per i rimbalzi su un sottodominio): con il dominio su Cloudflare si aggiungono in automatico dal pulsante di Resend,
   altrimenti a mano in Cloudflare › DNS, senza proxy (nuvola grigia). Attendere «Verified». Poi API Keys › una chiave con
   permesso di solo invio, limitata al dominio.
2. **Nessuna casella da creare per spedire**: `beta@tramafootball.com` esiste solo come mittente.
3. **Risposte (facoltativo)**: Cloudflare › Email › Email Routing › attivare (aggiunge i suoi record MX sul dominio radice) ›
   regola `beta@tramafootball.com` → la Gmail di Stefano, confermata dal link che Cloudflare manda a quell'indirizzo.
4. **Vercel** (progetto dell'app, Settings › Environment Variables, ambiente Production), poi Redeploy:
   - `BETA_DIGEST_FROM` = `Trama <beta@tramafootball.com>`
   - `RESEND_API_KEY` = la chiave del punto 1
   - `CRON_SECRET` = una stringa casuale lunga (Vercel la manda da sé al cron)
   - `SUPABASE_SECRET_KEY` = Supabase › Project Settings › API Keys › una chiave segreta (`sb_secret_…`) dedicata, solo
     lato server, mai con il prefisso `VITE_`
   - facoltative: `BETA_DIGEST_TO` (destinatari al posto degli admin, separati da virgola), `APP_URL`
5. **Prova**: Vercel › Settings › Cron Jobs › `/api/beta-digest` › Run. Se manca qualcosa la funzione risponde 503 con i nomi
   delle variabili mancanti (nei log della funzione); con tutto a posto arriva l'email.

## 11. Decisioni di Stefano (25/11)

1. **Solo informativa**, niente consenso esplicito: avviso al primo accesso e opposizione in Impostazioni (B7, §8).
2. **Immagine dello schermo nelle segnalazioni: sì**, con anteprima prima dell'invio e invito a coprire i nomi (§8).
3. **Tutti gli account entrano nella beta**, anche chi si registra con Google senza invito (coorte `spontanei`, poi spostabile);
   nessuno resta fuori dalla misura salvo chi si oppone.
4. **Soglie confermate**: attivo = 3 giorni attivi su 14, fermo = 10 giorni senza uso, attivato = 3 sedute nella stessa settimana (§6).
