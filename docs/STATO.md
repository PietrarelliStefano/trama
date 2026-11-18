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

## Stato

| Fase | Contenuto | Stato |
|---|---|---|
| Base | Monorepo, TypeScript strict, Vitest, ESLint, Prettier, CI | ✅ |
| BoardMind 0 | `board-core`: modello, validazione, migrazioni, interpolazione, `sceneAt` | ⏳ prossimo |
| BoardMind 1 | `board-render` (Canvas2D, SVG), conversione da TrainMind, demo | da fare |
| BoardMind 2–4 | editor, export, app con account, link, PDF, piani | da fare |

## Prossimi passi

1. `board-core`: tipi `BoardDoc` (§4), validazione Zod, `migrate`, limiti; test su documenti validi e non validi.
2. Interpolazione e `sceneAt` (§5), con i criteri di accettazione 3, 4 e 11 come test.
3. `fromTrainMind` con la libreria `BASE_DRILLS` come fixture (§10).
4. `board-render` + `apps/board-demo` che anima un `BoardDoc` di 4 fasi.

## Decisioni ancora aperte

- BoardMind §15: nome pubblico, Merchant of Record, libreria pubblica.
- Scorporo §11: esercizi nelle sedute (riferimento + copia consigliato), accesso giocatori/genitori, nome del modulo squadra.

## Errori da non ripetere

(nessuno ancora)
