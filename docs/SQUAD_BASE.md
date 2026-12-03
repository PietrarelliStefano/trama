# Trama Squad base: convocazioni, distinta, risultati, squalifiche

> Stato: **approvato** il 20/11/2026 per la parte senza account dei giocatori (Stefano: «procedi con tutti gli step»).
> Dipende da: `TRAINMIND_SCORPORO.md` §4–§6 (modulo `squad`, nucleo), `ARCHITETTURA.md` §4.4. La risposta dei giocatori alla
> convocazione dall'app arriva con gli account dei giocatori (fase C, `TRAIN_STAGIONE_E_GIOCATORI.md` §8).

## 1. Cosa fa

| Funzione | Come |
|---|---|
| Convocazione | sulla partita (`events.kind = 'match'`) lo staff sceglie i convocati dalla rosa, vedendo disponibilità (infortuni, squalifiche) e presenze agli allenamenti della settimana; segna la risposta di ognuno (in attesa, sì, no, forse) con una nota breve. Oggi la risposta la segna lo staff (telefono, WhatsApp); dalla fase C il giocatore o il genitore rispondono da sé |
| Distinta | modulo (`1-4-3-3`…), titolari per posto con la proposta di `proposeFormation` (`@trama/lineup`) dai convocati che hanno detto sì, panchina, capitano, numeri di maglia della rosa; stampa A4 |
| Risultato e minuti | gol fatti e subiti su `events.match`; minuti giocati su `attendance.minutes` (entrano nel carico di Train); per giocatore gol, assist, ammonizioni (0–2) ed espulsione. Si scrive per chi è in distinta (titolari, poi panchina); «Minuti ai titolari» dà la durata della partita a tutti i titolari in un clic (piano 2.0, T8) |
| Squalifiche | regola per squadra (ammonizioni per una giornata, di base 5; espulsione = 1 giornata); dopo ogni risultato Trama propone le squalifiche maturate e le registra come disponibilità `suspended` con il numero di giornate (`availability.matches`), che il calendario già conta |

## 2. Dati

```sql
callups (event_id → events (solo partite), player_id → players (stessa squadra), response pending|yes|no|maybe,
         note ≤ 200, responded_at, created_at; chiave (event_id, player_id))
lineups (event_id chiave → events (solo partite), doc jsonb `lineup/1`, updated_at)
match_players (event_id, player_id, goals 0–20, assists 0–20, yellow 0–2, red boolean; chiave (event_id, player_id))
discipline_rules (team_id chiave, yellow_limit 2–20 default 5, red_matches 1–10 default 1)
```

`lineup/1` = `{ schema: "lineup/1", system: string, slots: string[] (id del giocatore per posto, "" vuoto), bench: string[],
captain?: string }`. Il formato cambia solo con `lineup/2` e una migrazione, come `board/n` e `session/n`.

**RLS:** lettura dello staff della squadra (owner, coach, staff, viewer); scrittura di owner, coach e staff con `squad` attivo
(scaduto = sola lettura). Il giocatore e il genitore leggono la propria convocazione e le proprie statistiche, non la distinta
né le note.

## 3. Logica pura

