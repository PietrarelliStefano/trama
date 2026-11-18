# Stato del lavoro

Il punto della situazione per chi riprende il progetto (una nuova sessione di Claude o Stefano).
`CLAUDE.md` dice com'è fatto il repo, i documenti di progettazione perché; qui: a che punto siamo, cosa resta aperto,
errori da non ripetere. Aggiornato al **18 novembre 2026**: tienilo aggiornato alla fine di ogni blocco di lavoro.

## Decisioni prese

| Data | Decisione |
|---|---|
| 18/11/2026 | Monorepo `mind` (pnpm workspaces) per la piattaforma web; MatchMind resta nel suo repo |
| 18/11/2026 | App della suite in React 18 + TypeScript + Vite; editor della lavagna come Web Component |
| 18/11/2026 | Interfaccia e documenti solo in italiano (stringhe in `it.ts`) |
| 18/11/2026 | Un'app unica con moduli sbloccati dai diritti (`entitlements`), pagine di presentazione per prodotto |
| 18/11/2026 | `board-core`: lo schema Zod (`schema.ts`) è la fonte unica; i tipi si ricavano con `z.infer` e un test di tipo li confronta con §4 |
| 18/11/2026 | Oggetti `strict`: un campo non previsto è un errore. Facoltativi con `exactOptional` (assente sì, `undefined` esplicito no) |
| 18/11/2026 | Regole aggiunte oltre a §4: squadre A e B obbligatorie (N facoltativa); giocatori e portieri devono avere `team`; il passaggio a un ricevitore che esce nella stessa fase è un errore (§12); zona `rect`/`ellipse` = 2 punti, `polygon` ≥ 3, linea ≥ 2; più di 11 giocatori per squadra = avviso; durata della fase 0 ignorata con avviso |

## Stato

| Fase | Contenuto | Stato |
|---|---|---|
| Base | Monorepo, TypeScript strict, Vitest, ESLint, Prettier, CI | ✅ |
| BoardMind 0a | `board-core`: modello, validazione, limiti, migrazioni, `createBoard` | ✅ (PR in revisione) |
| BoardMind 0b | `board-core`: interpolazione e `sceneAt` | ⏳ prossimo |
| BoardMind 1 | `board-render` (Canvas2D, SVG), conversione da TrainMind, demo | da fare |
| BoardMind 2–4 | editor, export, app con account, link, PDF, piani | da fare |

## Prossimi passi

1. Interpolazione e `sceneAt` (§5), con i criteri di accettazione 3, 4 e 11 come test. `richBoard()` in `fixtures.ts` è già una lavagna di 4 fasi con passaggio, conduzione, entrate/uscite e ancore.
2. `fromTrainMind` con la libreria `BASE_DRILLS` come fixture (§10).
3. `board-render` + `apps/board-demo` che anima un `BoardDoc` di 4 fasi.

## Com'è fatto `board-core` (blocco 0a)

| File | Contenuto |
|---|---|
| `schema.ts` | schema Zod di `board/1` |
| `types.ts` | tipi ricavati dallo schema (`BoardDoc`, `Phase`, `Anchor`…) |
| `limits.ts` | `LIMITS`: 60 entità, 40 fasi, 80 annotazioni per fase, 300 s, 512 KB, margine 5 m |
| `validate.ts` | `validateBoard` (non lancia; `errors` e `warnings` con `path` e messaggio), `assertBoard`, `totalDuration`, `documentBytes` |
| `migrate.ts` | `MIGRATIONS` (vuoto), `migrate`, `parseBoard`, `serializeBoard`; `BoardVersionTooNewError` (`code: "BOARD_VERSION_TOO_NEW"`) per l'apertura in sola lettura, `BoardFormatError` |
| `create.ts` | `createBoard({ id?, title?, now? })` |
| `it.ts` | tutti i messaggi in italiano |

Ordine dei controlli: dimensione → schema → coerenza. Se lo schema fallisce, i controlli di coerenza non girano (servono dati tipati).
I documenti validati sono copie con le chiavi nell'ordine dello schema: confrontali con `toEqual`, non per identità.

## Decisioni ancora aperte

- BoardMind §15: nome pubblico, Merchant of Record, libreria pubblica.
- `Phase.camera` (v0.2): §4.2 lo cita ma non definisce `Camera`; per ora non fa parte di `board/1` (un documento con `camera` è rifiutato). Entrerà con `board/2` e una migrazione.
- Dimensioni del campo: §4.1 indica 105×68, 52,5×68, 36×44 per `full`/`half`/`box`, ma la validazione non le impone (campi giovanili). Decidere se servono un avviso o un vincolo.
- Scorporo §11: esercizi nelle sedute (riferimento + copia consigliato), accesso giocatori/genitori, nome del modulo squadra.

## Errori da non ripetere

- `expectTypeOf(...).toEqualTypeOf` di Vitest (e il classico `Equal<X, Y>`) **non distinguono** `key?: T` da `key?: T | undefined`: con `exactOptionalPropertyTypes` servono righe `@ts-expect-error` che assegnano `undefined` (vedi `types.test.ts`).
- Zod 4 riordina le chiavi secondo lo schema: un confronto di stringhe JSON tra input e output fallisce se l'input ha un altro ordine.
