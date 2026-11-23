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

Richiesto da Stefano sul modello del suo «Piano gara Cosov» (3 pagine: formazione con panchina e concetti chiave, schemi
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

## 5. Fuori da questo blocco

Risposta dei giocatori dall'app e notifiche (fase C), classifica e report partita (Squad completa, fase E), statistiche di
squadra nel tempo (arrivano con il riepilogo giocatore F8).