In `@trama/lineup`: `suspensionsDue(matches, rule)` dà, partita dopo partita, le squalifiche maturate (ogni `yellow_limit`
ammonizioni sommate nella stagione, o un'espulsione), con il motivo; le squalifiche già registrate non si ripropongono.

## 4. Piano gara (aggiunto il 21/11/2026)

Richiesto da Stefano sul modello del suo «Piano gara» (3 pagine: formazione con panchina e concetti chiave, schemi
della fase di non possesso, palle inattive con i rigoristi), da rendere graficamente migliore.

| Parte | Come |
|---|---|
| Formazione | presa dalla distinta (`lineup/1`): titolari sul campo verticale con numero di maglia e nome breve, capitano (C) e vice (VC), panchina con i numeri. Il nome breve («Nico», «Preso») si scrive nel piano |
| Concetti chiave | blocchi titolo + testo; di base «Quando non abbiamo la palla», «Quando abbiamo la palla», «Rinvio del portiere», «Calcio d'inizio» |
| Schemi | lavagne di Trama Board dentro il piano, ognuna con titolo e nota, in due sezioni: «Fasi di gioco» e «Palle inattive»; si parte dalla formazione della distinta (contro un 4-4-2) o da un campo vuoto e si modificano con l'editor. Dal 22/11 «Dalla formazione» mette i nostri titolari con il loro numero di maglia e il nome breve (`planLayout.planBoard`); nelle «Palle inattive» lo schema è la metà campo d'attacco con dieci dei nostri attorno all'area e undici avversari |
| Rigoristi | elenco ordinato dei titolari e della panchina |
| PDF | A4 con i colori e i caratteri della suite (Inter, Barlow Condensed): prima pagina formazione, panchina e concetti; poi due schemi per pagina; in fondo i rigoristi |

Dati: tabella `match_plans` (chiave `event_id` → `events`, solo partite; `doc` jsonb in formato `match-plan/1`, al massimo 512 KB; `updated_at`), stessa RLS
della distinta. `match-plan/1` = `{ schema, viceCaptain?, labels: { id giocatore: nome breve }, concepts: { title, text }[],
diagrams: { id, title, section: "play" | "setPieces", note, board: BoardDoc }[] (al massimo 12), penalties: string[],
notes }`. Le lavagne sono copie dentro il piano (lo staff non vede le lavagne personali degli altri) e si leggono con
`migrate` di `board-core`.

## 4.1 Disponibilità e scheda del giocatore (aggiunto il 22/11/2026)

La disponibilità si segna nella scheda del giocatore (Rosa › nome): stato, dal giorno, rientro previsto (facoltativo; nel dato
`to_date` è l'ultimo giorno fuori, quindi rientro − 1), nota libera (mai una diagnosi obbligatoria). «È rientrato» chiude il periodo
a ieri (o lo toglie se era iniziato oggi). Le squalifiche continuano a nascere dai cartellini (§1). La Rosa mostra lo stato di
oggi accanto a ogni giocatore (`statusOn`, con le partite del calendario per le squalifiche a giornate). Convocazioni, prontezza
di Train e «Chi c'è» leggono la stessa tabella `availability` (RLS invariata: scrivono owner, coach, staff).

**Aggregati alla partita (22/11):** giocatori di un'altra squadra per una sola gara, nella convocazione («Aggregati per
questa partita»: nome e ruolo). Sono convocati per definizione, entrano nella distinta, nella stampa e nel piano gara, mai in
rosa né nei minuti del risultato. Stessa tabella degli ospiti della seduta (`session_guests`, per evento): su una partita
scrive anche chi ha `squad` (migrazione `20261122100000_match_guests`, test `zz_squad_guests.sql`); sugli allenamenti
resta Train. L'importazione da TrainMind porta gli `ospiti` delle sedute (anche «Completa la squadra già importata»,
solo dove la seduta non ne ha).

La Rosa ha in ogni riga «Modifica» (dati), «Stato e scheda» (disponibilità e scheda) e ✕ (togli dalla rosa).

## 4.2 Convocazione come immagine (F1, aggiunto il 03/12/2026)

Obiettivo: mandare la convocazione su WhatsApp in dieci secondi, senza account dei giocatori (`docs/PIANO_FUNZIONALITA.md` F1).

- **Dove:** Partite › partita › Convocazione, «Condividi come immagine» (anche senza permesso di modifica: chi vede la
  convocazione può mandarla). Apre una finestra con l'anteprima e le scelte; «Condividi» usa la condivisione di sistema
  con il file (telefono, Safari, Edge), altrimenti scarica il PNG.
