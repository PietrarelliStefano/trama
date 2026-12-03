# Identità 3.0 — I1: tavola delle alternative

Pagina: `apps/board-demo/identita.html` (catalogo, mai nell'app). Per vederla:

```bash
pnpm --filter board-demo dev
```

poi `http://localhost:5173/identita.html`. In cima si cambiano atmosfera (grafite / carta), voce dei titoli, campo e «scala di grigi»: le pagine di Oggi e la navigazione si ridisegnano con la scelta. Le schermate fisse sono in `docs/identita/tavola/` (grafite + Archivo + campo notte; carta + Schibsted + carta osso).

Controlli: `pnpm --filter board-demo build && pnpm --filter board-demo identita` (contrasto di ogni testo nelle due atmosfere, bersagli ≥ 44 px della navigazione e del telefono, una sola azione ambra per pagina disegnata, nessun errore). I valori candidati stanno in `packages/tokens/src/identity-draft.ts` con il loro test di contrasto; a I2 quelli scelti passano in `tokens.ts` e il file si cancella.

## Le scelte

| Scelta | Alternative | Schermate |
|---|---|---|
| **a. Campo** | a0 erba (attuale) · a1 notte · a2 carta tattica osso · a2 carta tattica grafite · a3 attuale desaturato | `a.webp` |
| **b. Titoli** | b0 Barlow Condensed (attuale) · b1 solo Inter Display · b2 Schibsted Grotesk · b3 Archivo a larghezza variabile | `b.webp` |
| **c. Oggi** | c0 schermata attuale · c1 il filo della settimana · c2 foglio del giorno · c3 attuale ripulito (computer e telefono) | `c0-attuale`, `c1-*`, `c2-*`, `c3-*` |
| **d. Navigazione** | d0 attuale · d1 colonna sottile solo testo · d2 barra in alto · telefono senza riquadri | `d0-attuale`, `d1-*`, `d2-*` |
| **e. Social 9:16** | e1 campo notte · e2 carta tattica · accanto lo schema di un reel di Cutback | `e.webp` |
| Combinazioni | K1 «Notte» · K2 «Carta» · K3 «Prudente» accanto a Cutback e iTaktiki (schemi) | `k.webp` |

Caratteri proposti (b2, b3), tutti OFL da `@fontsource-variable`, con TTF disponibile per jsPDF:

- **Schibsted Grotesk**: disegnato per i quotidiani del gruppo Schibsted. Voce da giornale e da analisi, poco vista nelle app. Va con c2.
- **Archivo** (asse della larghezza 62–125): una famiglia sola per titoli a larghezza piena e cifre al 62 %. Toglie Barlow Condensed senza perdere il condensato per numeri e banner.

## Cosa è emerso misurando

- **Il campo di oggi non passa le regole della suite**: i numeri sui dischi blu arrivano a 4,0:1 (serve 4,5) e in scala di grigi le squadre A e B hanno quasi lo stesso grigio (1,3:1). Tutti i campi nuovi passano (numeri ≥ 4,6:1, A/B ≥ 1,9:1 in grigio). Questo conta per I3 anche se si sceglie a3.
- La carta chiede un'ambra-testo più scura (`#76500A` invece di `#8A5E0E`) per stare sopra 4,5:1 sulle superfici color osso.
- Riferimenti esterni: il proxy della sessione cloud blocca `cutback.it` e `itaktiki.com`. Cutback e iTaktiki sono quindi schemi dalla descrizione di `ROADMAP.md` §5.2; per il test vero servono le schermate in `docs/identita/riferimenti/` (elenco in `LEGGIMI.md`).

## Scelte di Stefano (03/12/2026)

Campo **a1 notte**, titoli **b3 Archivo**, Oggi **c1 il filo**, navigazione **d1 colonna sottile**, tema predefinito **grafite** (scuro). È la combinazione K1 «Notte». Social: e1 (campo notte) da confermare. Prossimo passo: I2 (`BRAND.md` §11 e token).

## Raccomandazione (accettata)

**K1 «Notte»**: grafite, campo notte (a1), Archivo (b3), il filo (c1), colonna sottile (d1), social e1.

- Il campo notte è lo stesso prato di Trama Match: app, lavagna e video della partita diventano un'immagine sola. È la cosa più riconoscibile e quella che lega di più le app.
- Archivo tiene numeri e banner condensati ma toglie l'aria da «grafica sportiva» ai titoli, con una sola famiglia.
- Il filo trasforma in disegno il principio 2 del piano: nessuna tessera, i numeri accanto al nodo che spiegano.
- Tema predefinito: resta scuro (grafite). La carta funziona bene per stampa, PDF e la carta tattica (a2) come stile «stampa» della lavagna.

Alternativa forte: **K2 «Carta»**, se si vuole staccarsi del tutto dal fondo scuro dei concorrenti. È più coraggiosa, ma richiede di cambiare anche il tema predefinito.
