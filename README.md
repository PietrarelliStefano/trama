# Mind

Suite per allenatori di calcio:

- **BoardMind**: lavagna tattica animata a fasi ([progettazione](docs/BOARDMIND_PROGETTAZIONE.md))
- **TrainMind**: programmazione della settimana di allenamento
- **ClubMind**: gestione della squadra

Moduli, nucleo comune, piani e diritti: [docs/TRAINMIND_SCORPORO.md](docs/TRAINMIND_SCORPORO.md).
A che punto siamo: [docs/STATO.md](docs/STATO.md).

## Sviluppo

Requisiti: Node 22, pnpm 10 (`corepack enable`).

```bash
pnpm install
pnpm test        # test di tutti i pacchetti
pnpm typecheck   # controllo dei tipi
pnpm lint        # ESLint
```

## Struttura

```
packages/   librerie condivise (board-core, …)
apps/       app (React + TS + Vite)
docs/       progettazione e stato del lavoro
```
