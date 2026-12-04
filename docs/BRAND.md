# Trama Football: marchio e design system v2

> Stato: **approvato**. Identità 3.0 (atmosfera grafite e carta, campo Trama, Archivo) decisa il 3 dicembre 2026 (§13). Design system del 19 novembre 2026; nome, payoff e domini decisi il 20 novembre 2026 (§1, §9); linguaggio visivo «Regia» deciso il 20 novembre 2026 (§10).
> Fonte unica per tutte le app della suite: sostituisce come riferimento `brand/BRAND.md` del repo TrainMind
> (che resta per le icone di TrainMind classic). I valori diventano codice nel pacchetto `@trama/tokens` (vedi `docs/STATO.md`).
> Storia dei nomi: Mind → Mind XI (20/11 mattina) → **Trama** (20/11). «Mind» abbandonato perché nelle ricerche e sugli store
> appartiene alla salute mentale e `mindxi.com` è già registrato da terzi (giugno 2026).

---

## 1. Nomi e payoff

**Trama è la suite per chi allena e analizza il calcio**, e solo quella. Nome per esteso (marchio, dominio, store, documenti
legali): **Trama Football**. Nell'uso di tutti i giorni, nell'interfaccia e nei testi: **Trama**.

Perché Trama: le «trame di gioco» sono il linguaggio di chi allena, e la trama è il filo che lega settimana, lavagna e partita.
È italiano, ma finisce in vocale e si lega bene ai nomi inglesi delle app.

| Nome | Oggetto | Payoff | Colore dell'app | Prima |
|---|---|---|---|---|
| **Trama** (suite) | lo staff | «La settimana, la lavagna, la partita. Una trama sola.» | ambra `#E6AD46` | Mind XI |
| **Trama Match** | la partita, il video | «Novanta minuti di partita. Dieci per analizzarla.» ⚠️ | ambra `#E6AD46` | MatchMind / Mind Match |
| **Trama Train** | la settimana | «Il tuo metodo, non una stagione preconfezionata.» | verde campo `#4DB582` | TrainMind / Mind Train |
| **Trama Board** | la lavagna | «Dalla lavagna al video per la squadra in un minuto.» ⚠️ | azzurro `#3FB8E6` | BoardMind / Mind Board |
| **Trama Squad** | la squadra | «Sai chi c'è prima di venerdì.» | lilla `#C98BD9` | ClubMind / Mind Squad |

⚠️ I payoff con un tempo (dieci minuti, un minuto) si pubblicano **solo dopo averlo misurato** sul prodotto vero; fino ad
allora sul sito si usa la versione senza numero («La partita analizzata, non solo guardata.», «Dalla lavagna al video per la squadra.»).

Frase di supporto per sito e presentazioni (non payoff): «Undici in campo. Uno che pensa.»

Perché questi payoff: dicono cosa ci guadagna l'allenatore, non cosa fa il software. Train attacca le stagioni preconfezionate
a pagamento dei concorrenti senza nominarli; Squad evita la promessa «niente più WhatsApp», già usata da altri.

Regole:
- le app si chiamano sempre **Trama + funzione** (funzione in inglese), mai «Mind Match», «MatchMind», «BoardMind» nei testi
  pubblici, nell'interfaccia e negli store;
- **«Club» è solo il nome del piano** per le società (piani: Free, Pro, Coach, Club), mai di un'app;
- i nomi vecchi restano dove servono nel codice e nei documenti storici: repo `mind` e `matchmind` (rinominati `trama` e `trama-match` il 22/11), pacchetti `@trama/*` e
  `board-*`, cartelle. Rinominarli non porta nulla all'utente: si valuta solo se un giorno il codice diventa pubblico;
- un'eventuale app per lo scouting seguirebbe la stessa regola (Trama Scout, blu `#5B97FF`);
- prima di comprare domini e depositare il marchio serve la ricerca su UIBM/EUIPO (§9).

Gli altri progetti di Stefano (BuroMind, HDRCasa, Campaign Studio) **non** fanno parte del marchio: possono usare la
stessa base tecnica (token, componenti, caratteri) con identità propria. BuroMind va rinominato senza «Mind».

## 2. Principio dei colori

**L'ambra è Trama.** È il colore della partita, l'unico che passa da un'app all'altra, ed è il colore dell'azione principale
in tutte le app. Il colore dell'app compare solo nell'icona, nel logo e in piccoli segni di riconoscimento.

