/** All the text of the site (docs/PIANO_SITO.md). Only Italian; the app names are proper names. */
export const it = {
  brand: "Trama Football",
  /** Shown on the Open Graph pictures. */
  domain: "tramafootball.com",
  suitePayoff: "La settimana, la lavagna, la partita. Una trama sola.",
  support: "Undici in campo. Uno che pensa.",
  skip: "Vai al contenuto",
  nav: {
    label: "Navigazione principale",
    menu: "Menu",
    theme: "Cambia tema chiaro o scuro",
    products: "Prodotti",
    library: "Libreria",
  },
  footer: {
    label: "Piè di pagina",
    contacts: "Contatti",
    privacy: "Privacy",
    terms: "Termini del sito",
    betaTerms: "Termini della beta",
    rights: (year: number) => `© ${year} Trama Football`,
    /** Company name and seat (BOARDMIND_PROGETTAZIONE §16.4): shown when Stefano gives them. */
    company: "",
  },
  /**
   * The call to action: «Entra gratis» with the beta open to all (docs/PIANO_BETA_PUBBLICA.md block 5), «Chiedi l'invito» and
   * «Hai un invito? Entra» with the beta on invitation (docs/BETA_INVITO.md, `SITE_ACCESS` in site.ts).
   */
  cta: {
    start: "Entra gratis",
    noCard: "Nessuna carta richiesta",
    invite: "Chiedi l'invito",
    haveInvite: "Hai un invito? Entra",
    enter: "Entra",
  },
  home: {
    title: "Trama Football: la suite per chi allena e analizza il calcio",
    description:
      "Lavagna tattica animata, programmazione della settimana, gestione della squadra e analisi video: Trama Board, Trama Train, Trama Squad e Trama Match in una suite sola.",
    heading: ["La settimana.", "La lavagna.", "La partita."],
    /** Index of the heading line in the accent colour. */
    accentLine: 1,
    lead: "Programmi la settimana, disegni l'esercizio, prepari la partita. Tutto nello stesso posto.",
    /** The public beta (block 5): above the heading, who arrives from Instagram knows what they are trying. */
    beta: {
      label: "Beta gratuita",
      text: "Per chi allena e analizza il calcio",
    },
    betaInvite: {
      label: "Beta su invito",
      text: "Gratis, per chi allena e analizza il calcio",
    },
    where: "Nel browser, su computer, iPad e telefono.",
    heroLabel: "Un'azione disegnata con Trama Board",
    rowsLabel: "Le app della suite",
    stepsHeading: ["Dall'idea al campo,", "in quattro passi"],
    steps: [
      {
        title: "Parti da un modulo",
        text: "Scegli lo spazio e il sistema: giocatori e attrezzi sono già al loro posto.",
      },
      {
        title: "Metti la tua squadra",
        text: "Numeri, ruoli e colori restano gli stessi nella seduta e nella partita.",
      },
      {
        title: "Collega l'idea",
        text: "Ogni esercizio ha il suo principio di gioco: la settimana mostra cosa stai allenando.",
      },
      {
        title: "Mostra cosa succede",
        text: "Fase per fase, in campo, in video o nello spogliatoio.",
      },
    ],
    faqHeading: "Domande frequenti",
    /** First of the questions while the beta is on invitation. */
    faqInvite: {
      q: "Come si entra?",
      a: "Per ora Trama è in beta su invito: chiedi l'invito con la tua email. Quando si libera un posto ti scriviamo, e con quella email entri con Google o con il link che ti mandiamo.",
    },
    faq: [
      {
        q: "Quanto costa?",
        a: "Niente: durante la beta si usa gratis, senza carta. Quando finirà lo diremo almeno 30 giorni prima, e nulla cambia senza che tu lo scelga.",
      },
      {
        q: "Serve installare qualcosa?",
        a: "No: lavagna, settimana e squadra funzionano nel browser, su computer, iPad e telefono.",
      },
      {
        q: "Posso usarlo al campo senza rete?",
        a: "Sì: la seduta del giorno si apre anche senza connessione, con i tempi degli esercizi e le lavagne.",
      },
      {
        q: "Uso già TrainMind: perdo il mio lavoro?",
        a: "No: il backup di TrainMind si importa in Trama Train con sedute, esercizi, presenze e carichi.",
      },
      {
        q: "Dove stanno i dati della mia squadra?",
        a: "Su server nell'Unione europea. Dei minorenni si registra solo l'anno di nascita.",
      },
      {
        q: "Posso mandare un esercizio ai giocatori?",
        a: "Sì: con un link che si apre senza account, oppure con il video, l'immagine o il PDF.",
      },
    ],
    freeHeading: "Gratis durante la beta",
    freeText: "Settimana, sedute, lavagne, convocazioni e distinta. Entri con Google o con un link via email.",
    freeTextInvite:
      "Settimana, sedute, lavagne, convocazioni e distinta. Si entra su invito: poi con Google o con un link via email.",
    libraryHeading: "Esercizi animati, gratis",
    libraryText: "Da guardare senza account e da copiare tra le tue lavagne.",
    libraryLink: "Apri la libreria",
    closing: "Prova con la tua prossima settimana.",
  },
  /** Trama Match is not part of the public beta: said on its row of the home and on its page, without «Entra gratis». */
  notInBeta: "Non fa parte della beta: arriverà più avanti.",
  products: {
    board: {
      pill: "Lavagna",
      name: "Trama Board",
      path: "/lavagna-tattica",
      title: "Trama Board: lavagna tattica animata per il calcio",
      description:
        "Disegna esercizi e situazioni di gioco, falli muovere fase per fase ed esporta il video per la squadra.",
      payoff: "Dalla lavagna al video per la squadra.",
      more: "Scopri la lavagna",
      points: [
        "Giocatori, pallone e attrezzi che si muovono fase per fase",
        "Video, immagini e PDF pronti da mandare alla squadra",
        "Un link per i giocatori e la modalità presentazione",
      ],
    },
    train: {
      pill: "Settimana",
      name: "Trama Train",
      path: "/programmazione-allenamento",
      title: "Trama Train: programmazione dell'allenamento e della stagione",
      description:
        "Carichi, presenze e prontezza della settimana, sedute con le lavagne e una stagione costruita sui tuoi principi di gioco.",
      payoff: "Il tuo metodo, non una stagione preconfezionata.",
      more: "Scopri la settimana",
      points: [
        "La settimana costruita sulla partita, con carichi e prontezza",
        "Sedute con esercizi, lavagne e stampa per il campo",
        "Principi di gioco, stagione e valutazioni",
      ],
    },
    squad: {
      pill: "Squadra",
      name: "Trama Squad",
      path: "/gestione-squadra",
      title: "Trama Squad: gestione della squadra, convocazioni e distinta",
      description: "Rosa, calendario, convocazioni, distinta, risultati e squalifiche, collegati alla settimana.",
      payoff: "Sai chi c'è prima di venerdì.",
      more: "Scopri la squadra",
      points: [
        "Convocazioni e distinta dalla disponibilità della settimana",
        "Risultati, minuti, gol e cartellini",
        "Squalifiche e numeri della stagione",
      ],
    },
    match: {
      pill: "Partita",
      name: "Trama Match",
      path: "/analisi-video",
      title: "Trama Match: analisi video della partita",
      description: "Eventi, clip e report della partita sul tuo Mac, collegati ai principi che alleni in settimana.",
      payoff: "La partita analizzata, non solo guardata.",
      more: "Scopri l'analisi video",
      points: [
        "Analisi del video sul Mac, senza caricare la partita",
        "Eventi e clip divisi per principio di gioco",
        "Dalla partita alla settimana di allenamento",
      ],
    },
  },
  /** The request for an invitation without an account (docs/BETA_INVITO.md §10). */
  invite: {
    title: "Chiedi l'invito alla beta · Trama Football",
    description:
      "Trama Football è in beta gratuita su invito: lascia la tua email e ti scriviamo quando si libera un posto. Nessun account, nessuna carta.",
    eyebrow: "Beta su invito",
    heading: "Chiedi l'invito",
    lead: "Trama è in beta gratuita su invito. Lasciaci la tua email e due righe su di te: gli inviti partono a ondate, e ti scriviamo quando c'è posto.",
    email: "La tua email",
    emailHint: "Con questa email entrerai: con Google o con il link che ti mandiamo.",
    role: "Il tuo ruolo",
    category: "La categoria che segui",
    choose: "Scegli (facoltativo)",
    roles: {
      coach: "Allenatore",
      assistant: "Vice o collaboratore",
      fitness: "Preparatore",
      analyst: "Analista",
      other: "Altro",
    },
    categories: {
      grassroots: "Scuola calcio",
      youth: "Settore giovanile",
      u19: "Juniores",
      senior_amateur: "Prima squadra dilettanti",
      other: "Altro",
    },
    expectation: "Cosa ti aspetti da Trama",
    expectationHint: "Facoltativo, al massimo 280 caratteri.",
    /** Followed by the link «informativa privacy»: the label reads «Ho letto l'informativa privacy». */
    privacy: "Ho letto l'",
    privacyLink: "informativa privacy",
    honeypot: "Non compilare questo campo",
    submit: "Chiedi l'invito",
    have: "Hai già un invito?",
    haveLink: "Entra nell'app",
    problems: {
      email: "Scrivi un indirizzo email valido.",
      privacy: "Per chiedere l'invito spunta la casella dell'informativa privacy.",
    },
    limited: "Troppe richieste in questo momento: riprova tra un'ora.",
    unavailable: "Non riusciamo a salvare la richiesta in questo momento: riprova tra qualche minuto.",
    doneTitle: "Sei in lista · Trama Football",
    doneHeading: "Sei in lista",
    done: (email: string) =>
      `Ti scriviamo a ${email} quando si libera un posto. Con quell'indirizzo entrerai, con Google o con il link dell'email.`,
    doneMore:
      "L'email arriverà da team@tramafootball.com: se non la vedi, guarda anche nello spam. Nel frattempo puoi guardare gli esercizi della libreria, senza account.",
    doneLibrary: "Apri la libreria",
  },
  contacts: {
    title: "Contatti · Trama Football",
    description: "Come scrivere a Trama Football per domande, prove della suite e proposte per le società.",
    heading: "Contatti",
    text: "Per domande, prove e società: scrivici.",
    email: "ciao@tramafootball.com",
  },
  /**
   * Privacy of the site and of the app during the public beta (docs/PIANO_BETA_PUBBLICA.md, block 1). Complete text of
   * 04/12/2026 with Stefano as controller (natural person, free personal project), awaiting the privacy consultant's review.
   * When it changes, raise TERMS_VERSION in apps/web/src/terms/terms.ts.
   */
  privacy: {
    title: "Informativa privacy · Trama Football",
    description: "Come Trama Football tratta i dati di chi visita il sito e di chi usa l'app durante la beta gratuita.",
    heading: "Informativa privacy",
    updated: "Versione del 5 dicembre 2026, in attesa della revisione di un consulente privacy.",
    intro:
      "Questa informativa vale per il sito tramafootball.com e per l'app tramafootball.app durante la beta gratuita. Riguarda chi visita il sito e chi crea un account; i dati dei giocatori inseriti dall'allenatore hanno regole loro, scritte più sotto.",
    sections: [
      {
        heading: "Chi tratta i dati",
        paragraphs: [
          "Titolare del trattamento è Stefano Pietrarelli, persona fisica. Trama Football è un suo progetto personale, offerto gratis durante la beta: non c'è una società dietro il servizio.",
          "Per qualsiasi richiesta sui tuoi dati scrivi a ciao@tramafootball.com.",
        ],
      },
      {
        heading: "Il sito",
        paragraphs: [
          "Il sito non usa cookie e non misura le visite. Le pagine si leggono senza account. Il fornitore che ospita il sito (Vercel) registra per pochi giorni i dati tecnici delle richieste, come l'indirizzo IP, per sicurezza e funzionamento.",
          "Se arrivi da un link con un'indicazione della provenienza (per esempio da Instagram), il sito la passa all'app e alla richiesta d'invito: è un'etichetta come «ig-bio», non un dato su di te.",
        ],
      },
      {
        heading: "Richiesta d'invito dal sito",
        paragraphs: [
          "Durante la beta su invito puoi chiedere l'invito dal sito senza creare un account. Trattiamo l'indirizzo email, il ruolo, la categoria e il testo che scrivi, la provenienza e la data: solo per mandarti l'invito e per scegliere a chi mandarlo per primo.",
          "Base giuridica: la tua richiesta (art. 6, par. 1, lett. b del GDPR). I dati restano fino all'invito o alla fine della beta; puoi chiederne la cancellazione quando vuoi scrivendo a ciao@tramafootball.com.",
          "Per fermare gli invii automatici il sito calcola un'impronta dell'indirizzo IP (non l'indirizzo): serve solo a limitare le richieste per ora e si cancella dopo 24 ore.",
        ],
      },
      {
        heading: "Lista d'attesa nell'app",
        paragraphs: [
          "Se entri nell'app senza invito, puoi metterti in lista d'attesa con il tuo account: trattiamo l'email dell'account, il ruolo, la categoria, il testo che scrivi, la provenienza e la data, con la stessa base giuridica e la stessa durata della richiesta dal sito. Puoi toglierti dalla lista dall'app o eliminare l'account.",
        ],
      },
      {
        heading: "L'account dell'app",
        paragraphs: [
          "Per entrare usi un account Google o il link che ti mandiamo per email. Trattiamo il tuo indirizzo email, il nome e l'immagine del profilo Google se scegli Google, la data di iscrizione e degli accessi, la versione dei termini che hai accettato e quando.",
          "Se scegli Google, è Google a verificare chi sei e a comunicarci email, nome e immagine del profilo; per ciò che fa Google vale anche la sua informativa.",
          "Base giuridica: esecuzione del servizio che hai chiesto (art. 6, par. 1, lett. b del GDPR).",
        ],
      },
      {
        heading: "I dati della tua squadra e dei giocatori",
        paragraphs: [
          "Lavagne, sedute, settimane, rosa, calendario, presenze e partite li inserisci tu: li trattiamo solo per farti usare l'app e non li guardiamo.",
          "Per i dati dei giocatori il titolare sei tu (o la tua società); il gestore di Trama li tratta per tuo conto come responsabile del trattamento (art. 28 del GDPR), alle condizioni scritte nei «Termini della beta».",
          "L'app chiede il minimo: per i giocatori bastano nome o soprannome e, per i minorenni, solo l'anno di nascita. Durante la beta i giocatori non hanno un account e non inseriscono dati: li inserisce solo lo staff.",
          "I valori di benessere (per esempio fatica, sonno, dolori) sono dati relativi alla salute: l'app non li salva senza un consenso registrato per quel giocatore (del genitore, per i minorenni), li mostra solo allo staff tecnico e li cancella dopo 12 mesi. Non scrivere diagnosi nelle note.",
        ],
      },
      {
        heading: "Misura d'uso, provenienza, segnalazioni ed errori",
        paragraphs: [
          "Durante la beta registriamo quali funzioni usi (per esempio «ha salvato una seduta»), mai cosa scrivi dentro l'app. Registriamo anche da dove sei arrivato (per esempio dalla bio di Instagram), una volta sola, al primo accesso.",
          "Base giuridica: legittimo interesse a migliorare il prodotto (art. 6, par. 1, lett. f). Puoi opporti quando vuoi dalla finestra «Segnala» dell'app: da quel momento non registriamo più nulla e la provenienza già salvata si cancella.",
          "Le segnalazioni che ci mandi (testo ed eventuale immagine dello schermo) e gli errori tecnici dell'app servono a rispondere e a correggere: restano anche se ti opponi alla misura.",
        ],
      },
      {
        heading: "Assistente AI",
        paragraphs: [
          "Le funzioni con l'intelligenza artificiale mandano ad Anthropic, il fornitore del servizio AI, solo ciò che serve alla richiesta, senza nomi dei giocatori né dati di benessere. Anthropic non usa questi dati per addestrare i suoi modelli.",
        ],
      },
      {
        heading: "Dove stanno i dati e chi li riceve",
        paragraphs: [
          "Database e file: Supabase, server nell'Unione europea (Francoforte). Sito e funzioni dell'app: Vercel. Email di accesso: Resend, nell'Unione europea. Accesso con Google: Google. Assistente AI: Anthropic. Sono fornitori che trattano i dati per conto del titolare, con accordi di trattamento. Non vendiamo dati e non li usiamo per pubblicità.",
          "Vercel, Google e Anthropic hanno sede negli Stati Uniti, quindi alcuni dati possono uscire dall'Unione europea. Il trasferimento si basa sulla decisione di adeguatezza UE-USA (Data Privacy Framework) per i fornitori che vi aderiscono e sulle clausole contrattuali standard della Commissione europea previste dai loro accordi (artt. 45 e 46 del GDPR).",
        ],
      },
      {
        heading: "Per quanto tempo",
        paragraphs: [
          "Account e dati della squadra: finché usi l'app; se elimini l'account si cancellano. Benessere: 12 mesi. Misura d'uso: 12 mesi. Errori tecnici: 90 giorni. Segnalazioni: finché servono a rispondere, al massimo fino alla fine della beta.",
          "Il titolare tiene copie di sicurezza cifrate del database per poter ripristinare i dati in caso di guasto; ogni copia si cancella entro 30 giorni.",
        ],
      },
      {
        heading: "Se la beta finisce o cambia gestore",
        paragraphs: [
          "Se la beta chiude, ti avvisiamo almeno 30 giorni prima, nell'app e per email, così puoi esportare i tuoi dati; poi li cancelliamo.",
          "Se in futuro il servizio passasse a una società o a un altro gestore, i tuoi dati non passeranno senza che tu lo scelga: ti chiederemo, con almeno 30 giorni di preavviso, se vuoi spostare il tuo account. Gli account di chi non accetta si cancellano alla chiusura della beta.",
        ],
      },
      {
        heading: "I tuoi diritti",
        paragraphs: [
          "Puoi chiedere accesso, rettifica, cancellazione, limitazione, portabilità dei dati e opporti al trattamento scrivendo a ciao@tramafootball.com. Puoi esportare i tuoi dati ed eliminare l'account dall'app. Hai diritto di presentare reclamo al Garante per la protezione dei dati personali.",
        ],
      },
    ],
  },

  /** The site's own terms (pages and library), unchanged by the beta. */
  terms: {
    title: "Termini del sito · Trama Football",
    description: "Termini d'uso del sito tramafootball.com.",
    heading: "Termini del sito",
    paragraphs: [
      "I contenuti del sito e della libreria si possono guardare e condividere citando Trama Football.",
      "I termini dell'app durante la beta gratuita sono nella pagina «Termini della beta».",
    ],
  },
  /**
   * Terms of the public beta, accepted in the app at the first sign-in (docs/PIANO_BETA_PUBBLICA.md, block 1). Complete text
   * of 04/12/2026, awaiting the privacy consultant's review. When they change, the app's TERMS_VERSION goes up (same date as
   * `updated`) and everyone accepts them again.
   */
  betaTerms: {
    title: "Termini della beta · Trama Football",
    description: "Le condizioni per usare gratis Trama Board, Trama Train e Trama Squad durante la beta.",
    heading: "Termini della beta",
    updated: "Versione 2026-12-05 (5 dicembre 2026, in attesa della revisione di un consulente privacy).",
    intro:
      "Usando l'app tramafootball.app durante la beta accetti queste condizioni. Le accetti al primo accesso; se cambiano, te le chiediamo di nuovo.",
    sections: [
      {
        heading: "Chi gestisce il servizio",
        paragraphs: [
          "Trama Football è gestito da Stefano Pietrarelli, persona fisica, come progetto personale e gratuito. Non c'è una società dietro il servizio e la beta non ha scopo commerciale. Contatti: ciao@tramafootball.com.",
        ],
      },
      {
        heading: "Cos'è la beta",
        paragraphs: [
          "Trama Football è in prova: Trama Board, Trama Train e Trama Squad si usano gratis, con i limiti indicati nell'app. Le funzioni possono cambiare, arrivare o sparire mentre le miglioriamo con le segnalazioni di chi le usa.",
          "Durante la beta si entra su invito: l'invito vale per l'indirizzo email a cui lo mandiamo, non si cede e non si vende. Chi è entrato resta dentro anche se l'invito viene tolto, salvo violazione di questi termini.",
        ],
      },
      {
        heading: "Gratis, senza impegno",
        paragraphs: [
          "Durante la beta non si paga nulla e non chiediamo carte di pagamento. Quando la beta finirà ti avviseremo almeno 30 giorni prima, nell'app e per email, e ti diremo cosa cambia. Nulla cambierà per il tuo account senza che tu lo scelga.",
        ],
      },
      {
        heading: "Nessuna garanzia di continuità",
        paragraphs: [
          "Facciamo il possibile perché l'app funzioni e i dati siano al sicuro, con copie periodiche; ma in una beta possono esserci errori, interruzioni e funzioni incomplete. Il servizio è fornito così com'è, nei limiti consentiti dalla legge.",
          "Tieni una copia di ciò che ti serve davvero: lavagne, sedute e settimane si esportano dall'app.",
        ],
      },
      {
        heading: "I tuoi contenuti",
        paragraphs: [
          "Lavagne, sedute ed esercizi che crei restano tuoi. Ci autorizzi solo a conservarli e mostrarli a te e alle persone con cui li condividi. Non pubblichiamo nulla di tuo senza il tuo consenso.",
        ],
      },
      {
        heading: "I dati dei giocatori",
        paragraphs: [
          "Se inserisci dati di giocatori, sei tu (o la tua società) il titolare: rispondi di averli raccolti in modo corretto e di aver informato i giocatori e, per i minorenni, i genitori.",
          "Inserisci il minimo: nome o soprannome e, per i minorenni, solo l'anno di nascita. I valori di benessere si salvano solo dopo aver registrato nell'app il consenso del giocatore (del genitore, per i minorenni). Non scrivere diagnosi né dati sanitari nelle note e nelle segnalazioni.",
        ],
      },
      {
        heading: "Trattamento per tuo conto (art. 28 del GDPR)",
        paragraphs: [
          "Per i dati dei giocatori il gestore è tuo responsabile del trattamento. Questi termini sono l'accordo tra te e il gestore: le tue istruzioni sono l'uso che fai dell'app.",
          "Il gestore tratta quei dati solo per farti usare l'app e non li guarda; chi può accedervi è tenuto alla riservatezza. I dati viaggiano cifrati, il database sta nell'Unione europea e ogni squadra vede solo i propri dati, con regole controllate nel database.",
          "Autorizzi in via generale l'uso dei fornitori elencati nell'informativa privacy; se se ne aggiunge o cambia uno ti avvisiamo nell'app e puoi opporti smettendo di usare il servizio.",
          "Il gestore ti aiuta a rispondere alle richieste dei giocatori (accesso, rettifica, cancellazione), ti avvisa senza ingiustificato ritardo se si verifica una violazione dei dati che ti riguarda e ti dà le informazioni che servono a dimostrare il rispetto di queste regole.",
          "Quando elimini l'account o la beta finisce, i dati si cancellano; prima puoi esportarli dall'app. Le copie di sicurezza si cancellano entro 30 giorni.",
        ],
      },
      {
        heading: "Regole d'uso",
        paragraphs: [
          "Non usare l'app per scopi illeciti, non provare ad accedere ai dati di altri, non caricare contenuti di cui non hai i diritti. Possiamo sospendere un account che viola queste regole, avvisandoti quando possibile.",
        ],
      },
      {
        heading: "Fine dell'uso e cambio di gestore",
        paragraphs: [
          "Puoi smettere quando vuoi ed eliminare l'account dall'app: i tuoi dati si cancellano. Se la beta chiude, ti avvisiamo almeno 30 giorni prima per lasciarti il tempo di esportare i dati, poi li cancelliamo.",
          "Se in futuro il servizio passasse a una società o a un altro gestore, il tuo account non passerà senza che tu lo scelga: te lo chiederemo con almeno 30 giorni di preavviso, e gli account di chi non accetta si cancellano alla chiusura della beta.",
        ],
      },
      {
        heading: "Privacy, legge e contatti",
        paragraphs: [
          "Come trattiamo i dati è scritto nell'informativa privacy. Questi termini sono regolati dalla legge italiana; restano salvi i diritti che la legge ti riconosce come consumatore. Per qualsiasi domanda: ciao@tramafootball.com.",
        ],
      },
    ],
  },
  notFound: {
    title: "Pagina non trovata · Trama Football",
    description: "La pagina cercata non esiste.",
    heading: "Pagina non trovata",
    text: "La pagina che cerchi non c'è, o non c'è più.",
    home: "Torna alla home",
  },
  unavailable: {
    title: "Servizio non disponibile · Trama Football",
    heading: "Servizio non disponibile",
    text: "Non riusciamo a leggere la pagina in questo momento: riprova tra qualche minuto.",
  },
  library: {
    title: "Libreria di esercizi animati per il calcio · Trama Football",
    description:
      "Esercizi di calcio animati da guardare e riprodurre senza account: riscaldamento, possesso, costruzione, finalizzazione, transizioni, difesa e palle inattive.",
    heading: "Libreria di esercizi",
    lead: "Esercizi animati da guardare fase per fase, senza account, e da copiare tra le tue lavagne.",
    empty: "Gli esercizi arrivano presto.",
    categories: {
      riscaldamento: "Riscaldamento",
      possesso: "Possesso palla",
      costruzione: "Costruzione dal basso",
      finalizzazione: "Finalizzazione",
      transizioni: "Transizioni",
      difesa: "Fase difensiva",
      "palle-inattive": "Palle inattive",
    },
    itemTitle: (title: string) => `${title}: esercizio animato · Trama Football`,
    open: "Copia nelle mie lavagne",
    openNote: "Si apre in Trama Board, gratis: diventa una tua lavagna da modificare.",
    more: (category: string) => `Altri esercizi: ${category}`,
    back: "Tutta la libreria",
    preview: (title: string) => `Anteprima di «${title}»`,
  },
  board: {
    play: "Riproduci",
    fullscreen: "Schermo intero",
    phases: (n: number) => (n === 1 ? "1 fase" : `${n} fasi`),
    seconds: (s: number) => `${Math.round(s)} secondi`,
    noScript: "Per vedere l'animazione serve JavaScript: qui sopra c'è la prima fase.",
  },
  /** What each video of the app shows (the caption under it). */
  videos: {
    board: "Una nuova fase: i difensori si allargano, poi «Riproduci».",
    train: "La settimana tipo e una seduta con gli esercizi disegnati.",
    squad: "Un allenamento in calendario: tutti presenti con un tocco.",
  },
  og: {
    siteAlt: "Trama Football: la settimana, la lavagna, la partita.",
    sharedEyebrow: "Lavagna condivisa",
    boardAlt: (title: string) => `${title}: la prima fase della lavagna`,
  },
  shared: {
    titleSuffix: "Trama Board",
    description: "Una lavagna animata condivisa con Trama Board.",
    by: "Condivisa con Trama Board, in sola lettura.",
    missingTitle: "Lavagna non disponibile · Trama Board",
    missingHeading: "Lavagna non disponibile",
    missing: "Il link non è valido o la lavagna non è più condivisa.",
    make: "Crea la tua lavagna",
  },
} as const;
