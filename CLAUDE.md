# Trama: note per lo sviluppo

Suite **Trama** (nome esteso Trama Football) per allenatori e analisti di calcio: Trama Board (lavagna tattica animata, nel codice ancora `board`/BoardMind), Trama Train (programmazione della settimana e della stagione, ex TrainMind/Mind Train), Trama Squad (gestione squadra, ex ClubMind/Mind Squad). Trama Match (analisi video, app Mac, ex MatchMind) vive in un repo separato. Nei testi pubblici e nell'interfaccia si usano solo i nomi Trama (`docs/BRAND.md` §1); dal 22/11 anche il codice usa Trama (pacchetti `@trama/*`, variabili CSS `--trama-*`, componenti `<trama-board-editor>` / `<trama-board-player>`, app `trama-web`); il repo è `trama` (ex `mind`) e l'app sta in `apps/web` (Root Directory di Vercel) dal 22/11. L'app è su `https://tramafootball.app` dal 23/11 (dominio su Cloudflare, CNAME verso Vercel senza proxy; `trama-football.vercel.app` resta attivo ed è ancora tra gli URL di ritorno di Supabase; il vecchio `mind-gilt.vercel.app` non esiste più). `tramafootball.com` è il dominio del sito (per ora rimanda all'app). «TrainMind» resta dove indica l'app da cui si importa.

