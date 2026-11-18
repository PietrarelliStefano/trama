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
| 18/11/2026 | `sceneAt`: forma della `Scene` decisa in `scene.ts` (entità con `x`, `y`, `rotation`, `opacity`, `lift`, `trail`; annotazioni con ancore già risolte in metri e `layer` under/over; ordine di disegno già applicato) |
| 18/11/2026 | `sceneAt`, scelte di §5 non scritte nel documento: easing `inOut` = smoothstep (velocità 0 agli estremi); `via` è il punto di controllo della Bézier (la curva non ci passa); `reveal.at` è una frazione del **movimento** della fase, come `Motion.start` (nella fase 0 vale l'inizio); le annotazioni della fase i spariscono all'inizio della fase i+1; le regole del pallone valgono per il **primo** pallone tra le entità, gli altri sono entità normali |
| 18/11/2026 | Pallone col portatore: 0,6 m nella direzione del movimento; da fermo, direzione dell'ultimo movimento, poi `r`, poi +x. Nel primo 25% di un movimento la direzione ruota da quella precedente, così il pallone non scatta attorno al giocatore. Passaggio: partenza dai piedi del passatore a `start`, arrivo ai piedi del ricevitore a `end`, in linea retta a velocità costante; `lift` = 4s(1−s) se `lofted` |
| 18/11/2026 | Visibilità: un'entità citata in un `enter` resta nascosta fino a quella fase; altrimenti compare (dissolvenza) nella prima fase che le dà una posizione; dopo `exit` resta nascosta fino a un nuovo `enter`. Le ancore su entità nascoste continuano a seguirne la posizione |
| 18/11/2026 | `fromTrainMind` (§10): P → portiere della squadra nella cui metà si trova (TrainMind non dà squadra ai portieri); porte con `rotation` 0 sulla linea sinistra (bocca verso +x) e 180 su quella destra, convenzione che `board-render` deve rispettare; colori delle squadre presi da TrainMind; squadra N solo se ci sono jolly; spazio delimitato (`rett`) senza linee regolamentari; frecce come annotazioni a punti fissi |
| 18/11/2026 | `toTrainMind(doc, fase)` esiste per l'andata e ritorno e per le miniature, ma perde ciò che TrainMind non disegna (zone, linee, testi, paletti, scale, ostacoli, sagome; `marker` → cono; frecce `press`/`long` → corsa/passaggio) |
| 18/11/2026 | Regole aggiunte oltre a §4: squadre A e B obbligatorie (N facoltativa); giocatori e portieri devono avere `team`; il passaggio a un ricevitore che esce nella stessa fase è un errore (§12); zona `rect`/`ellipse` = 2 punti, `polygon` ≥ 3, linea ≥ 2; più di 11 giocatori per squadra = avviso; durata della fase 0 ignorata con avviso |

## Stato

| Fase | Contenuto | Stato |
|---|---|---|
| Base | Monorepo, TypeScript strict, Vitest, ESLint, Prettier, CI | ✅ |
| BoardMind 0a | `board-core`: modello, validazione, limiti, migrazioni, `createBoard` | ✅ (PR #2 in revisione) |
| BoardMind 0b | `board-core`: linea del tempo, interpolazione, pallone, annotazioni, `sceneAt` | ✅ (PR #3 in revisione, sopra la #2) |
| BoardMind 0c | `fromTrainMind` / `toTrainMind`, andata e ritorno su tutta `BASE_DRILLS` | ✅ (PR in revisione, sopra la #3) |
| BoardMind 1 | `board-render` (Canvas2D, SVG), conversione da TrainMind, demo | da fare |
| BoardMind 2–4 | editor, export, app con account, link, PDF, piani | da fare |

## Prossimi passi

1. `board-render` (Canvas2D + SVG) + `apps/board-demo` che anima un `BoardDoc` di 4 fasi: la `Scene` è già pronta da disegnare.
2. Criterio di accettazione 7: confronto visivo tra l'SVG di `board-render` e `svgBoard` di TrainMind sulla fixture `BASE_DRILLS`.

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
| `scene.ts` | `sceneAt(doc, t, { arrowsBeforeMove? })` e i tipi `Scene`, `SceneEntity`, `SceneAnnotation` |
| `it.ts` | tutti i messaggi in italiano |

Ordine dei controlli: dimensione → schema → coerenza. Se lo schema fallisce, i controlli di coerenza non girano (servono dati tipati).
`sceneAt` presuppone un documento valido: i riferimenti mancanti si saltano, non lanciano. Misurato a circa 0,1 ms per fotogramma con 60 entità e 10 annotazioni (`scene.perf.test.ts`, soglia 1 ms). Criteri di accettazione coperti da test: 2 (nessuno scatto tra le fasi), 3 (passaggio sui piedi), 4 (zona ancorata), 11 (prestazioni).
I documenti validati sono copie con le chiavi nell'ordine dello schema: confrontali con `toEqual`, non per identità.

## Decisioni ancora aperte

- BoardMind §15: nome pubblico, Merchant of Record, libreria pubblica.
- `Phase.camera` (v0.2): §4.2 lo cita ma non definisce `Camera`; per ora non fa parte di `board/1` (un documento con `camera` è rifiutato). Entrerà con `board/2` e una migrazione.
- «Frecce prima del movimento» (§5.4) è per ora un'opzione di `sceneAt`, non un campo del documento: §4.4 non la prevede. Se deve valere per lavagna (e quindi anche per link ed export), va in `BoardSettings` con `board/2`.
- Dimensioni del campo: §4.1 indica 105×68, 52,5×68, 36×44 per `full`/`half`/`box`, ma la validazione non le impone (campi giovanili). Decidere se servono un avviso o un vincolo.
- Scorporo §11: esercizi nelle sedute (riferimento + copia consigliato), accesso giocatori/genitori, nome del modulo squadra.

## Errori da non ripetere

- `expectTypeOf(...).toEqualTypeOf` di Vitest (e il classico `Equal<X, Y>`) **non distinguono** `key?: T` da `key?: T | undefined`: con `exactOptionalPropertyTypes` servono righe `@ts-expect-error` che assegnano `undefined` (vedi `types.test.ts`).
- Zod 4 riordina le chiavi secondo lo schema: un confronto di stringhe JSON tra input e output fallisce se l'input ha un altro ordine.
