# Informativa e consensi per giocatori e genitori: bozza per il consulente

> Stato: **bozza `bozza-2026-12`, 3 dicembre 2026**, da rivedere con un consulente privacy prima di aprire gli account dei giocatori
> (`PIANO_GIOCATORI.md` §2). Non è un testo legale definitivo: descrive come funziona Trama e propone i testi; le parti tra
> [parentesi quadre] sono da completare o da decidere. Le domande per il consulente sono in fondo (§7).
> Il testo approvato diventa una versione nuova in `private.policies`; i consensi raccolti con la bozza servono solo alle prove.

---

## 1. Come funziona Trama (per il consulente)

- **Trama Football** è una suite web per allenatori di calcio (Trama Train: programmazione e allenamenti; Trama Squad: partite e
  convocazioni; Trama Board: lavagna tattica). La usa lo **staff** di una squadra (allenatore, vice, preparatori, analista).
- Lo staff inserisce già oggi, senza account dei giocatori: nome, cognome, numero di maglia, ruoli, piede, **solo l'anno di nascita**,
  presenze agli allenamenti, minuti giocati, RPE (fatica percepita, 1–10), indisponibilità (con nota libera, nessuna diagnosi richiesta),
  convocazioni, statistiche delle partite, voti rapidi e valutazioni tecniche. Il **benessere** (questionario di Hooper: sonno, stress,
  fatica, dolori muscolari) oggi lo inserisce lo staff a mano, solo dopo aver registrato un consenso raccolto su carta.
- Con questa estensione il **giocatore maggiorenne** o il **genitore** di un minore possono avere un account, entrando da un link
  personale creato dallo staff, per: compilare il benessere al mattino, inserire l'RPE dopo un allenamento o una partita, rispondere alla
  convocazione, vedere le proprie sedute e le clip video allegate, ricevere promemoria sul telefono, dare e revocare i consensi.
- **Dove stanno i dati:** database Supabase in UE (Francoforte); sito su Vercel; funzioni di intelligenza artificiale (fornitore AI) che
  ricevono solo dati aggregati e anonimi, **mai nomi né benessere** (verificato da un test automatico).
- **Chi vede cosa:** il benessere lo vedono solo allenatore, vice e preparatore atletico della squadra, e solo con consenso attivo;
  l'analista e gli altri membri dello staff mai; il giocatore e il genitore vedono i propri dati; nessun link condiviso o PDF contiene
  benessere, carichi individuali o note.

## 2. Ruoli privacy (proposta)