Perché l'ambra (decisione del 19/11/2026):
- sul campo i colori sono già presi (prato verde, squadra A blu, squadra B rossa): un'azione blu si confonde con la squadra A,
  una verde col prato; l'ambra si stacca da entrambi e dai pannelli scuri;
- è già della suite (cursore e selezione di MatchMind, la partita nell'icona di TrainMind, l'editor di BoardMind);
- distingue dal blu generico del software e dal rosso dei concorrenti; su scuro richiama trofeo e riflettori;
- sui social campo verde + cartelli ambra è riconoscibile a colpo d'occhio.

## 3. Colori per ruolo

| Ruolo | Tema scuro | Tema chiaro | Note |
|---|---|---|---|
| Marca e azione principale (pieno) | `#E6AD46`, testo sopra `#1D1503` | `#E6AD46`, testo sopra `#1D1503` | **mai** testo bianco sull'ambra |
| Ambra come testo o link | `#E6AD46` | `#76500A` (era `#8A5E0E`, 3.0) | sul chiaro l'ambra pieno non regge il contrasto del testo |
| Ambra al passaggio del mouse | `#F0BE60` | `#D49A30` | |
| Selezione sul campo, conferme | `#4DB582` | `#1D6A46` | anelli di selezione, «salvato» |
| Anello di focus (tastiera) | `#5B97FF` | `#2A62C9` | solo accessibilità, mai per azioni |
| Elimina, errori | `#F2615C` (pieno `#C93C37`, testo bianco) | `#C93C37` | |
| Avvisi | `#F08A3C` **con icona** | `#A14E0E` **con icona** | arancio, per non confondersi con l'ambra |
| Fondo | Grafite `#111213` (era Notte `#0F1215`) | Carta `#F2EFE7` (era Gesso `#ECEFE9`) | identità 3.0 (§13): neutro, senza la tinta blu |
| Pannelli | `#18191B` | `#FBFAF6` | pannelli flottanti al 92% con sfocatura dove supportata |
| Pannello rialzato | `#26272A` | `#ECE8DE` | |
| Superfici 1 / 2 / 3 (token 2.0, valori 3.0) | `#18191B` / `#1F2023` / `#26272A` | `#FBFAF6` / `#F3F0E8` / `#E9E5DA` | sezioni della pagina, righe rialzate, menu; `--trama-surface1…3` |
| Righe tra elementi (`rule`) | `#2B2C2F` | `#D9D3C5` | più quieta di `line`, che resta per i bordi |
| Linee e bordi | `#333539` (bordi dei campi `#6E7074`, ≥ 3:1) | `#CFC8B8` (bordi dei campi `#8A8473`) | |
| Testo | gesso `#ECEBE6` | inchiostro `#1D1C19` | |
| Testo secondario | `#B2B1AB` (≥ 8,5:1 sul fondo) | `#5B574E` | ≥ 4,5:1 su fondo e su tutte le superfici, verificato da un test |
| Recupero, informazione (`slate`) | `#8FA3B8` | `#4F6478` | mai per un'azione |
| Giorno partita (`match`) | `#E6AD46` | `#E6AD46` | alias dell'ambra di `accent`, per i segni dei giorni partita |

### Colori del campo (non sono colori dell'interfaccia)

| Elemento | Valore |
|---|---|
| Prato (disegno della lavagna) | `#3D8A4B`, strisce/scacchi `#44934F` / `#46964F` |
| Prato (sfondo di Trama Match) | `#14281A` |
| **Campo Trama** (3.0, §13: superficie `trama` di `board/4`, predefinita delle lavagne nuove e dei modelli dal 03/12) | prato `#14281A` senza strisce, linee gesso `#899589` (gesso al 55% sul prato, reso opaco perché gli incroci non si sommino) al 70% dello spessore, dischi piatti con anello gesso `#E8EEE4`: A azzurro `#7FB2F5`, B rosso `#D9502C`, jolly giallo pallido `#F5DF6E`, numeri `#0F1215` (`field.trama`, `TRAMA_TEAMS` in `board-core`); anche il campo del PDF del piano gara |
| Linee del campo | bianco gesso al 88–90% |
| Squadra A / B / jolly dello stile «erba» (lavagne salvate prima del 03/12; una squadra aggiunta a una lavagna non Trama prende questi) | blu `#2F6FDB` / rosso `#E4572E` / giallo `#F2C230` |
| Pastiglia dell'etichetta sopra il giocatore | `#F2C230`, testo scuro |
| Cartellino giallo / rosso | `#F5C518` / `#E5484D`, solo negli eventi di gara |

