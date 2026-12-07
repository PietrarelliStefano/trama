# Trama: roadmap della suite

> Stato: **v4** (4 dicembre 2026). Decisione di Stefano del 04/12: **beta chiusa a invito** (login con Google o email), social
> popolati con materiale creato dall'app, **decisione sul seguito nel primo trimestre 2027** (§0bis, corsie 8 e 9). La v3 del 03/12
> resta valida per le corsie 1–7.
>
> v3 (3 dicembre 2026). Decisione di Stefano del 03/12: la prova d'uso A1/A2 non blocca più nulla e si avviano **tutte** le
> attività, comprese quelle «in attesa» della v2 (vendita, sito, account dei giocatori, Club), su corsie parallele (§0). La v2 (24/11)
> metteva prima la prova e teneva in attesa vendita e giocatori; la v1 (20/11) è il riferimento delle fasi A–E (§2).
> §5 Concorrenti e posizionamento aggiunta il 3 dicembre 2026. Sempre il 03/12 Stefano ha fermato la vendita (corsia 4): per ora solo
> versioni beta gratuite; §3 resta il riferimento per quando si riaprirà.
> Lo stato reale del codice è in `docs/STATO.md`: questo documento dice **cosa viene prima e perché**, non a che punto siamo.
> Ritmo di riferimento: sviluppo serale e nel weekend con Claude Code; le durate sono indicative.

---

## 0. Ordine attuale (v3, dal 03/12/2026)

Al 03/12 sono chiusi il piano 2.0 (T1–T11), le criticità (C1–C8), l'estetica (E1–E8) e le funzionalità del repo `trama` (F1, F2, F3,
F5; F4 rimandato). La prova d'uso A1/A2 non è più una condizione: le note d'uso, quando arrivano, entrano come correzioni nella corsia
che tocca quella parte. Si lavora su **sei corsie parallele** (più la corsia 7, beta pubblica, aggiunta il 03/12 sera), una sessione di Claude Code per corsia, una worktree per sessione.

