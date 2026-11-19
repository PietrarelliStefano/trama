# Mind: note per lo sviluppo

Suite **Mind XI** per allenatori di calcio: Mind Board (lavagna tattica animata, nel codice ancora `board`/BoardMind), Mind Train (programmazione della settimana, ex TrainMind), Mind Squad (gestione squadra, ex ClubMind). Mind Match (analisi video, app Mac, ex MatchMind) vive in un repo separato. Nei testi pubblici e nell'interfaccia si usano solo i nomi nuovi (`docs/BRAND.md` §1).

Prima di iniziare leggi `docs/STATO.md` (a che punto siamo, lavori aperti, errori da non ripetere) e aggiornalo alla fine di ogni blocco di lavoro. Le decisioni approvate sono in:
- `docs/BOARDMIND_PROGETTAZIONE.md`
- `docs/TRAINMIND_SCORPORO.md` (moduli, nucleo comune, piani e diritti)
- `docs/BRAND.md` (marchio e design system: colori per ruolo, caratteri Inter + Barlow Condensed, regole del campo)

Rispettale e aggiornale quando una decisione cambia.

## Lingua
- Interfaccia, messaggi d'errore e documenti: **solo italiano**. Le stringhe dell'interfaccia stanno in un file per app/pacchetto (`it.ts`), mai scritte dentro i componenti.
- Codice, nomi di variabili e commenti: inglese.

## Design system
- Colori, caratteri, raggi e ombre vengono **solo** da `@mind/tokens` (`docs/BRAND.md`): costanti TS per canvas ed export, `tokens.css` per le pagine. Un test fallisce se compare un colore scritto a mano.
- Dopo aver cambiato `packages/tokens/src/tokens.ts`: `pnpm --filter @mind/tokens build:css`.

## Struttura
- pnpm workspaces, TypeScript `strict`, ESM.
- `packages/`: librerie condivise.
  - `board-core`: TS puro, **nessuna dipendenza dal DOM**. Modello `BoardDoc`, validazione (Zod), migrazioni, interpolazione, `sceneAt(doc, t)`.
  - `board-render`: backend Canvas2D e SVG della scena.
  - `board-export`, `board-editor` (Web Component), `board-player`, `tokens`, `plans`, `core-data`, `method`, `lineup`: si aggiungono nelle fasi indicate dai documenti.
- `apps/`: app (React 18 + TS + Vite). Le app usano i pacchetti, mai il contrario.
- `supabase/`: migrazioni SQL (si **aggiungono** in coda, non si modificano quelle già applicate), test RLS.

## Regole del motore della lavagna
- Coordinate sempre in **metri**, origine in alto a sinistra, `x` lungo la lunghezza.
- `sceneAt` è una funzione pura: stesso input, stessa scena. Anteprima, export e test passano da lì.
- Il formato `BoardDoc` cambia solo con una nuova versione `board/n` e una migrazione in `migrate.ts`, con test.
- Niente `ctx.filter` né `ctx.letterSpacing` (mancano in Safari/WKWebView).
- Font della suite inclusi nei pacchetti, mai da CDN.

## Sicurezza e dati
- Accesso ai dati e limiti dei piani si controllano nel database (RLS, trigger), mai solo nel client.
- Nessun segreto nel repo: chiavi solo nelle variabili d'ambiente (Vercel, Supabase).
- Dati di giocatori minorenni: solo anno di nascita, nessuna diagnosi obbligatoria nelle note.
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
- Mai nomi di modelli AI nei commit o nel codice.