- **Formati:** quadrato 1080×1080 e verticale 1080×1920 (storia, stato di WhatsApp).
- **Contenuto, grafica «Regia» (BRAND §10):** nome della squadra e «Convocazione» in alto, l'avversario grande, data e ora
  della partita nel colore del club, ritrovo (ora e luogo, scritti nella finestra), luogo della partita, competizione,
  l'elenco dei convocati (risposta diversa da «No») con numero di maglia, ordinati per numero e cognome, poi gli aggregati;
  in fondo «Creata il gg/mm alle hh:mm» (la convocazione può cambiare dopo l'invio).
- **Nomi:** «Cognome e iniziale» (predefinito, «Rossi M.») o «Nome completo». L'immagine porta nomi di minorenni e una volta
  inviata non si ritira: per questo **nessun link pubblico** (decisione di Stefano, 27/11) e l'iniziale come scelta di partenza.
- **Stemma e colore:** oggi esistono solo dentro le lavagne (`BoardSettings.brand`), non sulla squadra. Senza tabelle nuove
  si scelgono nella finestra (colore, stemma da file, ridotto a 256 px) e si ricordano **su questo dispositivo** per squadra
  (`localStorage`); senza scelta: ambra del marchio, nessuno stemma. Uno stemma della squadra nel database è un blocco a sé.
- **Disegno:** funzione pura in `board-export` (`callup.ts`, accanto a `cards.ts`): `drawCallupCard(ctx, info, w, h, look)`
  con gli stessi caratteri, token e `ExportLook` dei cartelli. L'elenco sceglie da sé colonne (1–3) e corpo del testo per
  stare nel riquadro: oltre 25 nomi due colonne, poi testo più piccolo; un nome troppo lungo si taglia con «…».
- **Dati:** nessuna tabella, nessuna migrazione, nessuna richiesta di rete: l'immagine nasce sul dispositivo dai dati che lo
  staff già vede.
- **Casi limite:** più di 25 convocati; nomi lunghi; partita senza luogo, senza avversario o senza ora; nessun convocato
  (il pulsante resta, l'immagine dice «Convocati da definire»); convocazione non ancora salvata (si usa ciò che si vede).
- **Accettazione:** test del disegno (con 30 nomi nessun testo esce dal riquadro né si sovrappone, nei due formati); e2e:
  immagine scaricata nei due formati (PNG 1080×1080 e 1080×1920), nessuna richiesta di rete durante la creazione.

## 4.3 Statistiche di stagione (F3, aggiunto il 03/12/2026)

- **Dove:** Partite › «Statistiche» (`#/partite/statistiche`; non «Stagione», che in Train è già la scheda della
  programmazione). Periodo: la stagione della squadra (`teams.season` «2026/27» → 1/7–30/6), altrimenti quella che
  contiene oggi. Filtro per competizione (quelle scritte sulle partite), ordinamento (minuti, presenze, gol, assist,
  ammonizioni, allenamenti, cognome), stampa del browser.
- **Dati:** nessuna tabella nuova. RPC `season_stats(p_team, p_from, p_to, p_competition)` (security invoker: valgono le
  RLS delle tabelle, e solo lo staff della squadra la chiama) restituisce un JSON `{ players, team }`. La stessa funzione
  pura è `seasonStats` in `@trama/method`, usata da `MemoryCoreData`; `supabase/tests/zz_season_stats.sql` e
  `seasonStats.test.ts` hanno gli stessi dati e gli stessi risultati attesi (test di confronto: si cambiano insieme).
- **Regole:** partite con la data locale (Europe/Rome) nel periodo e, se scelta, della competizione (spazi ai lati non
  contano); convocato = convocazione con risposta diversa da «No»; presenza = minuti > 0; titolare = nei posti della
  distinta; gol, assist e ammonizioni sommati, espulsioni contate da `match_players`; allenamenti: solo quelli con le
  presenze prese, dal primo evento in cui il giocatore ha una presenza registrata (chi arriva a stagione in corso non
  risulta assente prima), presente = presente o in ritardo. Squadra: solo partite con i due gol (3 punti la vittoria, 1
  il pari), andamento come punti dopo ogni partita; le partite già giocate senza risultato si contano a parte.
- **In evidenza:** diffidati = a un'ammonizione dalla squalifica (`cautioned` in `@trama/lineup`, contate come in
  `suspensionsDue`: due nello stesso incontro sono un'espulsione e non si sommano); squalificati = squalifica registrata
  non ancora scontata, anche se parte dalla prossima partita.
- **Casi limite:** aggregati e ospiti non sono in rosa, quindi non entrano mai; partite senza risultato fuori dai punti;
  giocatore arrivato a stagione in corso (sopra). Due competizioni con regole di squalifica diverse: la regola resta una
  per squadra, contata su tutte le competizioni (come le squalifiche proposte); regole per competizione, se serviranno,
  con una tabella nuova.
- **Accettazione:** e2e: i totali della rosa (minuti, gol, assist, ammonizioni, espulsioni) coincidono con la somma dei
  report delle partite; lo squalificato è in evidenza; l'ordinamento per gol mette in cima il marcatore.

## 5. Fuori da questo blocco

Risposta dei giocatori dall'app e notifiche (fase C), classifica e report partita (Squad completa, fase E), statistiche di
squadra nel tempo (arrivano con il riepilogo giocatore F8).
