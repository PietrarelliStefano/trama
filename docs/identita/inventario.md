# Identità 3.0 — I0: inventario e confronto

Stato al 03/12/2026 su `main` (`b352b2a`). Blocco I0 di `docs/PIANO_IDENTITA.md`: cosa c'è oggi, pagina per pagina, e cosa farne
(**tieni / cambia / togli**). Le scelte vere si fanno sulla tavola I1 (`apps/board-demo/identita.html`); qui si dice solo *dove*
compare ogni elemento e cosa proponiamo.

## Schermate

In `docs/identita/prima/`, dal giro e2e su una build senza Supabase (dati di prova anonimi, giovedì 3/12, partita il 12/12):

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_KEY= pnpm --filter trama-web build
```

```bash
cd apps/web && SHOTS=/percorso/cartella node e2e/app.mjs
```

| File | Cosa |
|---|---|
| `<pagina>-1280-scuro.webp` | computer, tema scuro (`desk-*.png` dell'e2e: blocco nuovo, solo con `SHOTS`) |
| `<pagina>-390-scuro.webp` | telefono, tema scuro (`phone-*.png`) |
| `<pagina>-1280-chiaro.webp`, `<pagina>-390-chiaro.webp` | tema chiaro (`t11/`) |
| `x-*.webp` | editor della lavagna, player, seduta, modalità campo, piano gara, giocatore, statistiche, risultato, ⌘K, convocazione come immagine |

Pagine: oggi, settimana, stagione, metodo, libreria, partite, classifica, squalifiche, rosa, calendario, staff, lavagne.
Convertite in WebP (qualità 82) per non appesantire il repo; `libreria-390-*` tagliata a 6000 px (l'originale è alta 16.660 px).
Mancano la pagina d'accesso (serve una build con Supabase: si fa in I9) e il tema chiaro dell'editor.

Nota sulle schermate a pagina intera: la colonna (fissa, alta quanto la finestra) si ferma a 860 px e sul telefono barra in basso e
messaggi in sovrimpressione finiscono a metà pagina. È un effetto della cattura, non dell'app.

## Riferimenti esterni

`docs/identita/riferimenti/`: **non raccolti in questa sessione.** Il proxy dell'ambiente cloud rifiuta `cutback.it`,
`itaktiki.com` e le dashboard SaaS (403). La cartella ha un `LEGGIMI.md` con cosa salvare a mano; per ora il confronto usa la
descrizione di `ROADMAP.md` §5.2 (Cutback: app chiara a fondo menta, schede bianche arrotondate, accento arancio, barra in basso col
pulsante centrale; social verde scuro + arancio, maiuscolo condensato, manichini 3D arancioni) e le convenzioni note di iTaktiki e
Tactical Pad (prato verde a strisce, dischi blu/rossi numerati) e delle dashboard SaaS (colonna con icone in riquadri, tessere KPI).

## Elementi della diagnosi trovati

| # | Elemento | Dove (schermata) | Quanto pesa | Proposta |
|---|---|---|---|---|
| D1 | **Campo verde acceso a strisce, dischi blu e rossi numerati** | editor (`x-board`), miniature in Oggi (`oggi-*`) e Lavagne (`lavagne-*`), player, presentazione, modalità campo, PDF, video | È la cosa più grande dello schermo nell'editor e l'unico colore pieno in Oggi | **cambia**: campo Trama predefinito per le lavagne nuove (I3, scelta a); l'attuale resta come stile «erba» |
| D2 | **Barlow Condensed 800 maiuscolo/stretto** | titolo di ogni pagina (40 px), titoli di sezione (16 px), voci della colonna (OGGI, TRAIN…), nome della squadra nella colonna, giorni e numeri della striscia di Oggi, cifre delle tessere, intestazione della partita in Squad, finestre (`Convocazione come immagine`), immagine della convocazione | 10 regole in `styles.css`, 23 in `ui.css`; ogni pagina | **cambia**: titoli, sezioni, finestre e colonna in un'altra voce (scelta b); condensato **tieni** solo per cifre grandi, giorni MD, banner, numeri di fase, cartelli video |
| D3 | Fondo scuro + accento caldo | tutta l'app (tema scuro predefinito) | Da lontano: grafite + ambra ≈ verde scuro + arancio dei social di Cutback | **tieni** ambra (vincolo); **cambia** l'atmosfera: grafite neutra o «carta» (decisione aperta sul tema predefinito); togliere le sfumature colorate in testa alle pagine (D9) |
| D4 | Colonna con icone dentro riquadri + nome in maiuscolo + riga sotto | colonna su computer (OGGI/TRAIN/SQUAD/BOARD/ASSISTENTE, ognuno con icona in un quadrato 36 px e sottotitolo), barra in basso del telefono (stesse icone in riquadri) | Cornice di ogni pagina | **cambia** (scelta d): colonna sottile solo testo con filetto del prodotto, o barra in alto; telefono senza riquadri |
| D5 | Tessere col numerone ed etichetta sotto | Oggi «Chi c'è» (4 / 0 / 0) e «La settimana» (644 UA, 0,4, 2ª); Settimana sotto il carico (nessun dato, 1,1, 2774); Statistiche di stagione; Admin | 20 usi di `<Stat>` in 4 file | **togli** da Oggi e Settimana (I5): il numero va accanto al disegno che spiega; **cambia** `Stat` nelle altre pagine in una riga di cifre tabellari (I7) |
| D6 | Segno obliquo prima di ogni titolo | `.tu-eyebrow::before` (breadcrumb) e `.tu-section-title::before` (ogni sezione) in tutte le pagine; anche davanti a «4 giocatori» in Rosa | Lo stesso segno 6–8 volte per pagina | **togli** davanti a titoli e breadcrumb; **tieni** dove marca qualcosa (fase, partita, ciclo corrente) |
| D7 | Icone `lucide-react` di serie | colonna, barra del telefono, pulsanti, ⌘K, assistente (11 file) | Riconoscibili come «quelle di default» | **cambia** le icone dei prodotti e 10–15 ricorrenti (I6); il resto **tieni** con il tratto dai token |

## Elementi nuovi, non nella diagnosi

| # | Elemento | Dove | Proposta |
|---|---|---|---|
| N1 | Striscia dei 7 giorni come fila di riquadri uguali (giorno, numero grande, MD tra lineette colorate, seduta con barretta RPE) | Oggi in testa, Settimana come griglia a 7 colonne | **cambia** (I5): è il posto naturale del «filo» (scelta c1); i colori MD restano come segni piccoli |
| N2 | Grafico del carico a colonne grandi con il valore sopra (MD in ambra scuro, previsto a contorno) | Oggi «La settimana», Settimana «Carico della settimana» | **tieni** la logica di `MicrocycleProfile` (firma 2.0); **cambia** la forma: da colonne a filo (I5) |
| N3 | Sfumatura radiale nel colore del prodotto in testa a ogni pagina (`styles.css` 1532) e nella testata della partita (`ui.css` 2043) | tutte le pagine | **togli**: è decorazione (`BRAND.md` §10 «sfumature solo per oscurare il campo o per il Faro») |
| N4 | Pulsante principale ambra tagliato in diagonale | «Apri la seduta», «Nuova lavagna», «Aggiungi giocatore», «Riproduci», «Condividi» | **tieni** (vincolo: una sola azione ambra, taglio `cut-md`) |
| N5 | Testata della partita in Squad: barra con filetto lilla, «U19 Prova contro Avversaria» in condensato 800, «tra 9 giorni» lilla condensato | Partite (`partite-*`), Risultato | **cambia** il titolo nella voce nuova; **tieni** il blocco come «banner» (è uno dei posti ammessi per il condensato) |
| N6 | Passi della partita (Convocazione / Distinta / Piano gara / Risultato) come quattro barre tagliate in diagonale | Partite | **tieni** (è «Regia» con funzione); verificare nella voce nuova |
| N7 | Schede di ciclo (Ciclo 1…13) come fila di riquadri; il segno del giorno di oggi (riga ambra verticale) **taglia la scritta** «C\|clo 6» | Stagione | **cambia** in I7: linea del tempo della stagione col filo; il segno di oggi non deve coprire il testo (difetto da correggere comunque) |
| N8 | Tabelle con pulsanti «Modifica» e «✕» su ogni riga, menu a tendina «Disponibile» in riga | Rosa, Convocazione | **tieni** la funzione; in I7 provare l'azione sulla riga intera (meno pulsanti ripetuti) |
| N9 | Nome della squadra nella colonna in maiuscolo condensato con icona persone in riquadro | colonna | **cambia** con D2/D4 |
| N10 | Immagine della convocazione: fondo quasi nero, titolo bianco condensato maiuscolo, data in ambra condensato, barra ambra in fondo | `x-convocazione-immagine` | **cambia** in I8 con il carattere scelto; il condensato resta per la data/ora come cartello |
| N11 | Editor della lavagna: pannelli con filetto ambra a sinistra e titolo, campo che riempie tutto, striscia delle fasi in basso tagliata | `x-board` | **tieni** la struttura Regia; **cambia** il campo (D1) e il titolo dei pannelli (D2) |
| N12 | Avvisi «Senza account…» / «Le lavagne sono salvate in questo browser» come riquadro con bordo | Rosa, Lavagne | **tieni** (servono); stile da rivedere in I7 come nota a margine |
| N13 | Pillola rossa «da allenare» con icona | Stagione › Visti in partita | **tieni** (stato con icona, regola §11) |

## Pagina per pagina

| Pagina | Elementi | Priorità |
|---|---|---|
| **Oggi** | D2 titolo e sezioni, D5 sei tessere, D6 sei segni obliqui, N1 striscia, N2 colonne, N3 sfumatura, miniature D1 | massima (I5): è la prima schermata |
| **Settimana** | D2, D5 tre tessere sotto il carico («nessun dato» a 36 px è il caso peggiore: una frase scritta come numero), N1 griglia, N2, D6 | massima (I5) |
| **Stagione** | D2, D6, N7 cicli e difetto del segno di oggi, barre della copertura (già «disegnate», tieni) | I7 |
| **Metodo e modello**, **Libreria** | D2, D6; libreria a 390 px lunghissima (16.660 px) | I7 |
| **Partite** (Squad) | N5, N6, D2, tabella della convocazione N8 | I7 |
| **Classifica**, **Squalifiche**, **Statistiche** | D2, D6, D5 in Statistiche | I7 |
| **Rosa**, **Calendario**, **Staff** | D2, D6, N8, N12 | I7 |
| **Lavagne** | D1 nelle miniature, D2, N12; scheda «+ Crea una lavagna» tratteggiata | I3 (miniature) e I7 |
| **Editor**, **player**, **presentazione** | D1, N11; condensato nei titoli dei pannelli e nei numeri dei dischi (i numeri restano condensati) | I3, I4 |
| **Seduta**, **modalità campo** | D2, miniature D1 | I4, I3 |
| **Colonna e barra del telefono** | D4, D7, N9 | I6 |
| **Export** (convocazione, cartelli, PDF) | N10, D1, D2 | I8 |

## Riepilogo

- **Togli:** tessere col numerone in Oggi e Settimana (D5), segno obliquo davanti ai titoli (D6), sfumature colorate in testa (N3),
  riquadri attorno alle icone della navigazione (D4).
- **Cambia:** campo predefinito (D1), voce dei titoli (D2), atmosfera del fondo (D3), navigazione (D4), icone dei prodotti (D7),
  striscia dei giorni e grafico del carico come filo (N1, N2), linea della stagione (N7), immagini esportate (N10).
- **Tieni:** ambra come unica azione (N4), «Regia» con funzione (passi, fasi, banner, Faro, Focus: N5, N6, N11), stati con icona
  (N13), condensato per cifre, giorni MD e banner.
- **Difetto trovato da correggere comunque:** il segno di oggi copre il nome del ciclo in Stagione (N7).
