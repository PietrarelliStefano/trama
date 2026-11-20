# Stato del lavoro

Il punto della situazione per chi riprende il progetto (una nuova sessione di Claude o Stefano).
`CLAUDE.md` dice com'è fatto il repo, i documenti di progettazione perché; qui: a che punto siamo, cosa resta aperto,
errori da non ripetere. Aggiornato al **20 novembre 2026**: tienilo aggiornato alla fine di ogni blocco di lavoro.
L'ordine dei lavori di tutta la suite è in `docs/ROADMAP.md` (sezione «Roadmap» qui sotto per lo stato della fase in corso).

## Decisioni prese

| Data | Decisione |
|---|---|
| 18/11/2026 | Monorepo `mind` (pnpm workspaces) per la piattaforma web; MatchMind resta nel suo repo |
| 18/11/2026 | App della suite in React 18 + TypeScript + Vite; editor della lavagna come Web Component |
| 18/11/2026 | Interfaccia e documenti solo in italiano (stringhe in `it.ts`) |
| 18/11/2026 | Un'app unica con moduli sbloccati dai diritti (`entitlements`), pagine di presentazione per prodotto |
| 18/11/2026 | `board-core`: lo schema Zod (`schema.ts`) è la fonte unica; i tipi si ricavano con `z.infer` e un test di tipo li confronta con §4 |
| 18/11/2026 | Oggetti `strict`: un campo non previsto è un errore. Facoltativi con `exactOptional` (assente sì, `undefined` esplicito no) |
| 18/11/2026 | `sceneAt`: forma della `Scene` decisa in `scene.ts` (entità con `x`, `y`, `rotation`, `opacity`, `lift`, `trail`; annotazioni con ancore già risolte in metri e `layer` under/over; ordine di disegno già applicato) |
| 18/11/2026 | `sceneAt`, scelte di §5 non scritte nel documento: easing `inOut` = smoothstep (velocità 0 agli estremi); `via` è il punto di controllo della Bézier (la curva non ci passa); `reveal.at` è una frazione del **movimento** della fase, come `Motion.start` (nella fase 0 vale l'inizio); le annotazioni della fase i spariscono all'inizio della fase i+1; le regole del pallone valgono per il **primo** pallone tra le entità, gli altri sono entità normali |
| 18/11/2026 | Pallone col portatore: 0,6 m nella direzione del movimento; da fermo, direzione dell'ultimo movimento, poi `r`, poi +x. Nel primo 25% di un movimento la direzione ruota da quella precedente, così il pallone non scatta attorno al giocatore. Passaggio: partenza dai piedi del passatore a `start`, arrivo ai piedi del ricevitore a `end`, in linea retta a velocità costante; `lift` = 4s(1−s) se `lofted` |
| 18/11/2026 | Visibilità: un'entità citata in un `enter` resta nascosta fino a quella fase; altrimenti compare (dissolvenza) nella prima fase che le dà una posizione; dopo `exit` resta nascosta fino a un nuovo `enter`. Le ancore su entità nascoste continuano a seguirne la posizione |
| 18/11/2026 | `fromTrainMind` (§10): P → portiere della squadra nella cui metà si trova (TrainMind non dà squadra ai portieri); porte con `rotation` 0 sulla linea sinistra (bocca verso +x) e 180 su quella destra, convenzione che `board-render` deve rispettare; colori delle squadre presi da TrainMind; squadra N solo se ci sono jolly; spazio delimitato (`rett`) senza linee regolamentari; frecce come annotazioni a punti fissi |
| 18/11/2026 | `toTrainMind(doc, fase)` esiste per l'andata e ritorno e per le miniature, ma perde ciò che TrainMind non disegna (zone, linee, testi, paletti, scale, ostacoli, sagome; `marker` → cono; frecce `press`/`long` → corsa/passaggio) |
| 18/11/2026 | `board-render`: la scena diventa una **lista di forme in metri** (`buildDrawList`); SVG e Canvas2D traducono solo quella, così non possono divergere (criterio 6 garantito per costruzione; il test pixel arriva con l'export). Colori e proporzioni ripresi da `svgBoard` di TrainMind |
| 18/11/2026 | Frecce e linee si disegnano **sotto** le entità (come in TrainMind), testi e spotlight sopra. Portiere: disco scuro con anello nel colore di bordo della squadra (`secondary`) ed etichetta «P» di default. Tratteggi arrotondati a 0,1 m come in TrainMind |
| 18/11/2026 | `stillScene(doc, fase)` in `board-core`: la fase a movimento concluso con tutte le annotazioni visibili, per miniature, PDF ed esercizi di TrainMind (`sceneAt(doc, 0)` mostra le annotazioni ancora in dissolvenza) |
| 18/11/2026 | Operazioni di modifica in `board-core/ops.ts`, tutte pure (nuovo documento, input mai modificato). «+ Fase» crea una fase vuota che eredita le posizioni (equivale a duplicarle). Eliminare una fase ne toglie i movimenti (semantica dei fotogrammi chiave); eliminare la fase 0 sposta le sue posizioni nella nuova prima fase. Riordinare le fasi scrive prima le posizioni complete di ogni fase, così ognuna resta com'era |
| 18/11/2026 | Annulla/ripeti con `History`: istantanee dei documenti immutabili, una voce per azione, un trascinamento = una voce (`begin`/`update`/`end`), massimo 200 voci |
| 18/11/2026 | Moduli (§7.3) in `formations.ts`: squadra A nella propria metà verso +x, B ruotata di 180°; cambiare modulo sposta gli stessi giocatori (stesso numero di maglia = stesso id), così l'animazione non si perde |
| 18/11/2026 | `board-editor`: logica in `EditorController` (senza DOM, testata in Node), interfaccia in `<mind-board-editor>` (Web Component con shadow DOM, stringhe in `it.ts`). Variabili CSS interne con prefisso `--_`; l'ospite le personalizza con `--mbe-*` e l'attributo `theme="light|dark"` |
| 18/11/2026 | Editor: si modifica la fase a movimento concluso, con la fase precedente in trasparenza e le scie. «Passaggio» da giocatore a giocatore crea `ball: pass` e la freccia nella fase **successiva** (creata se manca) e ci si sposta lì. «Muovi lungo la freccia» porta il giocatore alla fine della freccia nella fase successiva (con `carry` se è una conduzione) |
| 18/11/2026 | Tocco (iPad): tocco = clic, trascinamento con un dito, due dita = zoom e spostamento (mai modifiche), tocco lungo 550 ms = menu Duplica/Elimina (e «Muovi lungo la freccia») |
| 18/11/2026 | Export (§8) in `board-export`: H.264 in MP4 se il browser lo codifica, altrimenti VP9 in WebM, altrimenti errore in italiano; fotogrammi con timestamp esatti, `floor(durata × fps) + 1` fotogrammi (durata = lavagna + al massimo 1 fotogramma). Fotogramma composto da titolo (facoltativo), lavagna e sottotitolo (§12: due righe, poi si riduce, poi «…») centrati in verticale; marchio in basso a destra |
| 18/11/2026 | ~~In 9:16 il campo non è ruotato~~: superata dalla decisione del 19/11 (campo ruotato) |
| 18/11/2026 | Persistenza: un solo contratto `BoardStore`; oggi l'archivio locale in IndexedDB (l'app funziona senza account), poi `SupabaseBoardStore` con la stessa interfaccia. L'id della riga è l'id del `BoardDoc`. Il documento si valida e si migra sia in lettura sia in scrittura |
| 18/11/2026 | Schema Supabase: solo il proprietario legge e scrive (RLS); l'utente scrive solo le colonne che l'app modifica (permessi per colonna): condivisione solo con `share_board`/`unshare_board`, `org_id` bloccato finché non esiste il nucleo comune. Vincoli: documento ≤ 512 KB, `doc.schema` = colonna `schema`, cartella dello stesso proprietario. Limiti dei piani (§9.3) rimandati agli `entitlements` |
| 19/11/2026 | Supabase: progetto `mind` (rif. `ixlkssjompsffngpelxg`, `eu-central-1`, Postgres 17). Migrazioni applicate con `pnpm db:push` (API di gestione, registrate in `supabase_migrations.schema_migrations` come la CLI). L'app usa la chiave **pubblicabile** da `.env.local` (fuori da git); la chiave segreta non si usa da nessuna parte |
| 19/11/2026 | Avvisi di sicurezza di Supabase accettati: `get_shared_board` eseguibile da anonimi e utenti, `share_board`/`unshare_board` dagli utenti (sono le API previste; controllano da sé proprietario e visibilità). Gli altri avvisi sono stati corretti (migrazione `20261119090000_harden_functions.sql`) |
| 20/11/2026 | Con gli account attivi l'app è **chiusa dietro l'accesso**: prima del login si vede solo la pagina della suite (marchio `MIND XI` con «XI» in ambra, payoff, «Continua con Google», in piccolo l'app Mind Board), niente archivio del browser. Senza variabili Supabase (sviluppo, e2e) l'app resta locale. Ritorno da Google con `?code=` ma senza sessione → messaggio generico (riprovare dal browser, poi controllare la configurazione). Cause viste: accesso partito in un altro browser o app (il verificatore PKCE resta lì), oppure chiave sbagliata in `VITE_SUPABASE_KEY` su Vercel (`POST /auth/v1/token` → 401 nei log di Supabase, 20/11). Diagnosi: log del progetto dalla Management API, `GET /v1/projects/<ref>/analytics/endpoints/logs` con SQL sulla tabella `logs` (niente `*`, stringhe tra apici singoli). Nell'interfaccia i nomi nuovi: «Mind Board», marchio dell'export «Fatto con Mind Board» |
| 20/11/2026 | Accesso **solo con Google** (decisione di Stefano, sostituisce email con link e codice): `signInWithOAuth` con flusso PKCE, così il ritorno porta `?code=` nella query e non si scontra con le rotte `#/…`; la rotta di partenza si salva in `sessionStorage` e si ripristina al ritorno, gli errori di ritorno (`?error_description=`) si mostrano in italiano. Registrazioni aperte: ogni account vede solo le sue lavagne (RLS). Il provider email resta acceso su Supabase solo per gli account di prova dei test d'integrazione (password), l'app non lo offre. Apple più avanti, con le app per iPad/iPhone |
| 19/11/2026 | Accesso senza password: email con link e codice di 6 cifre (`signInWithOtp` / `verifyOtp`). Con l'accesso l'archivio è l'account; senza, il browser. Dopo l'accesso le lavagne del browser si **spostano** nell'account (copia, poi cancellazione locale solo se la copia è riuscita) |
| 19/11/2026 | Sovrapposizioni: le frecce ancorate a un giocatore si fermano al bordo del disco (anche la punta); le etichette sopra/sotto si dispongono dopo tutti i dischi evitando dischi, pallone, altre etichette e punte delle frecce ancorate (proprio lato → opposto → destra → sinistra, poi carattere all'82% e al 68%, altrimenti il posto che copre meno); i collegamenti vanno da anello ad anello |
| 19/11/2026 | Pallone col portatore a **1,25 raggi del disco** dal centro (sostituisce gli 0,6 m del §5.3): sul campo intero 0,6 m copriva il numero. Il raggio (`discRadius`) è quello del disegno e cresce con il campo e con `playerSize`/`size` |
| 19/11/2026 | Applicando un modulo, i giocatori del nuovo modulo stanno ad almeno **2,5 raggi** dai giocatori dell'altra squadra già in campo (`CLEARANCE`); si sposta solo il modulo applicato |
| 19/11/2026 | `@mind/tokens` è l'unica fonte di colori, caratteri e forme (`docs/BRAND.md`): costanti TS da cui si genera `tokens.css` (`pnpm --filter @mind/tokens build:css`, un test verifica che il file sia aggiornato). Un test di guardia fallisce se compare un esadecimale o un `rgb(a)` scritto a mano in pacchetti e app (eccezioni: test, fixture, e2e, la palette di TrainMind in `trainmind.ts`) |
| 19/11/2026 | Squadre predefinite delle nuove lavagne nei colori del marchio: A `#2F6FDB`, B `#E4572E`, jolly `#F2C230`, con bordi più scuri (`DEFAULT_TEAMS`). Le lavagne già salvate tengono i loro colori |
| 19/11/2026 | Caratteri: Inter per l'interfaccia di editor, player e app; Barlow Condensed per intestazioni dei pannelli, nome dell'app, numeri ed etichette sul campo (stretto, entra nei dischi). Font da `@fontsource` in `@mind/tokens/fonts.css`, nessun CDN. Anello di focus da tastiera blu (`focus`), mai l'ambra |
| 19/11/2026 | Temi: l'app e la demo seguono chiaro/scuro del sistema (`data-theme` sulla radice); l'editor resta scuro (BRAND §5); il player segue la pagina che lo ospita |
| 18/11/2026 | Regole aggiunte oltre a §4: squadre A e B obbligatorie (N facoltativa); giocatori e portieri devono avere `team`; il passaggio a un ricevitore che esce nella stessa fase è un errore (§12); zona `rect`/`ellipse` = 2 punti, `polygon` ≥ 3, linea ≥ 2; più di 11 giocatori per squadra = avviso; durata della fase 0 ignorata con avviso |
| 19/11/2026 | Benchmark iTaktiki: ridisegno grafico dell'editor e struttura del sito in §16 della progettazione (disposizione presa da loro, identità Mind: niente rosso, accento ambra) |
| 19/11/2026 | Funzioni nuove nel modello con `board/2` (§16): etichette sopra/sotto, foto, dimensione e colore del giocatore, `connect` (linea aperta / zona chiusa), zone a strisce, tratteggio regolabile, ombra delle frecce, stili del prato e cornice stadio, Focus/Faro, disegno progressivo |
| 19/11/2026 | Piani rivisti (§9.3): gratuito con lavagne e fasi illimitate e video 1080p con marchio piccolo; il valore a pagamento è in Pro (4K, senza marchio, PDF/SVG, effetti, presentazione) e nei pacchetti |
| 19/11/2026 | Video 9:16 con il campo ruotato in verticale; accento del sito ambra `#E6AD46`; cornice «stadio» solo come opzione dell'export video, mai nell'editor né nel documento |
| 19/11/2026 | `board/2`: la migrazione da `board/1` cambia solo la versione (tutti i campi nuovi sono facoltativi); `surface: "grass"` resta, si aggiunge `checker`; `spotlight.style` assente = `focus` |
| 19/11/2026 | `connect`: l'ordine dei membri si ricalcola a ogni istante (`connectOrder`: linea aperta lungo l'asse principale del gruppo, zona chiusa per angolo attorno al baricentro); con meno di 2 membri in scena il collegamento non si disegna; eliminare un giocatore lo toglie dai collegamenti |
| 19/11/2026 | «Collega» su un gruppo che ha già un collegamento con gli stessi giocatori lo modifica (niente doppioni); «Nessuno» toglie i collegamenti dentro la selezione e riduce quelli che la toccano. Con «Applica a tutte le fasi» lo stesso collegamento (stesso id) va in tutte le fasi |
| 19/11/2026 | Disegno: etichetta sopra in pastiglia gialla `#F2C230` in maiuscolo, sotto in testo bordato, entrambe tagliate a 18 caratteri con «…»; numero e testi scelti per contrasto WCAG ≥ 4,5:1 (`readableOn`); il Focus si disegna sotto i giocatori (non copre le etichette), il Faro sopra con il resto scurito; selezione verde campo; scia continua |
| 19/11/2026 | Campo verticale: `buildDrawList(scene, { rotate: true })` ruota le linee del campo come forme e la scena prima del disegno, così testi ed etichette restano dritti e sopra/sotto il giocatore. Nel video: `rotatesFor` (rapporto ≥ 1,6, quindi solo 9:16), sovrascrivibile |
| 19/11/2026 | Cornice stadio: `DrawOptions.stadium`, solo dall'export (`FrameOptions.stadium`), anelli vettoriali grigio Lavagna nel margine allargato |
| 19/11/2026 | Editor (§16.1): campo a tutto schermo, pannelli scuri flottanti, accento ambra; il campo si adatta allo spazio libero tra i pannelli (`freeArea`) quando lo zoom è 1, con lo zoom usa tutta la tela. Strumenti a gruppi: un pulsante per gruppo con l'ultimo strumento usato, il gruppo si apre in un menu laterale; moduli in una griglia Casa/Ospiti con il disegno del modulo. Sotto i 900 px il pannello è un foglio che compare con una selezione o a mano |
| 19/11/2026 | Selezione (criterio 12): prima bordi e punti di tutte le annotazioni, poi l'interno delle zone; poligoni col ray casting |
| 19/11/2026 | Cartelli e banner del video (blocco B), dal montaggio di MatchMind: cartello iniziale 2,5 s (titolo della lavagna, squadre se hanno un nome, numero di fasi, stemma), cartello formazione 5 s per squadra (dalle posizioni della fase 0, modulo riconosciuto tra quelli di BoardMind con tolleranza 3 m, altrimenti per linee), banner numerato in basso (numero della fase come nell'editor, «Fase 0» = 00; titolo della lavagna, didascalia della fase; sostituisce la fascia del sottotitolo). In 16:9 le misure di MatchMind; in 1:1 il campo della formazione è orizzontale, in 4:5 e 9:16 verticale (si attacca in alto). Tema del club in `BoardSettings.brand`: colore (lo stemma scelto porta il suo colore dominante, poi modificabile), stemma salvato nella lavagna come PNG ≤ 256 px, «stemma nell'angolo del campo» = `watermark`. Colori troppo scuri schiariti mantenendo la tinta, sfondo quasi nero con una punta del colore del club. Tutto facoltativo, spento di default; il limite Pro arriverà con gli `entitlements` |
| 19/11/2026 | Marchio e design system v1 in `docs/BRAND.md`: Mind = solo la suite calcio; ambra = marca e azione principale in tutte le app (testo scuro sopra); verde campo = selezione; blu solo per il focus; avvisi arancio con icona; caratteri Barlow Condensed (titoli) + **Inter** (tutto il resto) |
| 20/11/2026 | **Nomi e payoff** (`docs/BRAND.md` §1): suite **Mind XI** («Undici in campo. Uno che pensa.»); app **Mind + funzione**: Mind Match («Quello che il campo non ti ha detto.»), Mind Train («Ogni seduta ha un perché.»), Mind Board («Se puoi pensarlo, puoi disegnarlo.»), Mind Squad («Un gruppo WhatsApp in meno.», ex ClubMind, modulo `squad`). «Club» è solo il piano per le società; piani Free, Pro, Coach, Club. Interfaccia, sito e store usano i nomi nuovi; cartelle e pacchetti del codice restano come sono. Da fare: ricerca marchi UIBM/EUIPO e domini `mindxi` prima di comprarli |
| 20/11/2026 | **Nuovo nome: Trama** (sostituisce Mind XI, `docs/BRAND.md` v2): suite **Trama** (esteso **Trama Football**, «La settimana, la lavagna, la partita. Una trama sola.»); app **Trama + funzione**: Trama Match, Trama Train, Trama Board, Trama Squad, con payoff nuovi orientati al cliente (due da pubblicare solo dopo averli misurati). Motivi: «Mind» nelle ricerche appartiene alla salute mentale e `mindxi.com` è già registrato. Domini scelti `tramafootball.com` + `.app` (liberi al 20/11), difensivi `tramacalcio.com/.app`; `.it`, social e marchio da verificare prima dell'acquisto. Codice invariato: repo `mind`, pacchetti `@mind/*`, `board-*` |
| 20/11/2026 | Nuovi documenti di progettazione: `docs/TRAIN_STAGIONE_E_GIOCATORI.md` (Train F1–F12 e piano Club), `docs/MATCH_TRAIN_COLLEGAMENTO.md` (dalla partita all'allenamento, tocca anche `matchmind`), `docs/ROADMAP.md` (fasi A–E della suite) |
| 20/11/2026 | **Linguaggio visivo «Regia»** (`docs/BRAND.md` §10), scelto tra tre direzioni disegnate nel canvas «Trama: direzioni visive»: barre tagliate in diagonale (nuovi token `cut` sm/md/lg, `--mind-cut-*`), pulsante principale ambra tagliato, riquadro di fase come nei video, campo in prospettiva solo per sito/social/accesso, Faro e Focus come linguaggio del marchio. Marchio: `TRAMA` in Barlow Condensed 800 corsivo su blocco ambra tagliato + `FOOTBALL` su barra scura (§6); il filetto è abbandonato. Barlow Condensed 800 corsivo aggiunto a `fonts.css`. Prima applicazione: pagina d'accesso di Trama Board |
| 20/11/2026 | «Regia» nell'editor e nell'app: titolo dell'editor come barra con filetto ambra e taglio, Riproduci tagliato, barra degli strumenti con l'angolo tagliato, testate dei pannelli a barra (Barlow Condensed 800), sottotitolo della fase come barra, striscia delle fasi come linea del tempo tagliata a sinistra con la fase corrente sottolineata in ambra, pannelli senza raggio (il foglio su iPad lo tiene in alto). App: pulsante principale tagliato, intestazione «Trama Board» a barra, schede delle lavagne dritte con titolo in Barlow, barra della lavagna con filetto. Favicon e marchi in tracciati (`packages/tokens/icons/trama-*.svg`, generati da Barlow Condensed, OFL). Design system rinominato «Trama» (token `cut`, `caption`, copertina nuova) |
| 20/11/2026 | Primi materiali del marchio nello stile «Regia», generati con AI e salvati nella cartella «Trama» dello spazio Artlist (fuori dal repo): due immagini 16:9 e due 9:16 del campo notturno in prospettiva con Faro, anello di Focus ambra e frecce tratteggiate (giocatore di spalle, maglia blu senza loghi), due video di 8 s in 1080p (16:9 per la testata del sito, 9:16 per reel e storie). Da usare come fondo: titoli e marchio si aggiungono sopra in montaggio, mai generati dentro l'immagine |
| 20/11/2026 | **Nucleo** (`TRAINMIND_SCORPORO.md` §5, migrazione `20261120120000_core.sql`, pacchetto `@mind/core-data`). Scelte oltre il documento: `members` ha un `id` proprio (una chiave primaria non può contenere `team_id` nullo; unicità su organizzazione, utente, squadra con `NULLS NOT DISTINCT`); la funzione dello staff di F11 (`staff_function`) c'è da subito; i genitori si collegano ai figli in `player_guardians`; le organizzazioni nascono solo da `create_org` / `ensure_personal_org`, che rendono proprietario chi chiama; un proprietario vale per tutta l'organizzazione; resta sempre almeno un proprietario (tranne quando si elimina l'organizzazione o l'account del proprietario: diritto alla cancellazione); squadre, giocatori ed eventi non cambiano contenitore; presenze solo tra giocatore ed evento della stessa squadra. Permessi: staff della squadra (owner, coach, staff) legge e scrive rosa, calendario, presenze e disponibilità; `viewer` legge; giocatore e genitore vedono solo i propri dati e il calendario della squadra; i coach di squadra gestiscono i membri non proprietari della loro squadra; nuove squadre solo da proprietari e coach di tutta la società. La regola «scrivibile se l'organizzazione ha almeno un modulo attivo» (§12.4) arriva con gli `entitlements` (fase B). Disponibilità per giornate (`matches`): dura fino all'n-esima partita della squadra dalla data d'inizio (`statusOn`) |
| 20/11/2026 | **Logica pura di Train, prima parte** (`@mind/method`, da `core.js` di TrainMind classic): giorni MD, giorni di allenamento per numero di sedute, sedute e settimane tipo con attivazione e partita finale, adattamento delle durate, carico sRPE planned/real e monotonia di Foster, settimana ISO. API in inglese; giorni 0 = lunedì come in TrainMind (`fromIsoWeekday` converte `teams.match_weekday`); niente modifiche sul posto. Stessi risultati di TrainMind su `packages/method/fixtures/classic-golden.json` (generato dal codice originale con `pnpm fixtures:method <repo TrainMind>`), con **una differenza voluta**: TrainMind perde il defaticamento finale delle sedute di recupero (MD+1) perché `templateSession` ignora il risultato di `ensureFinalGame`; qui resta, dopo la partita |
| 20/11/2026 | **Logica pura di Train, seconda parte** (`@mind/lineup`, da `app.js` di TrainMind classic, dove era intrecciata con lo stato globale `S`): fabbisogno dei sistemi di gioco e posti della formazione, duttilità dei giocatori per categoria di ruolo, copertura di un sistema, costo di equilibrio e ottimizzazione delle squadre (ruoli, mancini, sistemi della seduta), squadre di seduta con sottogruppi A/B e portieri a turno, formazione proposta, titolari contro riserve alla vigilia, numeri di un esercizio dal testo, percentuale di presenze. Funzioni pure con rosa, presenze e sistemi come argomenti; il caso (12 partenze casuali di `optimize`) arriva da un generatore passato dall'esterno (`mulberry32`), così anteprime e test si ripetono uguali. Stessi risultati di TrainMind su `packages/lineup/fixtures/classic-golden.json`, generato eseguendo le funzioni originali con lo stesso generatore (`pnpm fixtures:lineup <repo TrainMind>`), su una rosa anonima di 23 giocatori. Ruoli `GK/DEF/MID/FWD` e piede `right/left/both` al posto di POR/DIF/CEN/ATT e destro/sinistro/ambidestro; le posizioni restano i nomi di TrainMind (`POSITION_CATEGORIES`) |
| 20/11/2026 | **Un'unica app per la suite** (decisione di Stefano: «il progetto prevede un'unica suite»): `apps/boardmind` diventa l'app di Trama, stesso progetto Vercel e stesso accesso Google; il nome della cartella resta finché non servirà cambiarlo. Barra della suite con le sezioni (Lavagne, Squadra); percorsi `#/`, `#/b/<id>`, `#/squadra`, `#/squadra/calendario`. Squadra: spazio personale creato al primo accesso (`ensure_personal_org`), creazione della squadra, squadra attiva ricordata sul dispositivo, rosa (ruolo principale e alternativo, piede, solo l'anno di nascita), calendario (allenamenti e partite con avversario, casa/trasferta, competizione) e presenze con RPE e minuti. Il ruolo del giocatore nasce dalla posizione principale (`roleOf` di `@mind/lineup`; posizioni generiche Portiere/Difensore/Centrocampista/Attaccante per chi non ne ha una precisa). Senza account (sviluppo, e2e) il nucleo è `MemoryCoreData` di `@mind/core-data`, stessa interfaccia (`CoreApi`) e stesse regole, nulla salvato |
| 20/11/2026 | **Architettura di riferimento** (`docs/ARCHITETTURA.md`, lavagna https://claude.ai/artifact/FCHRskuNixqpe3TRfvozL2), dopo l'analisi di `mind` e `matchmind`: due repo legati solo da contratti versionati (`@mind/contracts`, `@mind/tokens`, oggi copiati in `matchmind/vendor/trama/` da `pnpm sync:matchmind`); un'app web unica (oggi `apps/boardmind`, nome della cartella da cambiare solo se servirà) con moduli Board, Train, Squad, Club e area giocatore; `apps/site` per sito e lavagne condivise; funzioni server su Vercel, job del database con `pg_cron`; un solo progetto Supabase finché l'utilizzatore è uno (Stefano), il resto alla vendita; Match parla con Trama solo via RPC, il collegamento sta nel motore Python con accesso PKCE su `127.0.0.1` e token nel Portachiavi; moduli dei diritti `board`, `train`, `squad`, `match` («Club» è un piano). Prima di vendere Match: licenze dei modelli (oggi AGPL), fonti dati con licenza commerciale, chiave AI dal server, `.app` autonoma firmata |
| 20/11/2026 | **Piani e area billing** (blocco 2, `TRAINMIND_SCORPORO.md` §12, `ARCHITETTURA.md` A13): `packages/plans` con il catalogo (`catalog.ts`: moduli `board`, `train`, `squad`, `match`; livelli `free`, `pro`, `club`; oggi solo il piano gratuito, che concede `board: free` con i limiti di BOARDMIND §9.3; nessun prodotto in vendita), controlli di coerenza (`catalogProblems`) e `pnpm plans:sync`, che scrive una nuova migrazione `<ora UTC>_plan_catalog.sql` solo se il catalogo è cambiato (testo ordinato e stabile, `catalog-hash` nell'intestazione; un test fallisce se l'ultima migrazione generata non coincide con `catalog.ts`). Migrazione `20261120130500_billing.sql`: `subscriptions`, `entitlements`, `plan_limits`, `trials_used`, `webhook_events`, più `plan_free_grants` e `plan_products` (diritti gratuiti e diritti dei prodotti, scritti anch'essi solo dalla migrazione generata: il catalogo non si ricopia a mano). Funzioni `has_module`, `limit_of`, `refresh_entitlements` nello schema `private` (non esposto dall'API, come le altre funzioni di supporto); `my_entitlements(org?)` pubblica, con stato attivo e limiti del livello. Regole di `refresh_entitlements`: per modulo vince il diritto ancora valido di livello più alto; `past_due` = `grace` per 7 giorni dalla fine del periodo; abbonamenti finiti = riga `expired` (dati in sola lettura); i diritti `manual` non si toccano; idempotente (non riscrive righe uguali); niente per un'organizzazione che si sta eliminando. Ogni nuova organizzazione riceve i diritti gratuiti da un trigger; ogni cambio di `subscriptions` ricalcola. Nessuno scrive diritti, abbonamenti o catalogo dall'API; `subscriptions` le vedono solo i proprietari, `webhook_events` nessuno. 27 controlli in `supabase/tests/entitlements_rls.sql`. Applicate al progetto Supabase il 20/11, dopo la copia dei dati e la prova sul ripristino (blocco 1) |
| 20/11/2026 | **Copia dei dati prima delle migrazioni** (blocco 1, `ARCHITETTURA.md` A8): `pnpm db:dump [cartella]` legge dal progetto Supabase (Management API) tutte le tabelle di `public`, gli id degli account a cui rimandano (mai email o nomi) e l'elenco delle migrazioni applicate; scrive un JSON compresso e cifrato (AES-256-GCM, chiave da `TRAMA_BACKUP_PASSPHRASE` con scrypt) in `~/TramaBackup`, e rifiuta di scrivere dentro il repo. `pnpm db:restore-check <copia>` la ripristina in un Postgres locale usa e getta: migrazioni della copia, dati (trigger e chiavi esterne spenti durante il caricamento), conteggio delle righe, poi le migrazioni non ancora applicate al progetto, così un `db:push` si prova sui dati veri prima di toccare il database vero. Frase sbagliata o file alterato: la copia viene rifiutata. `gh` funziona già nelle sessioni cloud (PR aperte e unite da qui). Prima copia il 20/11 (1 lavagna, 1 account, nessuna squadra), ripristinata e controllata; poi applicate al progetto le migrazioni di billing e del catalogo. La copia di quella sessione era temporanea: quella da conservare si fa sul Mac |
| 20/11/2026 | **Moduli e diritti nell'app unica** (blocco 3, `ARCHITETTURA.md` A3, `TRAINMIND_SCORPORO.md` §12.6): moduli in `apps/boardmind/src/modules/<modulo>` (`board`: lavagne ed editor; `train`: «Settimana», pagina d'attesa fino al blocco 5; `squad`: «Partite», pagina d'attesa fino alla fase C), elencati in `modules/registry.ts` e caricati a richiesta (`React.lazy`: un pezzo di codice per modulo). I diritti si leggono con `my_entitlements` (`CoreApi.myEntitlements`, anche in `MemoryCoreData` dal catalogo di `@mind/plans`) in `rights.tsx`: `RightsProvider`, `useEntitlement`, `useLimit`, `useCoreActive`. Nella barra un modulo compare se l'organizzazione ha (o ha avuto) un diritto su di esso, segnato «sola lettura» se scaduto; Squadra (nucleo) compare con almeno un modulo attivo. L'indirizzo diretto di un modulo senza diritto mostra «Sezione non attiva». Senza account, solo per sviluppo e test, `localStorage["trama.memory.grants"]` finge altri diritti; con l'account decide sempre il database |
| 20/11/2026 | **Import del backup di TrainMind classic** (blocco 4, `TRAINMIND_SCORPORO.md` §8): `planImport` (puro, in `@mind/core-data`) legge il file «Scarica un backup» (`{ app: "TrainMind", collections }`) e prepara squadra (nome, categoria, giorno partita; stagione dalla data del backup), rosa (nome e cognome dal campo unico «Nome Cognome», anno di nascita, ruolo principale e alternativo, ruolo generico se manca la posizione, piede), disponibilità (infortunato, squalificato, assente, acciaccato → dubbio, fino alla data di rientro), partite (con risultato), sedute delle settimane come allenamenti (ora da `orari` della squadra), presenze delle sedute che TrainMind conta (fatte e con presenze: presente/assente per ogni giocatore, RPE della seduta su chi c'era), minuti e RPE della partita dal feedback (la partita della settimana viene creata se manca dall'elenco). Non importa: contenuto delle sedute ed esercizi (blocco 5), note libere dei giocatori (possono contenere dati sulla salute), chat. `applyImport` scrive con i diritti dell'utente in una squadra nuova (eventi con `source = 'trainmind'`: reimportare non duplica); `readImported` rilegge dal nucleo; `compareImport` confronta presenze per giocatore (come `attendance` di TrainMind) e carico reale per settimana (`dailyLoads` di `@mind/method`) e segna le righe diverse, con il motivo negli avvisi (sedute con RPE senza presenze, RPE della partita senza minuti). Nell'app: Squadra › «Importa da TrainMind classic», con riepilogo prima e confronto dopo |
| 20/11/2026 | **Settimana di Train** (blocco 5, `TRAINMIND_SCORPORO.md` §4): tabella `sessions` (`20261120160000_train_sessions.sql`), una riga per allenamento del calendario (`event_id` chiave, cancellata con l'evento): giorno MD, RPE previsto, obiettivo e documento della seduta versionato (`session/1`: `{ schema, items: Exercise[], notes? }`, `sessionDoc`/`readSessionDoc` in `@mind/method`; vincolo che rifiuta documenti senza `schema`, massimo 512 KB). Solo su eventi `training` (trigger). Lettura: tutto lo staff della squadra (anche viewer), mai i giocatori; scrittura: owner/coach/staff **e** `train` attivo (`private.has_module`), quindi a diritto scaduto sola lettura. 9 controlli in `supabase/tests/zz_train_sessions.sql`. `@mind/method/week.ts`: `weekMdLabels` (MD dalla partita della settimana, altrimenti dal giorno partita della squadra), `weekLoads` (previsto = RPE previsto × minuti, reale = media RPE di chi c'era × minuti, settimana con monotonia e strain), `weekChange`. Nell'app (`modules/train/`): settimana da lunedì a domenica con giorni MD, partite e sedute, «Settimana tipo» (`templateWeek` sui giorni scelti, salta i giorni che hanno già una seduta), «+ Aggiungi seduta» per giorno libero (`templateSession`), pannello della seduta (RPE previsto modificabile, esercizi, elimina), grafico del carico previsto/reale con monotonia, strain e variazione sulla settimana prima. Presenze e RPE restano nel calendario della Squadra. La prontezza aspetta il benessere (F3). Rimandati al blocco 6: modifica degli esercizi con la lavagna, squadre della seduta (`proposeSessionTeams`), stampa |
| 20/11/2026 | **Benessere e prontezza inseriti dal mister** (blocco 5b, F3 prima parte, decisione di Stefano: «i commenti sullo stato di salute possono essere messi a mano dal mister»). `20261120170000_train_wellness.sql`: `consents` (registro: mai cancellato, solo revocato; `granted_as` `player`, `guardian` o `staff` = consenso scritto raccolto su carta e registrato dallo staff, con chi e quando) e `wellness` (Hooper 1–7, `hooper` calcolato, `note` ≤ 300 caratteri, `source` `player`/`staff`, mai giorni futuri, il giocatore solo oggi o ieri). Visibile a owner, coach e staff con funzione allenatore, vice o preparatore atletico, **solo con consenso attivo** (`private.sees_wellness`, `private.has_consent`); revocato = lo staff non vede più; l'analista mai. Scrittura dello staff solo con `train` attivo. Conservazione 12 mesi: `private.purge_wellness`, ogni notte con `pg_cron` dove c'è. 20 controlli in `supabase/tests/zz_train_wellness.sql`. Prontezza (§5.2) in `@mind/method/readiness.ts` (`readiness`, `loadRatio`, soglie in `READINESS_V1`), calcolata nell'app dai dati letti con i diritti dello staff: la RPC `readiness` arriva con gli account dei giocatori (fase C), con il test di confronto. Nell'app: pannello «Prontezza di oggi» nella Settimana (semaforo con motivi, carico 7 giorni sul riferimento, «Registra consenso», «Benessere» con giorno, quattro voci e nota) |
| 20/11/2026 | **Seduta con lavagna, libreria e stampa** (blocco 6). Libreria esercizi della società: `drills` (`20261120180000_drills.sql`: testi, fase, minuti, disegno `board/n`, `version` che cresce a ogni modifica; letta dallo staff dell'organizzazione, scritta da owner/coach/staff con `board` attivo, quindi anche col piano gratuito; 7 controlli in `supabase/tests/zz_train_drills.sql`). Documento `session/1` completato prima di avere dati veri (nessuna seduta salvata in produzione): ogni esercizio può avere `board` (disegno di Trama Board, vince su `schema` di TrainMind), `drillId` e `drillVersion` (copia + riferimento, `TRAINMIND_SCORPORO.md` §6); la seduta può avere `teams` (`proposeSessionTeams`). Da qui in poi il formato cambia solo con `session/2` e migrazione. Nell'app (`modules/train/SessionPanel.tsx`, `exercises.ts`, `PrintSession.tsx`): obiettivo, RPE previsto, esercizi con anteprima del disegno, ordine, modifica dei testi, disegno con l'editor di Trama Board, «Salva/Aggiorna in libreria», avviso «aggiornato in libreria» con «Riprendi la nuova versione», libreria con ricerca e fase (esercizi della società + i 39 base di TrainMind, con i disegni automatici di TrainMind dal fixture `@mind/board-core/fixtures/trainmind-base-drills.json`, riconosciuti anche per nome nelle sedute tipo), note, squadre proposte tra i presenti (altrimenti i disponibili), pagina di stampa A4 `#/settimana/stampa/<evento>` senza benessere né carichi. Errore evitato: il `close` di un `<dialog>` dentro un altro arriva anche al padre in React (controllare `target === currentTarget`) |

## Stato

| Fase | Contenuto | Stato |
|---|---|---|
| Base | Monorepo, TypeScript strict, Vitest, ESLint, Prettier, CI | ✅ |
| BoardMind 0a | `board-core`: modello, validazione, limiti, migrazioni, `createBoard` | ✅ |
| BoardMind 0b | `board-core`: linea del tempo, interpolazione, pallone, annotazioni, `sceneAt` | ✅ |
| BoardMind 0c | `fromTrainMind` / `toTrainMind`, andata e ritorno su tutta `BASE_DRILLS` | ✅ |
| BoardMind 1 | `board-render` (SVG + Canvas2D), confronto visivo con `svgBoard`, `apps/board-demo` | ✅ |
| BoardMind 2a | `board-core`: operazioni di modifica, annulla/ripeti, moduli | ✅ |
| BoardMind 2b | `board-editor` (Web Component: strumenti, fasi, play, annulla, tocco) + scheda «Modifica» nella demo | ✅ |
| BoardMind 3a | `board-export`: MP4/WebM, PNG, SVG, JSON; criteri 5 e 6 verificati in Chromium | ✅ |
| BoardMind 2c | `board/2`, disegno dei nuovi elementi, 9:16 verticale, cornice stadio, ridisegno dell'editor (§16), criteri 12–15 | ✅ |
| BoardMind 3b | Schema Supabase con RLS (testato su Postgres locale), `board-store` (archivio locale IndexedDB), `<mind-board-player>`, app `apps/boardmind` (lavagne, cartelle, modelli, editor, riproduzione, export, salvataggio automatico) | ✅ (PR #9) |
| BoardMind 3c | Account e cloud: progetto Supabase `mind` (Francoforte) con le migrazioni applicate, `SupabaseBoardStore`, accesso con Google, spostamento delle lavagne del dispositivo nell'account, app online su Vercel | ✅ login vero provato il 20/11; ⏳ test d'integrazione con account di prova |
| BoardMind 4 | link condiviso (`web-player`), PDF, piani e pagamenti | da fare |

## Roadmap

Fase in corso: **A — Fondamenta** (`docs/ROADMAP.md` §2). Stato al 20/11/2026, ricavato dal codice:

| Voce della fase A | Stato |
|---|---|
| Trama Board fasi 0–3 (motore, rendering, editor, export, account) | ✅ blocchi 0a–3c: app online su Vercel con accesso Google, login vero provato da Stefano il 20/11. Restano per l'uscita della voce: una lavagna esportata in 9:16 pubblicata sui social; test d'integrazione con due account di prova (Prossimi passi 1) |
| Nucleo: orgs, squadre, membri, rosa, calendario, presenze, RLS (`TRAINMIND_SCORPORO.md` §5) | 🟡 in corso: schema e RLS (`20261120120000_core.sql`, 40 controlli in `supabase/tests/core_rls.sql`, uscita «test RLS verdi» raggiunta in locale), pacchetto `@mind/core-data` (tipi, controlli in italiano, accesso Supabase, disponibilità per giorno). Migrazioni applicate al progetto Supabase il 20/11. Restano: inviti per email (oggi un membro si aggiunge solo conoscendo il suo id utente), import iCal, collegamento `boards.org_id` |
| Logica pura di Train (`method`, `lineup`) estratta con test | ✅ codice: `@mind/method` (tutto `core.js`) e `@mind/lineup` (squadre, formazione, titolari, numeri degli esercizi, presenze da `app.js`), stessi risultati di TrainMind classic sui casi d'oro. Il confronto sul backup Cosov anonimizzato (uscita della voce) si fa con lo script di migrazione dell'app unica |
| App unica con Board e Train sul nucleo, migrazione Cosov | 🟡 in corso: app unica con barra della suite, squadra, rosa, calendario e presenze sul nucleo (online dopo il merge). Settimana, prontezza, seduta con lavagna, libreria, squadre e stampa fatte (blocchi 5, 5b, 6). Import del backup fatto (blocco 4). Restano: contenuto delle sedute ed esercizi personali di TrainMind nell'import, prova della Cosov sulla settimana vera |
| Rinomina visibile in Trama (stringhe, titoli, marchio nel video) | ✅ 20/11: `apps/boardmind` (titolo, `it.ts`, pagina d'accesso con il marchio TRAMA FOOTBALL e il payoff della suite), demo, marchio del video «Fatto con Trama Board»; test `packages/tokens/src/brand-names.test.ts` che fallisce se nei testi visibili (`it.ts`, `index.html`) tornano Mind, BoardMind, MatchMind, ClubMind (TrainMind resta: è l'app da cui si importa). Restano fuori: dominio Vercel `mind-gilt.vercel.app`, icona dell'app (ancora quella di BoardMind), sito |

**Prossimo blocco:** **import completo da TrainMind classic** (contenuto delle sedute ed esercizi personali nella libreria), poi blocco 7 (regia in `board-export`/`board-player`), poi fase B senza pagamenti: Train F1 (stagione, cicli, principi), F2 (etichette e suggerimenti), F10, F7, F6; Trama Squad base.

## Prossimi passi

**Coda dei blocchi (dal 20/11/2026, `docs/ARCHITETTURA.md` §6).** Prima di iniziarne uno scrivi qui sotto «in corso: blocco N, data»; a blocco chiuso spostalo nelle decisioni.
1. ~~`gh` autenticato nelle sessioni cloud; `pnpm db:dump` per la copia dei dati prima delle migrazioni~~ **fatto** il 20/11 (vedi Decisioni). Prima di ogni `db:push`: `db:dump`, poi `db:restore-check` sulla copia.
2. ~~`packages/plans` + area billing (senza MoR) + `my_entitlements`~~ **fatto** il 20/11 (vedi Decisioni), migrazioni applicate al progetto il 20/11 dopo la copia.
3. ~~Moduli e diritti nell'app unica~~ **fatto** il 20/11 (vedi Decisioni).
4. Import del backup Cosov nel nucleo, confronto con TrainMind classic: **codice fatto** il 20/11 (vedi Decisioni), provato su un backup inventato. Prova sul **backup reale** della Cosov il 20/11, importato in memoria: 24 giocatori, 33 partite, 6 allenamenti, 72 presenze; presenze per giocatore e carichi delle 2 settimane (a zero: RPE reale non registrato) **uguali a TrainMind**. Manca solo l'importazione di Stefano dall'app (bloccata fino alla correzione della policy di `teams` e del limite dei ruoli, vedi Errori da non ripetere). Il file reale resta fuori dal repo.
5. ~~Train: settimana (calendario MD, carichi, prontezza)~~ **fatto** il 20/11 (vedi Decisioni); prontezza col benessere inserito dal mister (blocco 5b). L'organizzazione di Stefano ha tutti i moduli a livello `club` (diritti `manual`, 20/11).
6. ~~Train: seduta con lavagna e stampa per il campo~~ **fatto** il 20/11 (vedi Decisioni). Uscita da confermare in campo con la Cosov.
7. Regia in `board-export` e `board-player`.
8. `pnpm sync:matchmind`: token e contratti copiati in `matchmind/vendor/trama/` (nessun passo indietro su Trama Match: solo aggiunte).
9. (in parallelo, `matchmind`) verifica delle licenze di modelli e fonti dati.

**Blocchi in coda:**

**A. `@mind/tokens` e allineamento di BoardMind al design system: fatto** (PR «Token del design system»), tranne la **pubblicazione su GitHub Packages** per MatchMind, che resta da decidere con Stefano (serve un token con permesso sui pacchetti). Icona di BoardMind scelta da Stefano il 19/11: lavagnetta da bordocampo con pinza, metà campo accennata e freccia curva che parte dal pallone ambra (`packages/tokens/icons/boardmind-icon.svg`, versione `-mono` con `currentColor`). Testo originale del blocco:

**A. `@mind/tokens` e allineamento di BoardMind al design system** (`docs/BRAND.md`):
- anche `apps/boardmind` (blocco 3b) usa ancora il blu come colore delle azioni e i caratteri di sistema: va portata ad ambra con testo scuro, verde campo per selezione e «salvata», Inter;
- pacchetto `packages/tokens`: `tokens.css` (variabili per ruolo, temi scuro e chiaro con `[data-theme]`), `tokens.ts` (stessi valori come costanti, per canvas ed export), font Inter e Barlow Condensed da `@fontsource` (niente CDN), icone delle app in SVG (copiate da `brand/` di TrainMind);
- `board-editor`, `board-render`, `board-export` e la demo usano i token: niente colori scritti a mano fuori da `tokens` (un test cerca esadecimali nei sorgenti, con un elenco di eccezioni per i colori del campo);
- editor e cartelli passano a Inter; le intestazioni dei pannelli restano Barlow Condensed;
- pubblicazione di `@mind/tokens` su GitHub Packages (privato) per MatchMind.

**B. Cartelli, banner e tema presi da MatchMind: fatto** (PR «Cartelli, banner e tema del club»), tranne gli effetti di luce per Focus e Faro, che restano da fare (punto 3 qui sotto). Testo originale del blocco:

**B. Cartelli, banner e tema presi da MatchMind** (serve il repo MatchMind nella sessione) (`app/src/editor/` nel repo MatchMind: `graphics.ts` `drawTitleCard`, `drawLineupCard`, `drawBanner`; `lineupCard.ts`; `theme.ts` con `dominantColor`):
- in `board-export`: cartello iniziale (titolo, stemma o marchio), cartello formazione dai moduli di BoardMind, banner numerato per fase, tema del club (logo, colori, colore ricavato dallo stemma) come `BoardSettings.brand` già previsto (§4.4, Pro);
- portare la logica e il disegno, non il codice com'è: MatchMind disegna in pixel del fotogramma, qui si disegna nel fotogramma dell'export; stessi caratteri e colori di `docs/BRAND.md`;
- effetti di luce di MatchMind (faretto 3D, anello che ruota) come riferimento per migliorare Focus e Faro (§16.2).

**Sovrapposizioni (segnalate da Stefano il 19/11): fatte**, vedi le decisioni del 19/11 e `packages/board-render/src/overlap.test.ts`. Resta fuori di proposito: le frecce a **punti fissi** che finiscono sul centro di un giocatore (es. importate da TrainMind) non si accorciano; le linee delle frecce possono attraversare le etichette di altri giocatori (le etichette restano sopra). Testo originale della richiesta:

**Sovrapposizioni (richiesta del 19/11).** Frecce, nomi, pallini e anelli non devono coprirsi. Da fare in `board-render` (`draw.ts`), con test:
- **Frecce verso un giocatore:** oggi la punta finisce al centro del disco e resta nascosta sotto (le frecce stanno sotto le entità). Quando `to` (o `from`) è ancorato a un'entità, accorciare la freccia al bordo del disco (raggio × `size` + un margine), così la punta si vede sempre; idem per l'inizio.
- **Etichette sopra/sotto:** non devono stare sopra un altro disco, un'altra etichetta o il numero. Posizione con evitamento collisioni: sopra → sotto → lati, poi carattere più piccolo; calcolate in coordinate dello schermo (dopo l'eventuale rotazione 9:16).
- **Collegamenti e Focus:** la linea del collegamento parte e arriva al bordo dei dischi, non al centro; gli anelli non coprono numeri ed etichette.
- **Giocatori quasi sovrapposti:** due moduli contrapposti possono mettere due giocatori quasi nello stesso punto (es. 11 blu e 7 rosso nel 4-3-3 contro 4-4-2). Applicando un modulo, allontanare di almeno 2 raggi i dischi troppo vicini dell'altra squadra (o il nuovo modulo).
- **Pallone e testi:** il pallone resta leggibile sopra frecce e collegamenti.
- **Test:** su tutte le lavagne della demo e sulla libreria TrainMind convertita, nessuna etichetta interseca un disco o un'altra etichetta, e ogni punta di freccia verso un giocatore è fuori dal suo disco. Il criterio 7 (confronto con `svgBoard`) deve continuare a passare.

0. Blocco 2c **fatto** (vedi Stato). Restano: disegno della **foto** del giocatore (il campo `photo` c'è, serve lo spazio per i file: arriva con l'app e Supabase, 3b), **ritrazione** delle frecce «disegnate» all'uscita della fase (oggi si disegnano all'ingresso e spariscono), animazione pulsante del Focus.
1. Account e cloud, cosa manca (serve Stefano):
   - **Google**: in Google Cloud Console un ID client OAuth «Applicazione web» con URI di reindirizzamento `https://ixlkssjompsffngpelxg.supabase.co/auth/v1/callback`; ID e chiave segreta in Supabase → Authentication → Providers → Google (mai in chat né nel repo).
   - **App online: fatto** (20/11): Vercel, progetto collegato al repo, Root Directory `apps/boardmind`, variabili `VITE_SUPABASE_URL` e `VITE_SUPABASE_KEY` (chiave publishable). Indirizzo `https://mind-gilt.vercel.app`, impostato su Supabase come Site URL e tra gli URL di ritorno (con `http://localhost:5173/**` e `http://localhost:4173/**`). Ogni merge su `main` pubblica; le anteprime delle PR hanno indirizzi diversi e per il login andranno aggiunte agli URL di ritorno.
   - **Test con login vero** (`supabase.integration.test.ts`): due account di prova creati a mano (Authentication → Users → Add user, conferma automatica) e passati come `SUPABASE_TEST_USER_A/B`. La parte anonima è già verificata sul progetto.
   - Dopo: miniature in Storage invece che dal documento, pagina `web-player` per i link (`get_shared_board`).
2. PDF A4 (svg2pdf.js + jsPDF, v0.2) ed export in un worker (oggi gira nel thread principale, ~3 s per 12 s di video a 1080p30 in Chromium headless).
3. Editor, da completare: modelli di spazi per esercitazioni (§7.3, rondo, partita a tema, possesso con jolly), trascinamento del punto `via` delle curve, riordino delle fasi col trascinamento nella striscia.
3. Font della suite (Barlow Condensed, Source Sans 3) inclusi nel pacchetto `tokens`, insieme ai colori oggi in `board-render/src/style.ts`.
3. Sottotitolo dentro il fotogramma (§12: due righe, poi si riduce) quando arriva l'export: oggi la didascalia la mostra l'app sotto la tela.

## Com'è fatto `plans` (piani e diritti, 20/11)

| Dove | Contenuto |
|---|---|
| `packages/plans/src/catalog.ts` | `MODULES`, `TIERS`, `FREE_GRANTS`, `PRODUCTS`, `LIMITS`: unica fonte di piani e limiti |
| `packages/plans/src/check.ts` | `catalogProblems`: moduli e livelli noti, niente doppioni, limiti per ogni livello concesso, stesse chiavi in tutti i livelli di un modulo |
| `packages/plans/src/sql.ts` | `catalogSql`, `catalogMigration`, `bodyOf`: la migrazione generata |
| `packages/plans/scripts/sync.ts` | `pnpm plans:sync` |
| `packages/plans/src/rights.ts` | `tierRank`, `isUnlimited`, `withinLimit` per app e funzioni server |
| `supabase/migrations/20261120130500_billing.sql` | tabelle dell'area billing, funzioni in `private`, `my_entitlements`, trigger |
| `supabase/migrations/*_plan_catalog.sql` | generate da `plans:sync`, non modificare a mano |
| `supabase/tests/entitlements_rls.sql` | 27 controlli: diritti iniziali, permessi, ricalcolo con abbonamenti di prova |

## Com'è fatto `lineup` (squadre e formazione, 20/11)

| File | Contenuto |
|---|---|
| `src/positions.ts` | `POSITION_CATEGORIES`, `categoriesOf`, `needsOf`, `slotsOf`, `coverage` |
| `src/teams.ts` | `balanceCost`, `optimize`, `sessionSystems`, `proposeSessionTeams`, `proposeFormation`, `isMatchEve`, `proposeStarters` |
| `src/counts.ts` | `parseTeams`, `expectedCounts`, `attendanceRate` |
| `src/random.ts` | `mulberry32`: generatore con seme, da passare a `optimize` e alle proposte |
| `fixtures/classic-golden.json` | risultati delle funzioni originali di TrainMind (`pnpm fixtures:lineup <repo TrainMind>`), confrontati da `src/classic.test.ts` |

## Com'è fatto `method` (logica di Train, 20/11)

| File | Contenuto |
|---|---|
| `src/md.ts` | `mdLabel`, `normMd`, `MD_INFO`, `daysForSlots`, `fromIsoWeekday`, `isoWeek`, `mondayOf`, `addDays` |
| `src/session.ts` | `BASE_DRILLS` (39 esercizi), `TEMPLATES`, `drillCopy`, `fitDurations`, `warmUp`, `finalGame`, `ensureFinalGame`, `templateSession`, `templateWeek` |
| `src/load.ts` | `dailyLoads` (planned/real), `monotony`, `weekSummary` (carico, monotonia, strain) |
| `src/data/classic.json` | esercizi di base, sedute tipo, attivazioni, informazioni dei giorni MD estratti da TrainMind (`pnpm fixtures:method <repo TrainMind>`, non modificare a mano) |
| `fixtures/classic-golden.json` | ingressi e risultati delle funzioni originali di TrainMind, confrontati da `src/classic.test.ts` |

## Com'è fatto il nucleo (`core-data`, 20/11)

| Dove | Contenuto |
|---|---|
| `supabase/migrations/20261120130000_core_private_helpers.sql` | le funzioni delle policy passano nello schema `private` (non esposto dall'API): segnalazione dell'analisi di sicurezza di Supabase. Le nuove funzioni di supporto delle policy vanno lì |
| `supabase/migrations/20261120120000_core.sql` | tabelle `orgs`, `teams`, `members`, `players`, `player_guardians`, `events`, `attendance`, `availability`; funzioni per le policy (oggi in `private`) `is_org_member`, `is_team_member`, `is_own_player`, `player_team`, `event_team`; RPC `create_org`, `ensure_personal_org`; trigger di coerenza; permessi per colonna |
| `supabase/tests/core_rls.sql` | 40 controlli: proprietario, coach di una squadra, osservatore, giocatore con account, genitore, estraneo, anonimo |
| `packages/core-data/src/types.ts` | tipi in camelCase e conversione dalle righe |
| `packages/core-data/src/validate.ts` | controlli Zod uguali a quelli del database, messaggi in italiano con il campo |
| `packages/core-data/src/supabase.ts` | `CoreData`: organizzazioni, squadre, membri, rosa, calendario, presenze (upsert), disponibilità; errori del database in italiano |
| `packages/core-data/src/availability.ts` | `statusOn`, `unavailableOn`: chi non è disponibile in un giorno (anche squalifiche per giornate) |

## Com'è fatto `board-core` (blocco 0a)

| File | Contenuto |
|---|---|
| `schema.ts` | schema Zod di `board/1` |
| `types.ts` | tipi ricavati dallo schema (`BoardDoc`, `Phase`, `Anchor`…) |
| `limits.ts` | `LIMITS`: 60 entità, 40 fasi, 80 annotazioni per fase, 300 s, 512 KB, margine 5 m |
| `validate.ts` | `validateBoard` (non lancia; `errors` e `warnings` con `path` e messaggio), `assertBoard`, `totalDuration`, `documentBytes` |
| `migrate.ts` | `MIGRATIONS` (vuoto), `migrate`, `parseBoard`, `serializeBoard`; `BoardVersionTooNewError` (`code: "BOARD_VERSION_TOO_NEW"`) per l'apertura in sola lettura, `BoardFormatError` |
| `create.ts` | `createBoard({ id?, title?, now? })` |
| `timeline.ts` | `totalDuration`, `phaseStart`, `moveDuration`, `locate(doc, t)` → fase e progresso `p` |
| `easing.ts`, `geometry.ts` | curve di easing, Bézier quadratica, angoli |
| `trainmind.ts` | `fromTrainMind`, `toTrainMind`, `normalizeTrainMindSchema` (port di `normalizeSchema` di TrainMind) |
| `fixtures/trainmind-base-drills.json` | i 41 schemi di `BASE_DRILLS` (+ attivazione e partita finale), generati con `pnpm fixtures:trainmind <cartella di TrainMind>`: non modificarla a mano |
| `scene.ts` | `sceneAt(doc, t, { arrowsBeforeMove? })`, `stillScene(doc, fase)` e i tipi `Scene`, `SceneEntity`, `SceneAnnotation` |
| `ops.ts` | operazioni di modifica (entità, fasi, movimenti, pallone, entrate/uscite, annotazioni, impostazioni), `nextId`, `snap`, `clampToPitch`, `positionAt` |
| `history.ts` | `History`: annulla/ripeti con gesti (trascinamenti) come voce unica |
| `formations.ts` | i 10 moduli, `applyFormation`, `boardWithFormations` (criterio 1) |

## Com'è fatto `board-render` (blocco 1)

| File | Contenuto |
|---|---|
| `primitives.ts` | tipi della lista di forme (`rect`, `circle`, `ellipse`, `path` con archi in forma centro, `text`) |
| `style.ts` | colori, superfici, `metrics()` (raggio giocatore, spessori, margine come `boardMetrics` di TrainMind) |
| `pitch.ts`, `draw.ts` | campo e scena → lista di forme |
| `svg.ts` | `renderSvg(scene)`, senza DOM |
| `canvas.ts` | `renderCanvas(ctx, scene, { width, height })` → `Viewport`; `fitView`, `toMetres`. Il testo si disegna in pixel del dispositivo |
| `trainmind.visual.test.ts` | criterio 7: ogni esercizio di `BASE_DRILLS` rasterizzato con resvg e confrontato con `svgBoard` (immagine < 1%, blocco 16×16 < 30%; peggiori misurati 0,57% e 22%) |
| `fixtures/trainmind-svg.json` | SVG attuali di TrainMind, generati da `pnpm fixtures:trainmind` |

## Com'è fatto `board-editor` (blocco 2b)

| File | Contenuto |
|---|---|
| `controller.ts` | `EditorController`: strumenti, selezione (anche a riquadro e con Maiusc), trascinamenti come voce unica di annulla, frecce/linee/zone ancorate ai giocatori, poligoni, passaggi, scorciatoie (§7.2) e comandi di ispettore e striscia |
| `hit.ts` | hit test in metri su una `Scene` |
| `tools.ts`, `icons.ts` | i 26 strumenti, scorciatoie 1–9, icone SVG |
| `element.ts`, `styles.ts` | `<mind-board-editor>`: barra strumenti, tela con zoom (Ctrl+rotella, pizzico), ispettore, striscia delle fasi con miniature, riproduzione, menu col tocco lungo. Evento `change` con `detail.doc` |

Nella demo: scheda «Modifica» (`apps/board-demo/src/Editor.tsx` è il piccolo wrapper React).
Verificato con Chromium: mouse (aggiunta, trascinamento, passaggio, annulla/ripeti, riproduzione) e iPad emulato solo col tocco (criterio 9: tocco, trascinamento, tocco lungo, pizzico).

## Com'è fatto `board-export` (blocco 3a)

| File | Contenuto |
|---|---|
| `layout.ts` | `frameSize(aspect, 1080/2160)`, `frameLayout` (titolo, lavagna, sottotitolo) |
| `caption.ts` | `fitText`: a capo su 2 righe, poi carattere più piccolo (fino al 60%), poi «…» |
| `frame.ts` | `drawFrame(ctx, doc, scene, layout)`: un fotogramma completo |
| `video.ts` | `videoPlan`, `chooseCodec`, `exportVideo(doc, { aspect, fps, resolution, signal, onProgress, watermark })` |
| `still.ts` | `exportPng`, `exportSvg`, `exportJson`, `fileName` |
| `theme.ts` | tema del club: `lookFrom`, `lookOf(doc)` (carica lo stemma), `dominantColor`, `visibleAccent`, `darkFrom` |
| `cards.ts` | `drawTitleCard`/`titleCardOf`, `drawLineupCard`/`lineupOf`/`formationOf`, `drawBanner`; colori in `card` di `@mind/tokens` |

Opzioni di `exportVideo`: `intro` (cartello iniziale), `lineups: ["A", "B"]`, `banner`, `look`. Nell'app sono nel menu Esporta («Nel video», «Tema del club»).

Verifica nel browser: `pnpm --filter board-demo build && pnpm --filter board-demo e2e` (Playwright, non ancora in CI). Controlla durata (criterio 5), 5 fotogrammi decodificati contro l'anteprima (criterio 6, ~0,1–0,2% di pixel diversi contro ~1,5% a 0,4 s di distanza), ripiego WebM e annullamento.

## Persistenza e app (blocco 3b)

| Dove | Contenuto |
|---|---|
| `supabase/migrations/` | `20261118120000_boards.sql`: cartelle, lavagne, RLS, `get_shared_board`, `share_board`, `unshare_board` |
| `supabase/tests/` | `stub_auth.sql` (finto schema `auth` di Supabase) e `boards_rls.sql` (22 controlli, criterio 10) |
| `scripts/db-push.mjs` | `SUPABASE_PROJECT_REF=… pnpm db:push [--dry-run]`: applica le migrazioni mancanti al progetto Supabase |
| `packages/board-store/src/supabase.ts` | `SupabaseBoardStore` (stesso contratto dell'archivio locale), `copyArchive` |
| `apps/boardmind/src/session.tsx`, `SignIn.tsx` | sessione, scelta dell'archivio, accesso con email |
| `scripts/test-db.sh` | `pnpm test:db`: Postgres usa e getta, migrazioni, test. In CI e in locale, senza Supabase né Docker |
| `packages/board-store` | `BoardStore`, `LocalBoardStore` (IndexedDB o memoria), test di contratto |
| `packages/board-player` | `<mind-board-player>`: riproduzione in sola lettura (attributi `autoplay`, `loop`, `arrows-before`, `controls="none"`) |
| `apps/boardmind/src/modules/` | moduli dell'app: `registry.ts`, `board/` (lavagne, editor, export, tema del club), `train/`, `squad/` |
| `apps/boardmind/src/modules/train/` | Settimana: `week.ts` (dati della settimana, sedute dalla settimana tipo), `TrainPage.tsx` (giorni MD, sedute, carico), `readiness.ts` + `Readiness.tsx` (prontezza, consenso e benessere dal mister), `SessionPanel.tsx` + `exercises.ts` (seduta, libreria, disegno, squadre), `PrintSession.tsx` (stampa) |
| `apps/boardmind/src/rights.tsx` | diritti dell'organizzazione attiva (`my_entitlements`), `useEntitlement`, `useLimit` |
| `apps/boardmind/src/team/` | sezione Squadra (nucleo): `team.tsx` (squadra attiva), `TeamPage.tsx`, `Roster.tsx`, `Calendar.tsx` (con le presenze), `dates.ts` |
| `apps/boardmind` | l'app: `#/` lavagne e cartelle, `#/b/<id>` lavagna (Modifica/Riproduci/Esporta, salvataggio automatico dopo 700 ms). `pnpm --filter boardmind e2e` percorre tutto in Chromium |

Convenzione delle porte: `rotation` 0 = bocca verso +x, rete dietro verso −x.
Demo: `pnpm --filter board-demo dev` (la lavagna «Uscita dal basso» in 4 fasi e tutta la libreria TrainMind convertita).
| `it.ts` | tutti i messaggi in italiano |

Ordine dei controlli: dimensione → schema → coerenza. Se lo schema fallisce, i controlli di coerenza non girano (servono dati tipati).
`sceneAt` presuppone un documento valido: i riferimenti mancanti si saltano, non lanciano. Misurato a circa 0,1 ms per fotogramma con 60 entità e 10 annotazioni (`scene.perf.test.ts`, soglia 1 ms). Criteri di accettazione coperti da test: 2 (nessuno scatto tra le fasi), 3 (passaggio sui piedi), 4 (zona ancorata), 11 (prestazioni).
I documenti validati sono copie con le chiavi nell'ordine dello schema: confrontali con `toEqual`, non per identità.

## Decisioni ancora aperte

- BoardMind §15: Merchant of Record, libreria pubblica (il nome pubblico è deciso: Trama Board).
- `Phase.camera` (v0.2): §4.2 lo cita ma non definisce `Camera`; per ora non fa parte di `board/1` (un documento con `camera` è rifiutato). Entrerà con `board/2` e una migrazione.
- Marchio nel video gratuito: oggi il testo «Fatto con BoardMind»; quando ci saranno logo e piani (§9.3), immagine del logo e niente marchio per i piani a pagamento.
- «Frecce prima del movimento» (§5.4) è per ora un'opzione di `sceneAt`, non un campo del documento: §4.4 non la prevede. Se deve valere per lavagna (e quindi anche per link ed export), va in `BoardSettings` con `board/2`.
- Dimensioni del campo: §4.1 indica 105×68, 52,5×68, 36×44 per `full`/`half`/`box`, ma la validazione non le impone (campi giovanili). Decidere se servono un avviso o un vincolo.
- Scorporo §11: esercizi nelle sedute (riferimento + copia consigliato), accesso giocatori/genitori (proposta: link personale senza account nella prima versione). Il nome del modulo squadra è deciso (Trama Squad).
- Proposte del 20/11 in attesa di Stefano: Merchant of Record Paddle (Lemon Squeezy sta passando a Stripe Managed Payments), libreria pubblica curata all'inizio, nome tecnico di BoardMind invariato.
- Linguaggio «Regia» (`docs/BRAND.md` §10) ancora da portare in: cartelli ed export video di `board-export` (cartello iniziale e banner già vicini, da allineare a barre tagliate e riquadro di fase), `board-player` e demo. Riquadro di fase con il numero sul blocco chiaro nell'editor: oggi il sottotitolo è una barra con il filetto, il numero arriverà quando la fase corrente sarà esposta al CSS.

## Errori da non ripetere

- `db:restore-check` e `db:push` vanno legati con `&&`, mai con `;`: il 20/11 una prova di ripristino fallita (per un difetto dello script, poi corretto: il catalogo dei piani lo riempiono anche le migrazioni, ora la copia ne sostituisce le righe) non ha fermato la migrazione.
- I test RLS devono scrivere **come il client**: `@mind/core-data` inserisce con `RETURNING` (`insert … select … single`), quindi la riga nuova deve passare anche la policy di SELECT nello stesso comando. Una policy che rilegge la stessa tabella (es. `is_team_member(id)` su `teams`) non vede la riga appena inserita e rifiuta: il 20/11 sul sito non si poteva creare una squadra. Le policy di SELECT decidono dalle colonne della riga stessa; `supabase/tests/zz_client_returning.sql` scrive come l'app.
- I limiti dei controlli Zod vanno provati con i dati veri: i ruoli di TrainMind arrivano a 22 caratteri («Braccetto (difesa a 3)») e il limite di 20 bloccava rosa e importazione, con un messaggio in inglese.
- Su Vercel `VITE_SUPABASE_KEY` deve essere la chiave **publishable** (`sb_publishable_…`): le variabili `VITE_` finiscono nel codice pubblico del sito. Il 20/11 c'era la chiave secret: il login tornava senza sessione (`POST /auth/v1/token` → 401) e la chiave è stata esposta, quindi va eliminata su Supabase. Dopo aver cambiato una variabile su Vercel serve un Redeploy.
- `expectTypeOf(...).toEqualTypeOf` di Vitest (e il classico `Equal<X, Y>`) **non distinguono** `key?: T` da `key?: T | undefined`: con `exactOptionalPropertyTypes` servono righe `@ts-expect-error` che assegnano `undefined` (vedi `types.test.ts`).
- Per confrontare fotogrammi video con l'anteprima la differenza media è inutile (i giocatori sono pochi pixel e la media resta bassa anche con un istante sbagliato): serve la quota di pixel nettamente diversi.
- In `@resvg/resvg-js`, `RenderedImage.pixels` è un getter che **copia l'intero buffer a ogni accesso**: leggerlo dentro un ciclo esaurisce la memoria in pochi secondi. Salvarlo prima in una variabile.
- resvg non ruota i marker con `orient="auto-start-reverse"` (i browser sì): per confrontare SVG di TrainMind va normalizzato in `orient="auto"`.
- Una percentuale di pixel diversi sull'intera immagine non vede elementi sottili (una freccia su un campo intero è lo 0,02% dei pixel): serve anche il confronto a blocchi.
- Variabili CSS di un Web Component: se l'ospite scrive `--mbe-panel: var(--panel)` e dentro lo shadow DOM `--panel` è definita come `var(--mbe-panel)`, il ciclo rende **trasparenti** tutti i colori. Le variabili interne vanno chiamate in modo diverso da quelle che l'ospite potrebbe usare (`--_panel`).
- `display: flex` in un CSS sovrascrive l'attributo `hidden`: serve sempre `[hidden] { display: none }` per gli elementi che si nascondono così.
- In una colonna flex con `overflow: auto`, gli elementi si comprimono e il testo si sovrappone: `flex-shrink: 0` sui figli.
- `initdb` e `postgres` non partono come root: nei container lo script li lancia con l'utente `postgres` (`runuser`).
- Una PR da un ramo senza PR aperta non avvia la CI (`on: pull_request`): aprire la PR in bozza per vedere la CI presto.
- Supabase concede di default a `anon` e `authenticated` **tutti** i permessi sui nuovi oggetti di `public` (tabelle, funzioni, sequenze): ogni migrazione deve revocare ciò che non serve. `stub_auth.sql` ora imita questi permessi, così i test locali lo verificano.
- Su Supabase `pgcrypto` sta nello schema `extensions`: nelle funzioni con `search_path` fisso scrivere `extensions.gen_random_bytes`.
- Il `fetch` di Node ignora `HTTPS_PROXY`: nelle sessioni cloud serve `NODE_USE_ENV_PROXY=1` (già nello script `db:push` e nel comando del test d'integrazione).
- Creare utenti di prova con la chiave segreta del progetto è bloccato (giustamente): i test usano solo la chiave pubblicabile e account di prova creati da Stefano.
- Zod 4 riordina le chiavi secondo lo schema: un confronto di stringhe JSON tra input e output fallisce se l'input ha un altro ordine.