Prima di iniziare leggi `docs/STATO.md` (a che punto siamo, lavori aperti, errori da non ripetere) e aggiornalo alla fine di ogni blocco di lavoro. L'ordine dei lavori è in `docs/ROADMAP.md`; i confini tra app, pacchetti, funzioni server, database e il repo `matchmind` sono in `docs/ARCHITETTURA.md` (un blocco che non ci sta dentro cambia prima quel documento). Le decisioni approvate sono in:
- `docs/BOARDMIND_PROGETTAZIONE.md`
- `docs/TRAINMIND_SCORPORO.md` (moduli, nucleo comune, piani e diritti)
- `docs/TRAIN_STAGIONE_E_GIOCATORI.md` (Train F1–F12: stagione e principi, suggerimenti, RPE e benessere, valutazioni, condivisione, modalità campo offline, gruppi, riepilogo giocatore, voto rapido, settimane con due partite, ruoli dello staff, riepilogo AI; piano Club)
- `docs/MATCH_TRAIN_COLLEGAMENTO.md` (dalla partita all'allenamento: principi in Trama Match, riepilogo per principi, clip nelle sedute; tocca anche il repo `matchmind`)
- `docs/SQUAD_BASE.md` (Trama Squad base: convocazioni, distinta, risultati, squalifiche)
- `docs/BETA_ADMIN.md` (beta e dashboard amministratore: eventi a elenco chiuso, «Segnala», errori, schermate dell'admin; mai contenuti dei tester)
- `docs/PIANO_SITO.md` (sito `tramafootball.com`, corsia 5: rotte, lavagne condivise, libreria pubblica con RLS, sitemap; aspetto dopo I2)
- `docs/PIANO_BETA_PUBBLICA.md` (beta pubblica gratuita come stato dell'app: termini, link via email, provenienza `?da=`, suite completa ai nuovi con diritti `beta`, sito senza prezzi)
- `docs/BRAND.md` (marchio e design system: nomi, colori per ruolo, caratteri Inter + Barlow Condensed, regole del campo, domini)

Rispettale e aggiornale quando una decisione cambia.

## Lingua
- Interfaccia, messaggi d'errore e documenti: **solo italiano**. Le stringhe dell'interfaccia stanno in un file per app/pacchetto (`it.ts`), mai scritte dentro i componenti. I nomi delle app (Trama Match, Trama Train, Trama Board, Trama Squad) sono nomi propri e restano così.
- Codice, nomi di variabili e commenti: inglese.

## Design system
- Colori, caratteri, raggi e ombre vengono **solo** da `@trama/tokens` (`docs/BRAND.md`): costanti TS per canvas ed export, `tokens.css` per le pagine. Un test fallisce se compare un colore scritto a mano.
- Dopo aver cambiato `packages/tokens/src/tokens.ts`: `pnpm --filter @trama/tokens build:css`.
- Punti di rottura delle pagine: solo `breakpoints` dei token (`phone` 640, `tablet` 900, `desk` 1024; `min-width` un pixel in più). Un test fallisce se un `@media` usa un'altra larghezza.

## Struttura
- pnpm workspaces, TypeScript `strict`, ESM.
- `packages/`: librerie condivise.
  - `board-core`: TS puro, **nessuna dipendenza dal DOM**. Modello `BoardDoc`, validazione (Zod), migrazioni, interpolazione, `sceneAt(doc, t)`.
  - `board-render`: backend Canvas2D e SVG della scena.
  - `board-export`, `board-editor` (Web Component), `board-player`, `tokens`, `plans`, `contracts`, `core-data`, `method`, `lineup`, `ui`: si aggiungono nelle fasi indicate dai documenti. `contracts` (schemi condivisi con `trama-match`) e `tokens` arrivano a `trama-match` come copia generata (`pnpm sync:match`).
  - `ui` (piano 2.0, T3): i componenti React della suite, con il catalogo in `apps/board-demo/catalog.html`. Le pagine usano questi componenti; `apps/web/src/styles.css` può solo calare (test con `styles-budget.json`).
  - `method` e `lineup` contengono la logica pura di Train (carichi, prontezza, giorni MD, suggerimenti, proposta dei gruppi): le RPC SQL corrispondenti devono dare gli stessi risultati, con un test di confronto.
- `apps/`: app (React 18 + TS + Vite). Le app usano i pacchetti, mai il contrario.
- `supabase/`: migrazioni SQL (si **aggiungono** in coda, non si modificano quelle già applicate), test RLS.

## Regole del motore della lavagna
- Coordinate sempre in **metri**, origine in alto a sinistra, `x` lungo la lunghezza.
- `sceneAt` è una funzione pura: stesso input, stessa scena. Anteprima, export e test passano da lì.
- Il formato `BoardDoc` cambia solo con una nuova versione `board/n` e una migrazione in `migrate.ts`, con test. Stessa regola per il documento della seduta (`session/n`).
- Niente `ctx.filter` né `ctx.letterSpacing` (mancano in Safari/WKWebView).
- Font della suite inclusi nei pacchetti, mai da CDN.

## Sicurezza e dati
- Accesso ai dati e limiti dei piani si controllano nel database (RLS, trigger), mai solo nel client.
- Seduta, piano gara e settimana si salvano con la versione letta (`ConflictError` se un altro dispositivo ha salvato nel frattempo, finestra «Ricarica / Tieni la mia»); senza controllo solo importazioni e ripristini di righe nuove (C2, `docs/STATO.md`).
- Nessun segreto nel repo: chiavi solo nelle variabili d'ambiente (Vercel, Supabase).
- Dati di giocatori minorenni: solo anno di nascita, nessuna diagnosi obbligatoria nelle note.
- Benessere e RPE inseriti dai giocatori: consenso registrato (del genitore per i minori), conservazione limitata, mai nomi verso l'AI (`docs/TRAIN_STAGIONE_E_GIOCATORI.md` §8).
- Modalità campo: sul dispositivo solo i dati della seduta, mai i valori di benessere, tutto cancellato al logout.
- Clip video: bucket privato, URL firmati brevi, visibili ai giocatori solo con liberatorie della società e consenso `video` per i minori (`docs/MATCH_TRAIN_COLLEGAMENTO.md` §6).
- Fixture di test sempre anonime (niente cognomi veri).

## Comandi
- Installazione: `pnpm install`
- Test: `pnpm test` (Vitest in tutti i pacchetti)
- Tipi e lint: `pnpm typecheck`, `pnpm lint`
- Demo del motore: `pnpm --filter board-demo dev`

## Flusso di lavoro
- Un ramo per blocco di lavoro, PR verso `main`, merge solo con la CI verde. Se in una sessione lo strumento GitHub non è disponibile (niente PR), si lanciano in locale formattazione, lint, tipi e test e si porta il ramo su `main` direttamente; la CI gira comunque su `main`.
- La sessione cloud è temporanea: ciò che non è su GitHub si perde. Push a fine di ogni modifica.
- Più agenti in parallelo: una git worktree per sessione, mai `git stash`.
- Mai nomi di modelli AI nei commit o nel codice. Unica eccezione (decisione di Stefano, 21/11): la costante `MODEL` in `apps/web/api/ai.ts`, che è il parametro tecnico della chiamata al servizio AI.