- **Titolare del trattamento:** la società sportiva (o l'allenatore che usa Trama a titolo personale) che crea la squadra e invita
  giocatori e genitori. [Da confermare: per gli allenatori senza società, titolare è l'allenatore?]
- **Responsabile del trattamento (art. 28):** [ragione sociale del gestore di Trama], che fornisce il servizio per conto del titolare.
  Accordo di trattamento (DPA) accettato dalla società quando accende gli account dei giocatori.
- **Sub-responsabili:** Supabase (database e file, UE), Vercel (sito e funzioni), fornitore AI (solo dati anonimi), servizi di
  notifica del browser (Apple, Google, Mozilla: ricevono un messaggio fisso senza dati personali, §5).

---

## 3. Informativa per il giocatore maggiorenne e per il genitore (testo proposto)

**Chi tratta i tuoi dati.** I dati della squadra sono trattati da [nome della società], titolare del trattamento, con l'app Trama
Football fornita da [gestore di Trama], responsabile del trattamento per conto della società. Contatti: [email della società];
[eventuale DPO].

**Quali dati.**
- Dati anagrafici minimi: nome, cognome, numero di maglia, ruolo, anno di nascita (mai la data completa).
- Dati sportivi: presenze, minuti giocati, convocazioni e risposte, statistiche delle partite, valutazioni tecniche condivise con te.
- **Fatica percepita (RPE)** dopo allenamenti e partite.
- **Benessere** (sonno, stress, fatica, dolori muscolari, su una scala da 1 a 7): sono **dati relativi alla salute** e si trattano solo
  con il tuo consenso esplicito (o quello del genitore per i minori).
- **Clip video** delle partite allegate alle sedute: si vedono nell'app solo se la società ha le liberatorie per le riprese e, per i
  minori, con il consenso del genitore.
- Dati dell'account: indirizzo email o account Google usato per l'accesso; se attivi i promemoria, l'indirizzo tecnico del tuo
  dispositivo per le notifiche.

**Perché e su quale base.**
| Finalità | Base giuridica (proposta) |
|---|---|
| Organizzare allenamenti e partite, convocazioni, presenze, minuti | esecuzione del rapporto sportivo con la società / legittimo interesse [da confermare] |
| Calcolare il carico di allenamento dall'RPE | legittimo interesse della società alla tutela della salute degli atleti [da confermare: è dato sanitario?] |
| Benessere e semaforo di prontezza | **consenso esplicito** (art. 9, par. 2, lett. a) |
| Clip video nell'app | liberatoria della società per le riprese + **consenso** per la visione in app dei minori |
| Promemoria sul telefono | consenso dato attivando le notifiche, revocabile dalle impostazioni del telefono o dall'app |

**Chi li vede.** Lo staff della squadra secondo il ruolo; il benessere solo allenatore, vice e preparatore atletico; nessuno al di fuori
della società, salvo i fornitori tecnici elencati, che non usano i dati per sé.

**Per quanto tempo.**
- Benessere: **12 mesi**, poi cancellato automaticamente.
- Clip video: **60 giorni** dalla seduta, poi cancellate automaticamente.
- Presenze, RPE, minuti, statistiche: finché la squadra esiste nell'app o finché la società li cancella [proposta: fine della stagione
  successiva].
- Indirizzo per le notifiche: finché non spegni i promemoria o non esci dall'app.
- Se elimini l'account, i tuoi dati di accesso si cancellano; i dati sportivi restano alla squadra senza il collegamento al tuo account.

**I tuoi diritti.** Accesso, rettifica, cancellazione, limitazione, opposizione, portabilità; revoca del consenso **in qualsiasi
momento con un tocco** nell'app (sezione «Privacy»), senza conseguenze sulla partecipazione all'attività sportiva; reclamo al Garante
per la protezione dei dati personali.

**Il consenso non è obbligatorio.** Se non dai il consenso al benessere, la squadra continua a usare presenze e RPE; lo staff vede solo
«nessun consenso».

---

## 4. Testi dei consensi nell'app (brevi, sotto un link all'informativa completa)

**Benessere (giocatore maggiorenne):**
> Acconsento a compilare il questionario del benessere (sonno, stress, fatica, dolori) e a farlo vedere all'allenatore, al vice e al
> preparatore atletico di [squadra]. Sono dati relativi alla salute: li conservano 12 mesi. Posso revocare il consenso quando voglio.
> [Versione bozza-2026-12]

**Benessere (genitore):**
> Sono il genitore o chi esercita la responsabilità genitoriale di [nome]. Acconsento che compili il questionario del benessere e che
> lo vedano l'allenatore, il vice e il preparatore atletico di [squadra]. Sono dati relativi alla salute, conservati 12 mesi. Posso
> revocare il consenso quando voglio.

**Video (genitore di un minore):**
> Acconsento che [nome] veda nell'app le clip delle partite allegate alle sedute della sua squadra, in cui possono comparire lui e i
> compagni. Le clip non sono pubbliche e si cancellano dopo 60 giorni. Posso revocare il consenso quando voglio.

**Notifiche:** richiesta del browser, preceduta da: «Ti mandiamo un promemoria al mattino per il benessere e dopo l'allenamento per
l'RPE. Il messaggio non contiene i tuoi dati.»

## 5. Notifiche: cosa contengono

Messaggi fissi, uguali per tutti: «Come stai stamattina? Compila il benessere», «Com'è andato l'allenamento? Inserisci l'RPE», «Sei stato
convocato: rispondi alla convocazione». Nessun nome, nessun valore. Passano dai servizi di notifica del browser (Apple, Google,
Mozilla) cifrati con lo standard Web Push.

## 6. Dichiarazione della società sulle riprese video

> [Nome della società] dichiara di avere raccolto le liberatorie per le riprese video delle partite e degli allenamenti di tutti i
> tesserati che compaiono nelle clip caricate su Trama Football, e per i minori quella di chi esercita la responsabilità
> genitoriale; si impegna a caricare solo riprese proprie o autorizzate e a togliere le clip su richiesta dell'interessato.

Registrata con data e autore (`orgs.video_release_confirmed_at / _by`); senza la dichiarazione le clip le vede solo lo staff.

---

## 7. Domande per il consulente

1. **Età del consenso del genitore.** Proposta prudente: consenso del genitore per tutti i minori di 18 anni per benessere e video;
   account del giocatore solo da 14 anni (art. 2-quinquies del Codice privacy per i servizi della società dell'informazione). Va bene,
   o basta il consenso del giocatore da 14 anni per il benessere?
2. **Solo l'anno di nascita.** Trattiamo come maggiorenne solo chi lo è certamente (anno corrente − anno di nascita ≥ 19) e come
   minore chi non ha l'anno. È accettabile o serve la data di nascita (con più dati)?
3. **Identità del genitore.** Il genitore entra da un link personale creato dallo staff, che lo conosce. Serve una verifica in più?
   Come gestiamo due genitori in disaccordo (uno dà il consenso, l'altro lo revoca)? Proposta: vale la revoca.
4. **Consenso raccolto su carta e registrato dallo staff** (oggi): resta valido quando arrivano gli account? Proposta: sì, e il
   giocatore o il genitore lo vede e lo può revocare nell'app.
5. **RPE:** è un dato relativo alla salute come il benessere (serve il consenso) o un dato sportivo (legittimo interesse)?
6. **Ruolo di Trama** per gli allenatori senza società (uso personale): titolare l'allenatore?
7. **Informativa ai giocatori senza account** di cui lo staff scrive i dati: la dà la società con la sua informativa generale? Serve un
   modello da fornire alle società?
8. **Valutazione d'impatto (DPIA):** necessaria per benessere di minori su larga scala? A che numero di squadre?
9. **Conservazione** di presenze, RPE e statistiche: proposta fine della stagione successiva; va bene?
10. **Clip video:** la dichiarazione della società (§6) è sufficiente come garanzia, insieme al consenso del genitore per la visione?

---

## 8. Cosa fa già il codice (riferimenti)

| Regola | Dove |
|---|---|
| Benessere visibile solo ad allenatore, vice, preparatore e solo con consenso; cancellato dopo 12 mesi | `20261120170000_train_wellness.sql` |
| Consensi come registro: mai cancellati, solo revocati, con versione, autore e data | idem, `consents_check` |
| Nessun nome né benessere verso l'AI | `apps/web/src/modules/train/ai/`, test sul contesto |
| Eliminazione dell'account ed esportazione dei dati | `20261127120000_delete_account.sql`, Squadra › «Il tuo account» |
| Interruttore per società, età e versione dell'informativa nei consensi | `PIANO_GIOCATORI.md` G1 |