| Corsia | Repo | Cosa | Documento | Dipende da |
|---|---|---|---|---|
| **1 — Identità** | `trama` (+ IM in `trama-match`) | I0–I9, poi IM1–IM3 | `PIANO_IDENTITA.md` | scelta di Stefano dopo I1 |
| **2 — Board** | `trama` | editor: modelli di spazi (§7.3), riordino delle fasi col trascinamento, ritrazione delle frecce disegnate all'uscita della fase, Focus pulsante; export in un worker; foto del giocatore (Storage) | `BOARDMIND_PROGETTAZIONE.md`, `STATO.md` «Prossimi passi» | — |
| **3 — Match** | `trama-match` | F6 export verticale 9:16 e 1:1, F7 coda notturna tra più gare, F8 esporta e importa gara; poi licenze di modelli e fonti dati (prima della vendita di Match) | `PIANO_FUNZIONALITA.md` di `trama-match`, `ARCHITETTURA.md` | — |
| **4 — Vendita** | `trama` | **Ferma dal 03/12 (decisione di Stefano): per ora nessuna vendita, solo versioni beta gratuite.** Fatti V1–V5 (Paddle in sandbox, webhook, checkout, Board Pro, pagina dei piani), tutto spento senza `VITE_PADDLE_ENV`; V6–V7 (prezzi veri, produzione) e pacchetto Coach rimandati. Accesso dei tester con diritti manuali e coorti della beta (`BETA_ADMIN.md`) | `PIANO_VENDITA.md` (V1–V7), `TRAINMIND_SCORPORO.md` §12, `ARCHITETTURA.md` A13 | nuova decisione di Stefano per riaprire la vendita |
| **5 — Sito** | `trama` (`apps/site`) | `tramafootball.com`: home, piani, video dell'editor, lavagne condivise, **libreria pubblica** (§5.4), pagine per i motori di ricerca; finché la vendita è ferma niente prezzi né «Scegli Pro», solo accesso alla beta | `BOARDMIND_PROGETTAZIONE.md` §16.4, `ARCHITETTURA.md` | I2 della corsia 1 (token nuovi) |
| **6 — Giocatori e società** | `trama` | bozza di informativa e consensi; account giocatore e genitore; F3 RPE e benessere dai giocatori con Web Push; convocazione con risposta (§5.4); clip nelle sedute; poi piano Club | `PIANO_GIOCATORI.md` (G0–G5), `INFORMATIVA_BOZZA.md`; `TRAIN_STAGIONE_E_GIOCATORI.md` §8 e §12, `SQUAD_BASE.md`, `MATCH_TRAIN_COLLEGAMENTO.md` §6 | revisione del consulente privacy **prima dell'apertura** a utenti veri (il codice si fa prima, dietro i diritti spenti) |
| **7 — Beta pubblica** | `trama` (`apps/web`, `apps/site`, `supabase`) | beta gratuita come stato dell'app, senza pagina `/beta` né inviti: privacy e termini della beta con accettazione al primo accesso, accesso con link via email (prima scelta nei browser interni), provenienza `?da=` dal sito al tester, suite completa (Train, Squad base, Board) a ogni organizzazione nuova con diritti `beta`, sito con «Entra gratis» e senza prezzi | `PIANO_BETA_PUBBLICA.md` (blocchi 1–5), `BETA_ADMIN.md`, `PIANO_SITO.md` | rilettura dei testi legali da parte di Stefano prima di spingere sui social |
| **8 — Beta a invito** | `trama` (`supabase`, `apps/web`, `apps/site`) | accesso solo agli invitati (email nella dashboard admin), lista d'attesa per chi arriva senza invito, interruttore `access_mode` invito/aperta, sito con «Chiedi l'invito»; termini, link via email, `?da=` e diritti `beta` della corsia 7 restano | `BETA_INVITO.md` (blocchi 1–3) | — |
| **9 — Social dall'app** | `trama` (`trama-social`, Board) | reel e contenuti animati generati dalla grafica dell'app (formula «problema vero di campo → soluzione sulla lavagna → come si prepara in Trama»), U2 «Esporta per i social» in Board; invito all'azione «Chiedi l'invito» | `PIANO_SOCIAL.md` (documenti del progetto claude.ai «Sviluppo»), `PIANO_IDENTITA.md` U2 | corsia 8 blocco 3 (sito su invito) prima di pubblicare |

## 0bis. Beta a invito e decisione del primo trimestre 2027 (v4, dal 04/12/2026)

