# Trama: roadmap della suite

> Stato: **proposta v1** (20 novembre 2026). Mette in ordine tutto quello che è deciso negli altri documenti.
> Lo stato reale del codice è in `docs/STATO.md` del repo `mind`: questo documento dice **cosa viene prima e perché**, non a che punto siamo.
> Ritmo di riferimento: sviluppo serale e nel weekend con Claude Code; le durate sono indicative.

---

## 1. Principi dell'ordine

1. **Prima ciò che usi tu ogni settimana.** La Cosov U19 è il primo cliente: Trama Train deve sostituire TrainMind classic senza perdere
   nulla prima di aggiungere funzioni.
2. **Prima i dati senza persone, poi quelli personali.** Stagione, principi ed esercizi non hanno problemi di privacy; benessere, account dei
   giocatori e video sì, e richiedono informativa e consensi pronti.
3. **Vendere presto una cosa piccola.** Trama Board Pro è il primo prodotto a pagamento: porta utenti dai social e mette alla prova
   pagamenti e diritti di accesso su un caso semplice.
4. **Il collegamento Match → Train è il motivo per comprare la suite**: arriva appena Train e Match sono stabili, non alla fine.
5. **Il piano Club solo con una società pilota** che lo chiede.

---

## 2. Fasi

### Fase A — Fondamenta (in corso)
| Cosa | Documento | Uscita |
|---|---|---|
| Trama Board fasi 0–3: motore, rendering, editor, export MP4/PNG, account | `BOARDMIND_PROGETTAZIONE.md` | una lavagna animata esportata in 9:16 e pubblicata sui social |
| Nucleo: orgs, squadre, membri, rosa, calendario, presenze, RLS | `TRAINMIND_SCORPORO.md` §5 | test RLS verdi |
| Logica pura di Train (`method`, `lineup`) estratta con test | `TRAINMIND_SCORPORO.md` §8 | stessi risultati di TrainMind classic sul backup Cosov |
| App unica con Board e Train sul nucleo, migrazione Cosov | `TRAINMIND_SCORPORO.md` §8 | la Cosov programma una settimana intera sulla nuova app |
| Rinomina visibile in Trama (stringhe, sito, store) | `BRAND.md` | nessun «Mind» nei testi pubblici |

### Fase B — Primo prodotto in vendita e Train di stagione
| Cosa | Documento | Uscita |
|---|---|---|
| Pagamenti (Merchant of Record), diritti, Trama Board Pro | `TRAINMIND_SCORPORO.md` §12 | primo abbonamento pagato |
| Sito tramafootball.com con piani e video dell'editor | `BOARDMIND_PROGETTAZIONE.md` §16.4 | pagina «Inizia gratis» attiva |
| Train **F1** stagione, cicli, principi, copertura | `TRAIN_STAGIONE_E_GIOCATORI.md` | stagione 2026/27 della Cosov caricata con il modello di gioco |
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
| Train **F3** RPE e benessere dai giocatori, prontezza + notifiche Web Push | idem | ≥ 70% di compilazioni RPE alla Cosov per 4 settimane |
| Train **F9** voto rapido, **F8** riepilogo giocatore, **F4** valutazioni | idem | colloqui di metà stagione fatti con il PDF del giocatore |
| Train **F5** condivisione (seduta per gruppo, settimana al DS) | idem | il DS della Cosov riceve il PDF settimanale |
| Train **F11** ruoli dello staff | idem | il preparatore lavora sul gruppo recupero con il suo account |
| Trama Squad base: convocazioni con risposta, distinta, risultati e minuti, squalifiche | `TRAINMIND_SCORPORO.md` §4 | convocazioni della Cosov senza WhatsApp per un mese |

**Fine fase C:** Trama Train in vendita (piano Coach: Train + Squad + Board Pro).

### Fase D — La suite collegata
| Cosa | Documento | Uscita |
|---|---|---|
| Collegamento Match → Train: account, principi in Match, riepilogo, copertura «visti in partita», suggerimenti | `MATCH_TRAIN_COLLEGAMENTO.md` | 4 partite della Vis Nova inviate, andamento dei principi visibile |
| Clip allegate alle sedute | idem §R5 | clip viste dai giocatori della Cosov (con liberatorie) |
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
| fine fase C | Trama Coach (Train + Squad + Board Pro) | 7–9 €/mese con l'annuale: sotto il piano Coach di YouCoach, con il carico incluso che loro mettono nel Pro |
| fase D | Trama Match (licenza desktop) | da definire dopo la beta con analisti |
| fase E | Trama Club | su richiesta, per squadre |

Ebook e contenuti social accompagnano tutte le fasi: le lavagne di Trama Board sono il materiale per i video e per gli ebook.

---

## 4. Cose che possono cambiare l'ordine

- **La Cosov o la Vis Nova chiedono qualcosa durante la stagione:** ha la precedenza se lo usi davvero ogni settimana.
- **Privacy:** se il consulente chiede più del previsto su benessere e video, la fase C si allunga; F1, F2, F6, F7 non ne dipendono.
- **Trama Match:** se le migliorie previste a Match prima della vendita richiedono più tempo, il collegamento si fa comunque (il riepilogo
  per principi non dipende dall'analisi automatica).
- **Segnali dai social:** se Board porta molti utenti ma pochi pagano, si anticipa il pacchetto Coach invece di aggiungere funzioni a Board.