Regole: **mai l'ambra come colore di una squadra**; numeri ed etichette sui dischi sempre con contrasto WCAG ≥ 4,5:1
(nero sulle maglie chiare).

## 4. Caratteri

| Uso | Carattere | Pesi |
|---|---|---|
| Titoli di pagina e di sezione, navigazione, finestre, titolo e pannelli dell'editor, schede del player (3.0, §13, I4) | **Archivo** a larghezza piena (asse `wdth` 100%), come scritti, mai in maiuscolo | 680 (600 le schede) |
| Titoli nei canvas (cartello iniziale, formazione, avversario della convocazione) e nei PDF (seduta, lavagna, piano gara) (I4) | **Archivo** a larghezza piena; nei PDF il TTF statico 700 (`fonts/pdf/Archivo_700Bold.ttf`, jsPDF non legge l'asse) | 700 |
| Cifre grandi, giorni MD, banner, numeri di fase (3.0, §13) | **Archivo** al 62% di larghezza, cifre tabellari | 700–800 |
| Marchio, barre di regia (occhielli dei cartelli e dei PDF, banner numerato della fase), numeri sui dischi e testi sul campo, numero di fase e tempo nel player, cifre nei canvas e nei PDF, data e ora della convocazione | **Barlow Condensed** | 700, 800 |
| Tutto il resto dell'interfaccia, documenti, PDF | **Inter** | 400, 500, 600, 700 |
| Numeri tabellari, dati, codice | Inter con `font-variant-numeric: tabular-nums` (JetBrains Mono solo per codice) | |

Scala (token 2.0, 23/11; caratteri 3.0, 03/12; oggetto `type` e variabili `--trama-type-<livello>-size/-font/-weight/-line/-stretch/-tracking`):

| Livello | Dimensione | Carattere e peso |
|---|---|---|
| Titolo della pagina (`page`) | 40 px | Archivo 680, larghezza 100%, spaziatura −0,01em |
| Titolo di sezione (`section`) | 16 px | Archivo 680, larghezza 100% |
| Testo (`text`) | 14 px | Inter 400 |
| Etichetta (`label`) | 13 px | Inter 600 |
| Dati (`dataSm` / `dataMd` / `dataLg`) | 24 / 36 / 120 px | Archivo 700 / 750 / 800 al 62%, cifre tabellari |

Sempre inclusi nei pacchetti (`@fontsource`), **mai da CDN**. Negli export (video, PNG, PDF) si aspetta che i font siano
caricati prima di disegnare.

## 5. Forme e spazi

- Raggi: 6 px campi e pulsanti piccoli · 10 px pulsanti · 14 px pannelli · pillola (999 px) per titolo, velocità, didascalie.
- Nell'app della suite (dal 21/11, scelta di Stefano: niente «rettangoli con i bordi tondi»): pannelli, schede e voci di menù a spigolo vivo, senza cornice (una riga in alto; dal 03/12, I7, niente segno obliquo accanto al titolo); campi e pulsanti secondari a 3 px; barre e passi con il taglio diagonale di §10. I raggi qui sopra restano per l'editor della lavagna.
- Spaziatura su base 4 px (4, 8, 12, 16, 24, 32).
- Ombre: pannelli flottanti `0 10px 30px rgba(0,0,0,.35)`; modali `0 24px 60px rgba(0,0,0,.5)`.
- Bersagli di tocco ≥ 44 px su iPad.
- Tema scuro predefinito ovunque (dal 21/11 anche nell'app della suite: scelta di Stefano; confermato il 03/12 con l'identità 3.0, fondo grafite, §13); chiaro disponibile dal pulsante in fondo alla colonna dei prodotti (resta salvato nel browser), automatico in modalità campo e sempre sulla carta (`@media print` in `tokens.css`). La profondità del tema scuro viene dal colore del prodotto (`color-mix` sui token), mai da colori nuovi.

## 6. Icone e marchio

Icone delle app invariate rispetto al `BRAND.md` di TrainMind:
- riquadro `#161A1F`, griglia 64, raggio 14, linee 3,5;
- (24/11, scelta di Stefano, sostituisce la nota del 23/11: nuove icone di Board e Squad, il marchio TRAMA resta com'è; Board nell'azzurro `#3FB8E6`, Squad nel lilla `#C98BD9`, ambra solo come accento; file `board-icon.svg`, `squad-icon.svg` e versioni `-mono` usate dalla colonna)
- dentro una forma presa dal campo: Trama Match il campo intero, Trama Train il cerchio di centrocampo come settimana a 7 spicchi
  (lunedì in alto), Trama Board la lavagnetta con un giocatore e la sua scia (pinza in alto, scia tratteggiata che porta all'anello ambra),
  Trama Squad la distinta (intestazione lilla, due righe di giocatori, l'ultima con il segno ambra),
  Trama Scout una lente;
- nome `TRAMA [FUNZIONE]` in Barlow Condensed 800 maiuscolo, la funzione nel colore dell'app;
- versione a un colore con `currentColor`.

Icone a tratto (Identità I6, 03/12): `packages/tokens/icons/line/`, griglia 24, tratto `icon.stroke` 1,75 (`--trama-icon-stroke`),
estremi arrotondati, solo `currentColor` (un test le controlla tutte). Le cinque app (`product-board`, `-train`, `-squad`, `-match`,
`-scout`) ridisegnano a tratto le forme scelte sopra (lavagnetta con la scia, cerchio a sette spicchi, distinta, campo, lente);
le ricorrenti sono `session` (il cinesino), `match` (il pallone), `callup`, `board`, `load`, `roster` (la maglia), `calendar`,
`exercise`, `principle`, `lineup`, `clip`, `rpe`, `today` (il nodo sul filo), `staff` (il fischietto). Tutto il resto resta
`lucide-react`, con lo stesso spessore dal token. Le icone a colori sopra restano per il sito e le icone delle app; la colonna
non le usa più.

Marchi di terzi: l'unico è il pulsante «Continua con Google» nella versione standard delle linee guida di Google (dal 24/11): fondo bianco, bordo grigio, testo scuro (`googleButton` in `tokens.ts`, variabili `--trama-google-*`) e la «G» con i suoi colori originali (`packages/tokens/icons/google-g.svg`); non si ricolora e non si usa altrove.

Marchio della suite (deciso il 20/11/2026 con il linguaggio «Regia», §10): `TRAMA` in Barlow Condensed **800 corsivo**
maiuscolo, testo `#1D1503` su un **blocco ambra** con il lato destro tagliato in diagonale (`cut-lg`); sotto, `FOOTBALL` in
Barlow Condensed 700 spaziato, su una barra tagliata allo stesso modo (`cut-md`): da I9 la grafite rialzata (`ui.dark.surface3`,
testo `textMuted`; prima Lavagna `#161A1F`, che sul fondo grafite spariva). Sul tema chiaro la barra di `FOOTBALL` è d'inchiostro
(`ui.light.text`, testo `ui.light.bg`). Versione corta (favicon, video): solo il blocco ambra con `T`, sul fondo grafite
(`ui.dark.bg`). I colori degli SVG in `packages/tokens/icons/` vengono dai token e un test lo controlla (`brand-svg.test.ts`),
insieme alle favicon dell'app e del sito, che sono copie del marchio.
Il filetto ambra della v2 è abbandonato: a metà altezza sembrava un testo barrato.

## 7. Video e social

- Cartello iniziale: nome della lavagna in Archivo 700 come scritto (da I4; prima Barlow Condensed 800 maiuscolo), occhiello di
  regia in Barlow con il trattino nel colore del club (ambra senza), stemma del club (Pro). Da I8: fondo grafite (`card.base`, appena
  tinto dal club), niente barra ambra lungo il bordo, marchio TRAMA piccolo in basso a destra. Stesso fondo e marchio per il cartello
  formazione e per la convocazione come immagine.
- Cartello formazione (I8): campo Trama (prato scuro senza strisce, linee di gesso). Dischi nel colore del club; senza colore del club
  i dischi sono quelli della squadra A del campo Trama, mai ambra.
- **Fotogramma e1** (I8, scelta e1; lavagne sul campo Trama, senza tribune): fondo grafite, campo rientrato con i margini, sopra
  l'occhiello (nome della squadra A, altrimenti «Trama Board») e il titolo in Archivo a sinistra; sotto il campo la striscia della
  fase: numero a due cifre in Barlow sul blocco chiaro e barra scura tagliata a destra, lunga quanto il testo, con la prima riga della
  didascalia in Archivo come scritta; sotto ancora il resto della didascalia in Inter; marchio TRAMA in basso a destra. Una
  didascalia di una sola riga troppo lunga va sotto intera e la striscia dice «Fase n». Vale per video e PNG, in ogni formato.
  Le superfici vecchie (erba a strisce, scacchi, carta) e le lavagne con le tribune tengono il fotogramma a tutto campo con la banda
  in basso «Regia».
- Social 9:16 (3.0, scelta e1): il fotogramma e1 in verticale; mai fondo verde con l'arancio. I tre modelli di riferimento
  (esercizio con regole, principio di gioco, azione da partita) escono da Board con `pnpm --filter board-demo social` in
  `docs/identita/social/` (video e copertina).
- Il marchio nei canvas è lo stesso dell'SVG (`wordmarkPaths` in `@trama/tokens`, con un test che li tiene uguali).
- Nel piano gratuito «Fatto con Trama Board» sta a destra dell'occhiello nel fotogramma e1 (in basso a destra in quello a tutto campo).
- Verticale 9:16 con il campo ruotato (squadra A verso l'alto).
- Profili social: `@tramafootball` (da verificare su Instagram, TikTok, YouTube prima dell'apertura).

## 8. Da fare per allinearsi

| Progetto | Cosa cambia |
|---|---|
| `mind` (Trama Board e futuri) | pacchetto `@trama/tokens` (variabili CSS, costanti TS, font, temi scuro/chiaro); editor e demo passano a Inter e ai token; stringhe dell'interfaccia (`it.ts`) con i nomi Trama |
| MatchMind | azioni da blu `--primary` ad ambra con testo scuro (verificare il contrasto); `--warn` ad arancio `#F08A3C`; usare i token di `@trama/tokens` quando pubblicato; nome visibile «Trama Match» |
| TrainMind classic | `tokens.css` aggiornato (Inter, ambra per l'azione principale); allineamento completo con lo scorporo |
| Sito ed ebook | stessi token; riferimento visivo nell'artifact «Mind» (Design System, https://claude.ai/artifact/2XNKoaVqnJEfNTXRkAUY2T), da rinominare in «Trama»; i valori del tema chiaro sono verificati sul contrasto AA |

## 9. Domini e marchio

Verifica del 20/11/2026 sui registri (RDAP Verisign per `.com`, Google Registry per `.app`):

| Dominio | Stato | Uso |
|---|---|---|
| **tramafootball.com** | **comprato** (23/11) | **dominio principale** (sito, email); per ora rimanda all'app |
| **tramafootball.app** | **comprato** (23/11), **attivo** | app web: `https://tramafootball.app` (Vercel, DNS su Cloudflare) |
| tramacalcio.com, tramacalcio.app | liberi | difensivi, redirect al principale; utili per le ricerche in italiano («trama calcio») |
| tramacoach.com, tramacoach.app | liberi | difensivi, facoltativi |
| trama.com, trama.app, trama.dev, tramaapp.com, gettrama.com | occupati | `trama.app` è uno strumento per storie interattive, altro settore |
| `.it` | **non verificati** (registro non raggiungibile) | controllare tramafootball.it e tramacalcio.it su nic.it |

Perché «Trama Football» e non «Trama Coach»: copre tutto lo staff (anche analisti e società, non solo l'allenatore), sta bene con
i nomi inglesi delle app, e «coach» è già in mezzo a molti concorrenti (YouCoach, easy2coach…). «Trama Coach» si leggerebbe come
il nome di un'app in più.

Prima di comprare e di pubblicare:
1. ricerca di anteriorità su UIBM ed EUIPO per «Trama» e «Trama Football» nelle classi 9 (software), 41 (formazione, servizi
   sportivi), 42 (SaaS). «Trama» da solo è una parola comune e potrebbe avere precedenti nel software: il deposito si fa sul
   marchio composto o figurativo;
2. verifica dei `.it` e dei profili social `@tramafootball`;
3. acquisto in blocco di tramafootball.com/.app + tramacalcio.com/.app (+ `.it` se liberi).

## 10. Linguaggio visivo: «Regia»

> Deciso il 20/11/2026 tra tre direzioni (lavagna da spogliatoio, regia TV, quaderno tecnico) disegnate nel canvas
> «Trama: direzioni visive» (https://claude.ai/artifact/JbGW62c1uzTDJghpDtNeZi, riga B). Prima applicazione: la pagina
> d'accesso di Trama Board.

Trama parla come la grafica di una partita in TV, ma ogni elemento di regia corrisponde a una funzione vera del prodotto
(fasi, Faro, Focus, scie, tempo): **niente decorazione di regia senza funzione**.

| Elemento | Regola |
|---|---|
| Barre | blocchi pieni con il **lato destro tagliato in diagonale** (token `cut`: `sm` 8 px, `md` 12 px, `lg` 22 px; CSS `clip-path: polygon(0 0, 100% 0, calc(100% - var(--trama-cut-md)) 100%, 0 100%)`). Una barra con un dato si compone di due pezzi affiancati: blocco corto chiaro o ambra (numero, marchio) + barra Lavagna (testo) |
| Pulsante principale | ambra pieno, testo `#1D1503`, taglio `cut-md`, niente raggio. Pulsanti secondari, campi di testo, interruttori e controlli piccoli restano con i raggi di §5 |
| Pannelli flottanti | testata come una barra (filetto ambra verticale a sinistra + titolo in Barlow Condensed 800 maiuscolo), corpo Lavagna al 92% |
| Riquadro di fase | numero della fase su blocco chiaro (`#F2F4F6`, testo `#0F1215`) + barra con nome della fase e durata in ambra; è lo stesso del banner numerato dei video |
| Linea del tempo | barra unica tagliata, fasi come segmenti; la fase corrente chiara con una riga ambra in basso; tempo in Barlow Condensed con cifre tabellari |
| Campo | nelle app sempre visto dall'alto. **In prospettiva solo** per sito, social, pagina d'accesso e cartelli dei video, con oscuramento verso il bordo per la leggibilità |
| Effetti | Faro (cono di luce, resto scurito), Focus (anello ambra, anche pulsante), scie tratteggiate: sono il linguaggio del marchio anche nel marketing |
| Tipografia | Barlow Condensed 800 corsivo solo per il marchio e i blocchi ambra; titoli in Archivo (dal 03/12, §13; prima Barlow Condensed 800 dritto); cifre, giorni MD e banner in Archivo al 62%; corpo Inter; dimensioni dalla scala di §4 |
| Pagina d'accesso | (23/11, scelta di Stefano) sotto i testi solo la «G» di Google sul suo disco bianco, senza pulsante ambra; «Continua con Google» resta come nome per i lettori di schermo e come suggerimento |
| Sfumature | solo per oscurare il campo sotto i testi o per il Faro; mai come decorazione |

Da evitare: punteggi, cronometri o loghi di emittenti finti; più di un blocco ambra grande per schermata; tagli diagonali su
tutto (le liste, le tabelle e i campi di testo restano dritti); campo in prospettiva dentro gli strumenti di lavoro.

## 11. Movimento e stati selezionati

> Deciso il 22/11/2026 con la revisione della Settimana di Trama Train (prima pagina rifatta così).

| Regola | Dettaglio |
|---|---|
| Libreria | Motion (`motion/react`) nelle app React; `MotionConfig reducedMotion="user"` attorno alla pagina, così con «riduci movimento» restano solo le dissolvenze |
| Quando | solo se spiega qualcosa: da dove arriva un elemento (pannello laterale), cosa è cambiato (settimana precedente/successiva che scorre nella direzione scelta, riquadro della seduta aperta che si sposta da una scheda all'altra), quanto vale un dato (barre del carico che crescono all'ingresso). Niente dissolvenze su ogni blocco, niente elementi che pulsano |
| Durate | token `motion` (2.0, 23/11): pannelli 240 ms (`--trama-motion-panel`), spunte e piccoli cambi 180 ms (`--trama-motion-tick`); curva d'uscita rapida `[0.22, 1, 0.36, 1]` (`--trama-motion-ease`); molla (`motion.spring`) solo per i riordini e ciò che segue la mano |
| Cosa si anima | solo `transform` e `opacity` |
| Stati selezionati | interruttori, schede, voti e gruppi selezionati in gesso su scuro e inchiostro su chiaro (`.on`), mai ambra pieno: l'ambra pieno è l'azione principale (§2) |
| Colore degli stati | nei conteggi il colore dice lo stato (verde selezione = disponibili, arancio avviso = limitati, rosso = fuori, grigio se zero), mai l'ambra come bordo decorativo |
| Riga sopra il titolo | colore del prodotto mescolato con il testo (62% su scuro, 45% su chiaro) per restare ≥ 4,5:1 anche con l'ambra e il verde |
| Pagina d'accesso | il **campetto animato, leggero** (scelta finale di Stefano il 22/11, dopo aver provato il Faro sulla lavagna e una freccia sola): all'apertura la telecamera parte dall'alto e in 1,2 s si inclina nella vista da partita; poi il motore della lavagna gioca una volta un'azione corta (`apps/web/src/login/action.ts`: 5 nostri e 3 avversari, portiere → 4 → 6 → lancio sul 7 → cross per il 9, frecce che si disegnano, Focus finale sul 9) e resta fermo sull'ultimo fotogramma; mai in ciclo. Campo al 72% di opacità, sotto la pagina. Con «riduci movimento»: campo inclinato e ultimo fotogramma, fermi. Il campo si centra con il CSS, mai con una traslazione dopo la prospettiva (sposterebbe il punto di fuga) |
| Pillole, spunte, selezioni | le pillole (`.badge`) sono neutre: colore solo per uno stato (ok verde, avviso arancio con icona, errore rosso); caselle di spunta e radio in verde selezione; giocatore selezionato sul campo con l'anello verde; bordi e filetti decorativi nel colore del prodotto (`--prod`), mai ambra. L'ambra resta per l'azione principale, la partita, il ciclo e il giorno correnti nelle linee del tempo |
| Avvisi ripetuti | un avviso uguale su molte righe diventa un solo avviso in cima con il conteggio; nelle righe resta un'etichetta discreta |
| Pannello laterale | i dettagli (la seduta) si aprono in un pannello a destra largo `clamp(520px, 46vw, 720px)`, a tutto schermo sotto i 900 px; non è modale: ciò che c'è accanto resta cliccabile, Esc chiude e il fuoco torna alla scheda |

## 12. Componenti (`@trama/ui`)

> Piano 2.0, T3 (23/11/2026). Catalogo con dati inventati: `apps/board-demo/catalog.html` (temi scuro e chiaro); ogni blocco ha uno screenshot di controllo (`pnpm --filter board-demo catalog`).

| Gruppo | Componenti |
|---|---|
| Base | `Button` (principale ambra tagliato, secondario, quieto, pericolo), `ButtonLink`, `IconButton`, `TextLink`, `Field`, `Input`, `TextArea`, `Select`, `DateField` (gg/mm/aaaa), `NumberStepper`, `Switch`, `Segmented`, `Tabs`, `Menu`, `Dialog`, `ConfirmDialog`, `TextDialog`, `Drawer`, `Toast` |
| Struttura | `PageHeader`, `Section`, `ListRow`, `DataTable` (blocchi sotto i 640 px), `Stat`, `Notice`, `EmptyState`, `FormGrid`, `FieldRow` |
| Calcio | `MicrocycleProfile` (previsto come contorno, svolto pieno, partita in ambra), `PitchThumb` (dal motore della lavagna), `PlayerNumber`, `StatusDot`, `MatchSteps`, `DurationBar` |

In più (T4): `CommandPalette` (⌘K) e `SaveIndicator` (lo stesso indicatore ovunque una pagina si salva da sola: pallino verde salvato, arancio in corso, rosso errore).

Guscio (T4): colonna con la squadra attiva in cima (icona e segno in gesso, non ambra), «Cerca» con ⌘K, poi i prodotti; nessun pulsante flottante sopra i contenuti (l'assistente è una colonna fissa a destra); conferme brevi con i messaggi in sovrimpressione in basso al centro, sopra la barra sul telefono.

Regole: stili solo dalle variabili `--trama-*` e classi con il prefisso `tu-` (test in `packages/ui`); icone `lucide-react` (tratto 2); nessuna etichetta in maiuscolo tranne marchio e giorni MD; selezioni in gesso/inchiostro, mai ambra; Esc chiude ogni livello e il fuoco torna dove era.

## 13. Identità 3.0

> Decisa il 3 dicembre 2026 da Stefano sulla tavola I1 (`apps/board-demo/identita.html`, schermate in `docs/identita/tavola/`,
> piano `docs/PIANO_IDENTITA.md`; il piano la chiamava §11, numero già usato). Combinazione K1 «Notte». Obiettivo: una schermata di
> Trama si riconosce **senza logo** accanto a Cutback, iTaktiki e a una dashboard qualunque.

| Scelta | Decisione | Perché |
|---|---|---|
| Atmosfera | **grafite** scuro predefinito (`#111213`, testo gesso `#ECEBE6`); chiaro **carta** (`#F2EFE7`, inchiostro `#1D1C19`) dal pulsante del tema, sulla stampa e nei PDF | neutro: niente tinta blu né verde d'ambiente, così l'ambra resta l'unico colore che parla; la carta è il foglio dell'analista |
| Campo (a1 «notte») | prato `#14281A` (lo stesso di Trama Match), niente strisce, linee gesso sottili, dischi piatti con anello; A chiara, B scura (`field.trama`). Predefinito delle lavagne nuove da I3; quello di oggi resta come stile «erba» | lega app, lavagna e video della partita in un'immagine sola; il campo verde a strisce con dischi blu e rossi è di tutti. Misurato il 03/12: il campo di oggi ha i numeri sul blu a 4,0:1 e A/B dello stesso grigio, il nuovo passa (≥ 4,6:1, A/B 1,9:1 in grigio) |
| Titoli (b3) | **Archivo** (OFL, `@fontsource-variable/archivo`, asse della larghezza): titoli, sezioni, navigazione e finestre a larghezza piena, peso 680, mai in maiuscolo; cifre grandi, giorni MD, banner e numeri di fase al 62% | una famiglia sola per testo e numeri: toglie l'aria da «grafica sportiva» ai titoli senza perdere il condensato dove lo usa la TV. Barlow Condensed resta solo per il marchio, le barre di regia e, finché I4/I8 non li spostano, canvas ed export |
| Oggi (c1 «il filo») | la settimana come una linea continua da lunedì alla partita: sedute come nodi, carico come altezza del filo (previsto tratteggiato, svolto pieno), partita come nodo ambra; sotto solo le cose da fare (I5, fatto: `MicrocycleProfile` su Oggi e Settimana) | «Trama» è il filo che lega settimana, lavagna e partita; i dati si disegnano, niente tessere col numerone |
| Navigazione (d1) | colonna sottile con icona e nome (icona nel colore dell'app, dal 04/12 su richiesta di Stefano; prima solo testo), nomi in minuscolo, il colore dell'app come filetto accanto alla voce attiva; telefono: barra in basso senza riquadri attorno alle icone (I6, fatto: larghezza `frame.rail` 232 px, 208 fino al 04/12, nessuna icona sul computer, sul telefono le icone a tratto con il filetto in alto) | la colonna con icone in riquadri è la cornice di ogni gestionale |
| Social (e1) | export 9:16 di Board su fondo grafite con il campo Trama, cartello in Archivo, banner numerato, Faro, marchio piccolo (I8) | «quello che vedi lo fai tu»; lontano dal verde con l'arancio dei concorrenti |

Regole che si aggiungono:
- Il condensato (Archivo al 62% o Barlow) solo nei posti ammessi: cifre grandi, giorni MD, banner, numeri di fase, cartelli video, marchio. L'elenco chiuso è un controllo dell'e2e dell'app dal 03/12 (I4, `CONDENSED_OK` in `apps/web/e2e/app.mjs`: pagine a 390 e 1280 px, editor e player con i loro shadow DOM); un componente fuori elenco fa fallire la prova.
- Nessuna sfumatura colorata in testa alle pagine e nessun segno obliquo davanti ai titoli (inventario I0, N3 e D6): il segno resta dove marca una fase, la partita o il ciclo corrente. Fatto in I7 il 03/12 (sezioni, occhielli e pannelli senza segno; testata della partita e pannelli senza sfumature né ombre).
- Le cifre stanno in riga accanto alla loro etichetta (`Stat` e `StatGrid` dal 03/12: numero in Archivo al 62% e 24 px, etichetta a destra, il tono come pallino), mai come tessera col numerone; le informazioni (`Notice` e `.notice`) sono note a margine con un filetto, solo avvisi ed errori hanno il riquadro.
- Nessun fondo colorato d'ambiente: il giorno di oggi nella settimana ha solo il filetto in alto del colore dell'app.
- Lavagne già salvate: tengono il loro aspetto (`surface` e colori delle squadre). Fatto in I3 il 03/12: superficie `trama` in `board/4`, migrazione 3 → 4 che cambia solo la versione, test; nell'editor «Trama» è la prima superficie e quella di prima resta «erba». Le importazioni di lavagne da TrainMind restano a strisce; i disegni degli esercizi fatti dagli schemi (esercizi base, schemi di TrainMind, disegni indovinati dal testo) partono dal campo Trama dal 03/12 (I7, `fromTrainMind(…, { surface: "trama" })`).
- I candidati non scelti restano solo nella tavola (`packages/tokens/src/identity-draft.ts`, che nessuna app legge).