**Ondate.**
1. **Ondata 1 (dicembre 2026 – gennaio 2027):** 10–15 allenatori e analisti dell'agonistica invitati da Stefano (coorte `ondata-1`).
   Prima di invitarli: corsia 8 blocchi 1–2, prova del percorso d'accesso con il telefono, revisione del consulente sui testi legali.
   (07/12: Stefano invita senza la prova dal telefono e senza la revisione del consulente, che resta da fare prima dell'ondata 2; `STATO.md`.)
2. **Ondata 2 (febbraio – marzo 2027):** inviti dalla lista d'attesa (coorte `ondata-2`), scelti tra chi allena o analizza
   nell'agonistica; social attivi (corsia 9). `access_mode` resta `invite` salvo decisione di Stefano.
3. **Decisione entro il 31/03/2027:** commercializzare (società, prezzi: corsia 4 riparte da V6), proseguire gratis, o spegnere.
   In caso di chiusura: preavviso di 30 giorni nell'app e per email, esportazione, poi cancellazione (termini della beta). La
   scadenza tecnica dei diritti `beta` (`until`, oggi 30/06/2027) si allinea alla decisione.

**Soglie da guardare a fine marzo** (proposta del 04/12, da confermare da Stefano; numeri dalla dashboard admin, `BETA_ADMIN.md`):

| Domanda | Misura | Soglia |
|---|---|---|
| Chi entra inizia davvero? | ammessi che nei primi 7 giorni salvano una seduta o esportano una lavagna | ≥ 60% |
| Torna? | ammessi attivi (almeno un evento d'uso a settimana) nella 4ª settimana dall'ingresso | ≥ 40% |
| Lo usa per la squadra vera? | ammessi con almeno 4 settimane di Train programmate | ≥ 5 persone |
| C'è domanda fuori dalla cerchia? | righe in lista d'attesa da social e sito (`?da=`) con ruolo o categoria dell'agonistica | ≥ 50 |
| Pagherebbero? | risposte al sondaggio di marzo «quanto pagheresti all'anno» sopra il prezzo di Cutback (39 €) | ≥ 5 persone |

Sotto soglia su «inizia» o «torna»: prima si corregge il prodotto (primo accesso, Train), non si allarga la beta.

Regole tra le corsie:
- **Proprietà dei file.** La corsia 1 possiede `packages/tokens`, `packages/ui`, `apps/web/src/styles.css` e l'aspetto delle pagine;
  le altre usano i componenti che ci sono e non restilizzano. La corsia 2 possiede `packages/board-*`; I3 (campo Trama) parte dopo le
  PR della corsia 2 che toccano `board-render`, o si coordina con un rebase.
- **Database.** Una migrazione alla volta su `main` (corsie 4 e 6 ne aggiungono): prima di ogni `db:push` copia e `db:restore-check`
  (`STATO.md`); due migrazioni dello stesso giorno con orari diversi.
- **`STATO.md`.** Chi prende un blocco scrive «in corso: corsia, blocco, data»; conflitti su questo file si risolvono tenendo tutte le righe.
- **Dati personali.** Nessuna funzione per giocatori, genitori o pagamenti si accende in produzione senza la decisione di Stefano
  (diritti spenti, `entitlements` manuali per le prove).

Restano a Stefano (pochi minuti ciascuna): due account di prova e i segreti `SUPABASE_TEST_*` su GitHub; copia dei dati sul Mac
(`pnpm db:dump`); tetto di spesa mensile del fornitore AI; scelta del
consulente privacy; cancellare i rami già uniti e attivare «Automatically delete head branches».

Prima di aprire la vendita o i giocatori: informativa privacy e consensi rivisti dal consulente, licenze dei modelli e delle fonti dati
di Trama Match (`ARCHITETTURA.md`), ricerca del marchio su UIBM/EUIPO (`BRAND.md` §9).

---

## 1. Principi dell'ordine

1. **Prima ciò che usi tu ogni settimana.** Il primo cliente è chi lo usa davvero (Stefano e i colleghi in prova): Trama Train deve
   sostituire TrainMind classic senza perdere nulla prima di aggiungere funzioni.
2. **Prima i dati senza persone, poi quelli personali.** Stagione, principi ed esercizi non hanno problemi di privacy; benessere, account dei
   giocatori e video sì, e richiedono informativa e consensi pronti.
3. **Vendere presto una cosa piccola.** Trama Board Pro è il primo prodotto a pagamento: porta utenti dai social e mette alla prova
   pagamenti e diritti di accesso su un caso semplice.
4. **Il collegamento Match → Train è il motivo per comprare la suite**: arriva appena Train e Match sono stabili, non alla fine.
5. **Il piano Club solo con una società pilota** che lo chiede.

---

## 2. Fasi (v1, riferimento per la vendita)

Con la v2 le fasi B–E restano il piano per quando si venderà; le loro voci senza pagamenti né account dei giocatori sono già nel
codice (dettaglio in `docs/STATO.md`).


### Fase A — Fondamenta (codice fatto; manca la prova sul campo, §0 punto 1)
| Cosa | Documento | Uscita |
|---|---|---|
| Trama Board fasi 0–3: motore, rendering, editor, export MP4/PNG, account | `BOARDMIND_PROGETTAZIONE.md` | una lavagna animata esportata in 9:16 e pubblicata sui social |
| Nucleo: orgs, squadre, membri, rosa, calendario, presenze, RLS | `TRAINMIND_SCORPORO.md` §5 | test RLS verdi |
| Logica pura di Train (`method`, `lineup`) estratta con test | `TRAINMIND_SCORPORO.md` §8 | stessi risultati di TrainMind classic sui casi d'oro |
| App unica con Board e Train sul nucleo, import da TrainMind | `TRAINMIND_SCORPORO.md` §8 | una squadra programma una settimana intera sulla nuova app |
| Rinomina visibile in Trama (stringhe, sito, store) | `BRAND.md` | nessun «Mind» nei testi pubblici |

### Fase B — Primo prodotto in vendita e Train di stagione
| Cosa | Documento | Uscita |
|---|---|---|
| Pagamenti (Merchant of Record), diritti, Trama Board Pro | `TRAINMIND_SCORPORO.md` §12 | primo abbonamento pagato |
| Sito tramafootball.com con piani e video dell'editor | `BOARDMIND_PROGETTAZIONE.md` §16.4 | pagina «Inizia gratis» attiva |
| Train **F1** stagione, cicli, principi, copertura | `TRAIN_STAGIONE_E_GIOCATORI.md` | una stagione intera caricata con il modello di gioco |
| Train **F2** etichette e suggerimenti | idem | 60–80 esercizi etichettati, suggerimenti in uso |
| Train **F10** settimane con due partite | idem | settimane con recuperi gestite senza correzioni a mano |
| Train **F6** modalità campo offline | idem | una seduta intera in modalità aereo, sincronizzata senza errori |
| Train **F7** gruppi differenziati | idem | carichi del gruppo recupero calcolati correttamente |
| Trama Board v0.2 (link, PDF, SVG, Focus/Faro) | `BOARDMIND_PROGETTAZIONE.md` | export per ebook |

**Fine fase B:** si apre Trama Train in prova a 10 allenatori dilettanti (beta chiusa, gratis), raccolti dai social.

### Fase C — I giocatori entrano nel sistema
| Cosa | Documento | Uscita |
|---|---|---|
| Informativa privacy, consensi, account giocatore e genitore | `TRAIN_STAGIONE_E_GIOCATORI.md` §8 | revisione di un consulente privacy |
| Train **F3** RPE e benessere dai giocatori, prontezza + notifiche Web Push | idem | ≥ 70% di compilazioni RPE in una squadra pilota per 4 settimane |
| Train **F9** voto rapido, **F8** riepilogo giocatore, **F4** valutazioni | idem | colloqui di metà stagione fatti con il PDF del giocatore |
| Train **F5** condivisione (seduta per gruppo, settimana al DS) | idem | il DS di una squadra pilota riceve il PDF settimanale |
| Train **F11** ruoli dello staff | idem | il preparatore lavora sul gruppo recupero con il suo account |
| Trama Squad base: convocazioni con risposta, distinta, risultati e minuti, squalifiche | `TRAINMIND_SCORPORO.md` §4 | convocazioni di una squadra pilota senza WhatsApp per un mese |

**Fine fase C:** Trama Train in vendita (piano Coach: Train + Squad + Board Pro).

### Fase D — La suite collegata
| Cosa | Documento | Uscita |
|---|---|---|
| Collegamento Match → Train: account, principi in Match, riepilogo, copertura «visti in partita», suggerimenti | `MATCH_TRAIN_COLLEGAMENTO.md` | 4 partite della Vis Nova inviate, andamento dei principi visibile |
| Clip allegate alle sedute | idem §R5 | clip viste dai giocatori di una squadra pilota (con liberatorie) |
| Train **F12** riepilogo AI della settimana | `TRAIN_STAGIONE_E_GIOCATORI.md` | bozza della settimana accettata almeno in parte 3 volte su 4 |
| Licenza di Trama Match in vendita | `TRAINMIND_SCORPORO.md` §12.7 | prima licenza desktop venduta |
| Trama Board v0.3: «Da partita a lavagna», lavagna da testo con l'AI | `BOARDMIND_PROGETTAZIONE.md` §11 | un'azione di partita trasformata in lavagna in meno di 2 minuti |

### Fase E — Società
| Cosa | Documento | Uscita |
|---|---|---|
| Piano Club: più squadre, campi e orari, identità del club, libreria con approvazione, modello di gioco comune, vista del DS | `TRAIN_STAGIONE_E_GIOCATORI.md` §12 | una società pilota con almeno 3 squadre |
| Trama Squad completa: report partita, formazione proposta con carichi, classifica, accesso genitori | `TRAINMIND_SCORPORO.md` §4 e §6 | idem |

---

## 3. Cosa si vende, quando

| Momento | Prodotto | Prezzo indicativo (da validare) |
|---|---|---|
| fine fase B | Trama Board Pro | sotto i 5 €/mese con l'annuale |
| fine fase C | Trama Coach (Train + Squad + Board Pro) | 7–9 €/mese con l'annuale: sotto il piano Coach di YouCoach, con il carico incluso che loro mettono nel Pro. **Da rivedere alla luce di Cutback (39 €/anno), vedi §5.3** |
| fase D | Trama Match (licenza desktop) | da definire dopo la beta con analisti |
| fase E | Trama Club | su richiesta, per squadre |

Ebook e contenuti social accompagnano tutte le fasi: le lavagne di Trama Board sono il materiale per i video e per gli ebook.

---

## 4. Cose che possono cambiare l'ordine

- **Un collega in prova o la Vis Nova chiedono qualcosa durante la stagione:** ha la precedenza se lo usi davvero ogni settimana.
- **Privacy:** se il consulente chiede più del previsto su benessere e video, la fase C si allunga; F1, F2, F6, F7 non ne dipendono.
- **Trama Match:** se le migliorie previste a Match prima della vendita richiedono più tempo, il collegamento si fa comunque (il riepilogo
  per principi non dipende dall'analisi automatica).
- **Segnali dai social:** se Board porta molti utenti ma pochi pagano, si anticipa il pacchetto Coach invece di aggiungere funzioni a Board.
- **Concorrenti:** vedi §5. Non cambiano l'ordine per il solo fatto di esistere: la regola è fare meglio, non arrivare prima.

---

## 5. Concorrenti e posizionamento

> Rilevazione del 3 dicembre 2026. Da riaggiornare ogni 2–3 mesi.
> **Principio (Stefano, 3/12/2026): non serve essere i primi, serve fare le cose meglio.** I concorrenti sono un metro di paragone
> per la qualità, non un motivo per correre o per rinunciare a una funzione.

### 5.1 Mappa

| Prodotto | Chi | Cosa copre | Prezzo | Target | Video/partita |
|---|---|---|---|---|---|
| **Cutback** (cutback.it, @cutback.it) | Kenneth Malandrin, ditta individuale, Parabiago (MI); allenatore | Sedute, esercizi con AI (da obiettivo, foto o video), lavagna statica, piano dell'anno, convocazioni via link alle famiglie, rosa (presenze, voti, crescita), staff/metodo, teoria quotidiana (123 lezioni), libreria pubblica | Free; Pro 39 €/anno o 4,99 €/mese; 14 gg di prova (30 per i primi 100) | Scuola calcio e settore giovanile (libreria solo Piccoli Amici → Esordienti) | No |
| **YouCoach** | YouCoach srl | Esercizi, sedute, stagioni predefinite a pagamento; fornitore dell'app FIGC Evolution Programme | Coach / Pro | Settore giovanile, società | No |
| **easy2coach** | — | Team manager, 1000+ esercizi, tactics, portale web | Freemium | Allenatori e club, anche adulti | No |
| **Total Football Studio** | — | Lavagna, gestione squadra, esercitazioni, ebook | — | Modello di riferimento della suite | No |
| **Trama** | Stefano | Train + Board animata + Squad + **Match** (analisi AI della partita, clip, export 9:16) e collegamento Match → Train | vedi §3 | Agonistica: Juniores, Eccellenza e dilettanti, analisti | **Sì** |

### 5.2 Cutback nel dettaglio

**Prodotto.** Web app installabile sulla Home (PWA), pensata prima per il telefono, solo in italiano. Le famiglie non installano nulla:
ricevono un link e rispondono presente/assente. Privacy minima per scelta: di ogni ragazzo solo nome o soprannome, server in UE.
Nessuna analisi video: il video entra solo come contenuto di un esercizio o come input per l'AI.
Interfaccia dell'app (dalle schermate del sito): tema chiaro con fondo menta, schede bianche molto arrotondate con ombre morbide,
scheda «Allenamento di oggi» verde scuro, accento arancio, etichette a pillola colorate per categoria, barra in basso con il pulsante
centrale: lo stile da app consumer per iPhone.

**Social (@cutback.it, al 3/12/2026).** Account aperto il 30/11/2026, 115 follower, 0 seguiti, 9 post in 4 giorni (circa 2 reel al giorno
più 2 caroselli di prodotto). Bio: «L'app per gli allenatori di calcio / L'allenamento pronto in 5 minuti / 30 giorni di Pro gratis ai primi 100».
Tre formati ricorrenti:
1. **Esercizio su lavagna animata** (campo verde, pedine, frecce, riquadro «REGOLE» con la consegna in una riga): «Transizione a ondate»,
   «Tanti tocchi, zero file», «La ricerca dell'ampiezza». Stesso formato previsto per Trama Board sui social.
2. **Didattica con manichini 3D arancioni** e titolo-tesi provocatorio: «Gridarlo non serve», «La fila non insegna», «Spiegare la finta non
   basta» (neuroni specchio), «Sempre saltati nell'1 contro 1?» (U12). Probabilmente generati con l'AI.
3. **Caroselli di prodotto**: «L'allenamento di oggi», «5 problemi di ogni mister e come li risolve Cutback».

Grafica social: fondo verde scuro, titoli bianchi e arancio in maiuscolo condensato, logo «C» con freccia. Tono da metodologo del
settore giovanile, con molta pedagogia (apprendimento, niente file, niente urla).

### 5.3 Dove Trama deve fare meglio

- **Identità visiva.** Tema scuro, maiuscolo condensato, accento caldo e campo verde acceso sono il «template» di quasi tutte le app di
  calcio, Cutback compresa sui social. Trama se ne stacca con il piano `docs/PIANO_IDENTITA.md`.
- **Board: la lavagna è il prodotto, non solo il contenuto.** Sul sito Cutback la lavagna in app è descritta come disegno statico (coni,
  cinesini, frecce); i reel animati sembrano prodotti fuori dall'app (da verificare). In Trama il reel che si vede sui social deve essere
  l'export diretto di Board, rifacibile dall'allenatore in pochi minuti: «quello che vedi lo fai tu».
- **Contenuti di livello agonistico.** Fasi di gioco, principi del modello, casi reali da Eccellenza e Juniores, «Da partita a lavagna»:
  credibilità da match analyst certificato, non solo pedagogia di base.
- **Prezzo di Train.** Con Cutback a 39 €/anno, i 7–9 €/mese di Trama Coach reggono solo se il valore è chiaramente superiore
  (carico, periodizzazione agonistica, Squad completo). Da validare quando si riapre alla vendita; in alternativa Coach a ~5 €/mese e margine su Match.
- **Match e il collegamento Match → Train**: nessuno dei concorrenti in mappa analizza la partita. Va messo al centro della
  presentazione commerciale e del brand.
- **Target esplicito: agonistica.** Juniores, Allievi/Giovanissimi regionali, Promozione–Eccellenza, analisti. La scuola calcio non è
  esclusa, ma non è dove Trama si gioca il confronto.

### 5.4 Idee da riprendere

| Idea | Dove in Trama | Note |
|---|---|---|
| Libreria pubblica consultabile senza account | sito tramafootball.com (corsia 5) | traffico dai motori di ricerca; usare lavagne di Board già esportate |
| Privacy minima (solo nome/soprannome) come scelta di default | informativa e consensi (corsia 6) | riduce il lavoro col consulente; i dati di benessere restano opzionali e con consenso |
| Convocazione con link e risposta dei genitori | Squad con account dei genitori (corsia 6) | oggi è deciso «solo immagine, niente link pubblico» (F1): da rivalutare prima di aprire Squad ad altri, perché è la funzione che toglie il gruppo WhatsApp |
| Prima seduta pronta in pochi minuti da un account vuoto | `PIANO_IDENTITA.md` U1 | è la promessa di Cutback: va misurata anche su Trama |
| Lezioni brevi di teoria | canale social / ebook | contenuti riusabili, non funzione dell'app |
| Prova estesa per i primi N iscritti | lancio Board Pro | leva semplice per la beta |

### 5.5 Da tenere d'occhio

- Qualità dei reel di @cutback.it e loro risultati (follower, visualizzazioni) come metro per @tramafootball.app.
- Se Cutback aggiunge analisi video o sale di categoria (Allievi, Juniores).
- Prezzi e piani YouCoach per la stagione 2027/28.
