# Trama: piano dell'identità visiva (3.0)

Stato al 03/12/2026, su `trama` (`d84cf0c`) e `trama-match` (`ceb008f`). Origine: confronto con Cutback e con le altre app per
allenatori (`docs/ROADMAP.md` §5). Viene dopo il piano 2.0 (T1–T11) e il piano estetico (E1–E8), entrambi chiusi: quelli hanno reso
l'interfaccia **coerente**, questo la rende **riconoscibile**. Lo stesso file sta in `docs/` dei due repo: ognuno esegue i suoi blocchi.

> **Chiuso il 03/12/2026**: I0–I9 in `trama`, IM1–IM3 in `trama-match` (PR trama-match #49, #50, #51). Resta il controllo di IM1–IM3
> nella finestra del Mac (`trama-match/docs/STATO.md`).

## Obiettivo

Staccare Trama in modo netto dal «template delle app di calcio»: una schermata di Trama, messa accanto a una di Cutback, di iTaktiki
e di una dashboard SaaS qualunque, si deve riconoscere **senza logo**. Principio di Stefano (03/12): non serve essere i primi, serve fare
le cose meglio.

Blocchi I e IM: solo aspetto e presentazione. Nessuna funzione, rotta, dato, RPC o scorciatoia cambia. I blocchi U (in fondo) sono
miglioramenti d'uso e partono dopo I5.

## Diagnosi: cosa oggi è template

Dalle schermate di `main` (Oggi, Settimana, editor della lavagna, telefono) e dal confronto con Cutback (sito e @cutback.it):

| Elemento | Dove in Trama | Chi altro lo fa | Problema |
|---|---|---|---|
| Campo verde acceso, strisce, dischi blu e rossi numerati | Board, miniature in Oggi, export, piano gara | Cutback (reel), iTaktiki, Tactical Pad, quasi tutte | È la prima cosa che si vede sui social e in Oggi, ed è uguale a tutti |
| Maiuscolo condensato pesante (Barlow Condensed 800) | titoli di pagina, colonna, numeri, giorni | Cutback social, gran parte della grafica sportiva | Dice «sport» e basta: non dice «analisi» né «Trama» |
| Fondo scuro + accento caldo | tutta l'app | Cutback social (verde scuro + arancio) | Da lontano le due grafiche si confondono |
| Colonna con icone dentro riquadri + etichette maiuscole | navigazione su computer, barra in basso su telefono | ogni dashboard SaaS | Cornice da gestionale, non da strumento tecnico |
| Tessere con numerone ed etichetta sotto | Oggi («4 disponibili», «644 UA»), Settimana | ogni dashboard | Dati elencati, non disegnati (va contro la regola 2.0) |
| Segno obliquo ambra prima di ogni titolo di sezione | ovunque | — | Ripetuto su tutto, non segnala più nulla |
| Icone `lucide-react` di serie | ovunque | migliaia di app | Riconoscibili come «quelle di default» |

**Cosa è già nostro e resta:** profilo del microciclo (firma 2.0), riquadro di fase e banner numerato (dai video di Match), Faro e Focus,
taglio «Regia» usato con parsimonia, ambra come unica azione, marchio TRAMA del repo.

## Principi

1. **Il campo è il marchio.** Esiste un «campo Trama» riconoscibile senza logo: nell'app, nelle miniature, nei video, nei PDF, in Match.
2. **Il filo.** «Trama» è il filo che lega settimana, lavagna e partita: dove i dati sono legati nel tempo si disegna una linea continua
   (giorni → partita, fasi → azione), non una fila di tessere.
3. **Dati da analista, non da dashboard.** Grafici sottili, cifre tabellari, annotazioni accanto al dato; niente tessere col numerone.
4. **Tipografia editoriale.** Il maiuscolo condensato resta solo dove lo usa la TV: banner, numeri di fase, cifre grandi, cartelli video.
   Titoli e navigazione cambiano voce.
5. **Atmosfera neutra, un colore che parla.** Fondo grafite (scuro) o carta (chiaro), mai verde come colore d'ambiente; l'ambra è
   azione e partita; i colori delle app solo come segni piccoli.
6. **Niente decorazione senza funzione** (`BRAND.md` §10, invariata).

## Vincoli

- **Restano decisi:** nome e payoff, marchio TRAMA (versione del repo, 24/11), ambra `#E6AD46` come azione con testo scuro, Inter per il
  corpo, colori delle app (Board `#3FB8E6`, Train `#4DB582`, Squad `#C98BD9`), sostanza del linguaggio «Regia» (fasi, Faro, Focus,
  banner), una sola azione ambra per schermata, contrasto ≥ 4,5:1, bersagli ≥ 44 px (56 in campo), regole dei token e `styles-budget.json`.
- **Si decidono con la tavola I1:** carattere dei titoli, campo predefinito, impaginazione di Oggi e Settimana, navigazione, icone dei
  prodotti, grafica social.
- Ogni scelta entra **prima** in `docs/BRAND.md` (§13 «Identità 3.0»: la §11 era già «Movimento»), poi nel codice.
- Caratteri nuovi: solo licenza OFL o equivalente, da `@fontsource`, mai da CDN; servono anche in TTF per i PDF (jsPDF) e caricati prima
  di disegnare canvas ed export. Niente `ctx.filter` né `ctx.letterSpacing` (WKWebView).
- Lavagne già salvate: tengono il loro aspetto. Un nuovo valore di `surface` = nuova versione `board/4` con migrazione e test
  (`CLAUDE.md`); il documento `board/2` che scrive Match resta valido.
- Corsie parallele (`ROADMAP.md` §0, v3): questa corsia possiede `packages/tokens`, `packages/ui`, `styles.css` e l'aspetto delle pagine; I3 si coordina con la corsia Board su `board-render`.

## Blocchi del repo `trama`

| PR | Contenuto | Uscita | Sessioni |
|---|---|---|---|
| I0 | Inventario e confronto | `docs/identita/inventario.md` con ogni elemento classificato tieni / cambia / togli | 1 |
| I1 | Tavola delle alternative | `apps/board-demo/identita.html`; **stop per la scelta di Stefano** | 1–2 |
| I2 | Token e `BRAND.md` §13 | valori scelti nel codice, `pnpm sync:match`, test di contrasto verdi | 1 |
| I3 | Campo Trama | campo nuovo predefinito per le lavagne nuove, miniature, export | 2 |
| I4 | Tipografia | titoli e navigazione nel carattere scelto, condensato solo nei posti ammessi | 1–2 |
| I5 | Oggi e Settimana | il filo della settimana al posto delle tessere, nessun dato perso | 2 |
| I6 | Navigazione, cornice e icone dei prodotti | colonna e barra del telefono nuove, icone disegnate per Trama | 1–2 |
| I7 | Giro delle altre pagine | Squad, Rosa, Libreria, Stagione, Lavagne con la lista «anti-template» | 2 |
| I8 | Export e social | cartelli, banner, convocazione, PDF e tre modelli social dal prodotto vero | 1–2 |
| I9 | Accesso e pagina della suite | login, favicon, manifest, `theme-color` | 1 |

### I0 — Inventario e confronto
- Giro di schermate di tutte le pagine (`SHOTS`, 1280 e 390 px, scuro e chiaro) in `docs/identita/prima/`.
- Riferimenti esterni in `docs/identita/riferimenti/`: sito di Cutback (cutback.it), editor e sito di iTaktiki, due dashboard SaaS
  qualunque. Solo per confronto interno, mai nel prodotto né nel repo pubblico.
- `inventario.md`: per pagina, gli elementi della diagnosi trovati (con la schermata) e la proposta tieni / cambia / togli.
  Elementi nuovi non in diagnosi: aggiungerli.

### I1 — Tavola delle alternative
Pagina statica nel catalogo (`apps/board-demo/identita.html`), con componenti e dati di prova veri, **mai** nell'app. Per ogni scelta
2–3 alternative affiancate, sempre con l'attuale come riferimento:

| Scelta | Alternative da disegnare |
|---|---|
| **a. Campo** | a1 «notte»: prato quasi nero-verde (il `#14281A` di Match), niente strisce, linee gesso sottili, dischi piatti con anello · a2 «carta tattica»: fondo osso o grafite, linee a inchiostro, squadre come pieno e vuoto (leggibile anche stampato) · a3 attuale desaturato |
| **b. Titoli** | b1 solo Inter (Display/Tight) 600–700 in minuscolo, condensato solo per cifre e banner · b2 e b3 due grotesk OFL con carattere proposti da Claude Code con il motivo (non i soliti già visti ovunque) · in tutte: cifre tabellari, condensato per i numeri grandi |
| **c. Oggi** (computer e telefono) | c1 «il filo della settimana»: una linea continua da lunedì alla partita, sedute come nodi, carico come altezza o spessore del filo, partita come nodo ambra, sotto solo le cose da fare · c2 «foglio del giorno»: impaginazione da giornale, la seduta di oggi come documento, prontezza e note a margine · c3 attuale ripulito |
| **d. Navigazione** | d1 colonna sottile solo testo, colore dell'app come filetto · d2 barra in alto con i prodotti come schede · telefono: barra in basso senza riquadri attorno alle icone |
| **e. Social 9:16** | un esercizio di Board esportato con a1 e con a2, banner numerato e Faro; vietato fondo verde + arancio (Cutback) |

Ogni alternativa passa contrasto e bersagli. In fondo alla tavola: le combinazioni coerenti (al massimo tre) affiancate a una schermata
di Cutback e di iTaktiki, per il test «riconoscibile senza logo». Fine del blocco: Claude Code **si ferma** e chiede la scelta.

### I2 — Token e `BRAND.md`
- `BRAND.md` §13 «Identità 3.0» (fatto il 03/12) con le scelte e il perché; §3, §4, §7 e §10 aggiornate dove cambiano.
- `packages/tokens/src/tokens.ts`: campo Trama (`field.trama.*`), carattere dei titoli, ruoli tipografici (`display` solo per cifre e
  banner), eventuali superfici nuove; `build:css`; `pnpm sync:match`.
- Schermate del catalogo rifatte con `UPDATE=1` dopo averle guardate.

### I3 — Campo Trama
- `board-render`: stile del campo scelto come predefinito delle **lavagne nuove**, delle miniature (`PitchThumb`) e del piano gara;
  le lavagne salvate tengono il loro `surface`. Se serve un valore nuovo di `surface`: `board/4` + migrazione + test, schema esportato.
- Dischi, numeri, frecce, zone, Faro e Focus verificati sul campo nuovo (contrasto `readableOn` ≥ 4,5:1, squadre A/B/jolly distinguibili
  anche in scala di grigi).
- Editor: campo nuovo come predefinito, quello vecchio tra gli stili («erba»).
- Accettazione: test della lista di forme e del rendering verdi; export MP4/PNG/PDF dello stesso documento uguale tra anteprima ed export.

### I4 — Tipografia
- Titoli di pagina, sezioni, colonna, finestre, editor (shadow DOM di `<trama-board-editor>`), canvas (cartelli, convocazione) e PDF
  nel carattere scelto; condensato solo per banner, numeri di fase, cifre grandi, cartelli video.
- Controllo nuovo nell'e2e: elenco chiuso dei componenti che possono usare `display`; fuori elenco fallisce.

### I5 — Oggi e Settimana
- Oggi nella direzione scelta (c1 o c2): stessi dati di oggi (seduta, da fare, prossima partita, chi c'è, carico, da allenare, lavagne
  recenti), nessuna tessera col numerone; i numeri stanno accanto al disegno che spiegano.
- Settimana: il profilo del microciclo diventa il filo (stessa logica, `MicrocycleProfile`), giorni e partita legati.
- Accettazione: e2e di Oggi e Settimana invariato nei contenuti (stesse voci trovate), una sola azione ambra, telefono a 390 px senza
  scorrimento orizzontale.

### I6 — Navigazione, cornice e icone
- `rail.tsx` e la barra del telefono nella direzione scelta; ⌘K, assistente e indicatore dei salvataggi (F5) invariati.
- Icone dei prodotti ridisegnate (Board, Train, Squad, Match, Scout) e 10–15 icone ricorrenti (seduta, partita, convocazione, lavagna,
  carico…) come SVG in `packages/tokens/icons/`, stesso tratto; il resto resta `lucide-react` con lo spessore dai token.

### I7 — Giro delle altre pagine
Squad (convocazione, distinta, risultato, statistiche, classifica), Rosa, Calendario, Libreria, Stagione, Metodo e modello, Lavagne:
lista «anti-template» (sotto) applicata pagina per pagina, schermate prima e dopo.

### I8 — Export e social
- Cartello iniziale, banner numerato, cartello formazione, convocazione come immagine (F1), PDF della seduta e del piano gara, miniature:
  campo e carattere nuovi.
- Tre modelli social di riferimento, esportati **da Board stesso** (non montati fuori): esercizio con regole, principio di gioco,
  azione da partita («Da partita a lavagna»), in 9:16, in `docs/identita/social/`. È la risposta a «quello che vedi lo fai tu».

### I9 — Accesso e pagina della suite
Pagina d'accesso, favicon, icone del manifest, `theme-color` dal fondo nuovo (`tramaHtml`, nessun colore a mano).

## Blocchi del repo `trama-match`

| PR | Contenuto | Uscita | Sessioni |
|---|---|---|---|
| IM1 | Token e titoli dopo `pnpm sync:match` | Gare, Gara, Analisi, Editor col carattere nuovo, `tokens.test.ts` verde | 1 |
| IM2 | Campo Trama nei disegni 2D | `TopDownView`, mappe del report (`pitchDraw.ts`), cartello formazione sul campo nuovo | 1–2 |
| IM3 | Copertina e intestazioni del report PDF | PDF con carattere e campo nuovi (TTF incluso) | 1 |

Vincoli: funziona offline, da vedere nella finestra del Mac (WKWebView) prima del merge; test di `analysis/`, `ai/`, `editor/` e test
d'oro delle maschere intatti; il video vero sotto le grafiche non cambia.

## Blocchi d'uso (dopo I5)

| PR | Contenuto | Uscita |
|---|---|---|
| U1 | Prima seduta da account vuoto | squadra → rosa → prima seduta pronta in meno di 5 minuti, misurato nell'e2e; stati vuoti che guidano |
| U2 | «Esporta per i social» in Board | un clic: 9:16, cartello, banner, campo Trama, marchio; anteprima prima dell'export |
| U3 | Esercizio dall'assistente partendo da una foto della lavagna | da valutare (Cutback lo fa): costo, privacy, qualità |

## Lista «anti-template» (ogni PR)

- nessuna tessera nuova con numerone ed etichetta sotto; i dati si disegnano
- condensato maiuscolo solo nei posti ammessi (controllo e2e di I4)
- nessun verde come fondo d'ambiente; ambra solo azione e partita
- nessuna icona dentro un riquadro colorato come decorazione
- segno obliquo solo dove marca qualcosa (fase, partita), non davanti a ogni titolo
- nella descrizione della PR: schermata prima e dopo accanto a una di Cutback o iTaktiki

## Lista di controllo di ogni PR

- e2e e test del pacchetto verdi; contrasto ≥ 4,5:1 e bersagli ≥ 44 px misurati
- schermate prima e dopo a 1280 e 390 px, tema scuro e chiaro
- una sola azione ambra; nessun colore o carattere scritto a mano
- tastiera: Tab, Esc, focus blu visibile
- `styles-budget.json` abbassato o invariato; `docs/STATO.md` aggiornato

## Ordine

`I0 → I1 → (scelta di Stefano) → I2 → I3 ∥ I4 → I5 ∥ I6 → I7 ∥ I8 → I9`. In `trama-match`: `IM1` dopo I2 e I4, `IM2` dopo I3, `IM3` dopo IM1.
Blocchi U dopo I5, nell'ordine U1 → U2 → U3.

Totale: 10 PR in `trama` + 3 in `trama-match`, 14–20 sessioni (U esclusi).

## Decisioni da prendere (Stefano)

1. ~~Quando su `main`~~: deciso il 03/12, una PR per blocco direttamente su `main` (la prova A1 non blocca più).
2. **Le scelte della tavola I1** (campo, titoli, Oggi, navigazione, social).
3. **Tema predefinito** (aperto dal 23/11): con l'identità nuova, scuro di base o chiaro «carta» di base?

## Avvio in Claude Code

Repo `trama`:
> Leggi `CLAUDE.md`, `docs/STATO.md`, `docs/BRAND.md`, `docs/ROADMAP.md` §5 e `docs/PIANO_IDENTITA.md`. Esegui I0 e poi I1: non
> cambiare l'app, lavora solo in `docs/identita/` e in `apps/board-demo/identita.html`. Quando la tavola è pronta, pubblica l'anteprima,
> fermati e chiedimi le scelte. Non andare oltre I1 senza la mia risposta.

Dopo la scelta:
> Le scelte sono: campo …, titoli …, Oggi …, navigazione …, social …. Scrivile in `docs/BRAND.md` §13 ed esegui I2, poi i blocchi
> nell'ordine di `docs/PIANO_IDENTITA.md`, una PR per blocco, lista anti-template e lista di controllo in ogni PR. A PR unita aggiorna
> `docs/STATO.md`. Fermati e chiedi se un caso non è coperto dal piano.

Repo `trama-match` (dopo I2 e I4 su `main` di `trama`):
> Leggi `CLAUDE.md`, `docs/STATO.md` e `docs/PIANO_IDENTITA.md`. Lancia `pnpm sync:match` dal repo `trama`, poi esegui IM1, IM2, IM3.
