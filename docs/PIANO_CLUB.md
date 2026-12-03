# Piano Club: specifica (bozza da approvare con Stefano)

Corsia 6, blocco G5 (`docs/PIANO_GIOCATORI.md` §7). Trasforma in specifica i requisiti di `TRAIN_STAGIONE_E_GIOCATORI.md` §12.
**Stato:** bozza. È costruito solo il §3 (vista del DS), dietro l'interruttore `club` e spento in produzione. Il resto aspetta una
società pilota (ROADMAP §1 punto 5) e l'approvazione di Stefano.

---

## 0. Regole comuni

- **Chi è «la società».** È l'organizzazione (`orgs`) con più squadre. Il **DS** (direttore sportivo o responsabile tecnico) è il
  proprietario, oppure un membro `coach` senza squadra propria (`members.team_id` nullo), che vede tutte le squadre.
- **Diritti.**
  - Oggi: interruttore per società in `private.org_features` (`club`), acceso a mano come `players` e `clips`.
  - Con la vendita: il tier `club` del catalogo (`docs/TRAINMIND_SCORPORO.md`), insieme alla corsia 4 (catalogo e Paddle).
  - Le RPC controllano sempre `private.feature_on(org, 'club')`. Quando arriverà il tier, controlleranno anche
    `has_module(org, 'train')` con tier `club`.
- **Privacy.**
  - Nessun dato di benessere individuale esce dalla squadra.
  - Il DS vede aggregati (presenze, carichi, conteggi), mai valori di benessere per giocatore.
  - Il registro delle indisponibilità esteso (§7) richiede un'informativa a parte.

## 1. Campi e fasce orarie

- Tabelle:
  - `fields`: id, org, nome, tipo (erba, sintetico, calcetto, palestra), metà campo sì o no;
  - `field_slots`: campo, giorno della settimana, inizio, fine, valido da / a;
  - `field_bookings`: fascia, data, squadra, evento collegato facoltativo, metà campo.
- **Prenotazione.**
  - La squadra prenota una fascia libera.
  - Due prenotazioni sulla stessa fascia e metà campo sono rifiutate dal database (vincolo di esclusione).
  - Un allenamento creato in un orario coperto da una fascia propone la prenotazione.
- **Calendario unico del DS.** Una griglia della settimana per campo e fascia, con i conflitti segnalati: evento senza campo, o due
  squadre sullo stesso campo intero.
- Chi gestisce i campi: il proprietario e il DS. Chi prenota: owner / coach / staff della squadra.

## 2. Identità del club

- `orgs.logo_path` (bucket pubblico `club-logos`, PNG o SVG, 512 kB) e `orgs.colors` (due colori della società). Sono un dato dell'utente, come i colori
  delle squadre sulla lavagna: si usano solo nei PDF, nei link e negli export, mai nei componenti dell'interfaccia, che prendono i colori
  solo da `@trama/tokens`. Il contrasto del testo sopra il colore lo sceglie l'export, con i colori dei token.
- Dove si usano:
  - intestazione dei PDF di seduta e settimana;
  - pagina dei link condivisi;
  - export video di Trama Board (angolo in basso, come il marchio Trama, che resta).
- Nessun cambiamento ai colori dell'interfaccia: la suite resta Trama.

## 3. Vista del DS (costruita, G5)

- Pagina `#/societa`, linkata da «Oggi» solo con l'interruttore `club` acceso.
- RPC `club_overview(p_org, p_from, p_to)`:
  - accesso: proprietario o coach senza squadra; interruttore acceso; periodo di 3 mesi al massimo;
  - restituisce, per ogni squadra: giocatori, numero di valutazioni del periodo e, per ogni allenamento o partita, tipo, inizio, minuti,
    RPE previsto, RPE dei presenti (senza id né nomi), presenti e presenze registrate;
  - non restituisce mai benessere né nomi.
- Il client calcola i carichi settimanali con `weekLoads` di `@trama/method`, la stessa funzione della settimana della squadra.
  - I minuti sono quelli dell'evento: i tempi misurati in modalità campo non sono letti qui.
  - Per questo il carico reale può differire di poco da quello della pagina della squadra quando la seduta è stata cronometrata.
- Colonne:
  - squadra, giocatori;
  - presenze (presenti o in ritardo sulle presenze registrate negli allenamenti);
  - allenamenti, partite;
  - carico medio settimanale reale (solo settimane con almeno un RPE) e carico dell'ultima settimana;
  - valutazioni.
- Prossimi passi, se la società pilota li chiede: carico per settimana in un grafico per squadra; confronto con il carico pianificato.

## 4. Libreria della società con approvazione

- `drills.status` per gli esercizi della società: `proposed` → `approved` (o `rejected` con una nota).
- Propone un allenatore di una squadra; approva il DS.
- Gli esercizi approvati compaiono a tutte le squadre come «del club». I suggerimenti (F2) li pescano con un piccolo vantaggio sugli
  esercizi personali.
- La libreria della società di Trama Board (`board_org_library`) segue lo stesso flusso.

## 5. Modello di gioco comune

- `principles.scope`:
  - `club`: scritti dal DS, letti e non modificabili dalle squadre;
  - `team`: come oggi, aggiunti dalla squadra.
- Il ciclo (F1) di una squadra pesca da entrambi.
- In Trama Match la mappa dei tag resta per società (`tag_principle_map`), così il riepilogo per principi (`match_findings`) è
  confrontabile tra squadre.

## 6. Ruoli

- Il DS è un `coach` senza squadra (già previsto da `members.team_id` nullo).
- Il proprietario può nominare un secondo DS.
- Un responsabile del settore giovanile vede solo le squadre di una categoria: `members.categories text[]`, da decidere con la società
  pilota.

## 7. Registro delle indisponibilità esteso (rimandato)

- Giorni di stop per zona del corpo e tipo (trauma, sovraccarico), senza diagnosi.
- Solo con informativa dedicata (domanda 7 del consulente in `INFORMATIVA_BOZZA.md`) e accesso limitato allo staff medico-atletico
  (funzione `fitness` o una nuova `medical`).
- Non si costruisce finché il consulente non ha risposto.

## 8. Ordine proposto

1. Vista del DS (§3): fatta, spenta.
2. Campi e fasce (§1): è il bisogno più citato dalle società.
3. Identità del club (§2).
4. Libreria con approvazione (§4) e modello comune (§5).
5. Tier `club` nel catalogo e prezzo, con la corsia 4.
6. Registro esteso (§7), dopo il consulente.
