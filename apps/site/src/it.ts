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
    plans: "Piani",
    signIn: "Accedi",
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
  cta: {
    start: "Inizia gratis",
    noCard: "Nessuna carta richiesta",
    discover: "Scopri",
  },
  home: {
    title: "Trama Football: la suite per chi allena e analizza il calcio",
    description:
      "Lavagna tattica animata, programmazione della settimana, gestione della squadra e analisi video: Trama Board, Trama Train, Trama Squad e Trama Match in una suite sola.",
    eyebrow: "Per chi allena e analizza il calcio",
    heading: ["La settimana.", "La lavagna.", "La partita."],
    /** Index of the heading line in the accent colour. */
    accentLine: 1,
    lead: "Una trama sola: programmi la settimana, disegni l'esercizio, prepari la partita e la rivedi.",
    /** Beta (03/12): who arrives from Instagram knows what they are trying. */
    beta: { label: "Beta", text: "Si usa gratis, e le segnalazioni dei primi allenatori decidono cosa arriva dopo." },
    where: "Nel browser, su computer, iPad e telefono. Trama Match sul Mac.",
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
        text: "Numeri, ruoli e colori della tua squadra, uguali nella seduta e nella partita.",
      },
      {
        title: "Collega l'idea",
        text: "Ogni esercizio porta un principio di gioco: la settimana mostra cosa stai allenando.",
      },
      {
        title: "Mostra cosa succede",
        text: "Fase per fase, con frecce, Faro e Focus: in campo, in video o in spogliatoio.",
      },
    ],
    faqHeading: "Domande frequenti",
    faq: [
      {
        q: "Quanto costa?",
        a: "Si comincia gratis, senza carta: lavagne illimitate, esercizi animati e la settimana di allenamento. I piani a pagamento tolgono il marchio dai video e aggiungono funzioni.",
      },
      {
        q: "Serve installare qualcosa?",
        a: "No: Trama Board, Trama Train e Trama Squad funzionano nel browser, su computer, iPad e telefono. Trama Match è un'app per Mac, perché analizza il video sul tuo computer.",
      },
      {
        q: "Posso usarlo al campo senza rete?",
        a: "Sì: la seduta del giorno si apre in modalità campo anche senza connessione, con i tempi degli esercizi e le lavagne.",
      },
      {
        q: "Uso già TrainMind: perdo il mio lavoro?",
        a: "No: il backup di TrainMind si importa in Trama Train con sedute, esercizi, presenze e carichi.",
      },
      {
        q: "Dove stanno i dati della mia squadra?",
        a: "Su server nell'Unione europea. Dei giocatori minorenni si registra solo l'anno di nascita, e le partite di Trama Match restano sul tuo Mac.",
      },
      {
        q: "Posso mandare un esercizio ai giocatori?",
        a: "Sì: un link in sola lettura che si apre senza account, oppure il video, l'immagine o il PDF esportati da Trama Board.",
      },
    ],
    plansHeading: "Si comincia gratis",
    plansText:
      "Il piano gratuito resta gratuito. Pro toglie il marchio dai video e aggiunge effetti, presentazione e lavagne dall'AI.",
    plansLink: "Confronta i piani",
    libraryHeading: "Esercizi animati, gratis",
    libraryText: "Una raccolta di esercizi da guardare e riprodurre senza account, pronti da aprire in Trama Board.",
    libraryLink: "Apri la libreria",
    closing: "Prova Trama con la tua prossima settimana.",
  },
  products: {
    board: {
      pill: "Lavagna",
      name: "Trama Board",
      path: "/lavagna-tattica",
      title: "Trama Board: lavagna tattica animata per il calcio",
      description:
        "Disegna esercizi e situazioni di gioco, falli muovere fase per fase ed esporta il video per la squadra. Nel browser, su computer e iPad.",
      payoff: "Dalla lavagna al video per la squadra.",
      points: [
        "Giocatori, pallone e attrezzi che si muovono fase per fase",
        "Video, immagini e PDF pronti da mandare alla squadra",
        "Link in sola lettura e modalità presentazione",
      ],
    },
    train: {
      pill: "Settimana",
      name: "Trama Train",
      path: "/programmazione-allenamento",
      title: "Trama Train: programmazione dell'allenamento e della stagione",
      description:
        "La settimana di allenamento con carichi, presenze e prontezza, le sedute con le lavagne e la stagione costruita sui tuoi principi di gioco.",
      payoff: "Il tuo metodo, non una stagione preconfezionata.",
      points: [
        "Settimana con i giorni dalla partita, carichi e prontezza",
        "Sedute con esercizi, lavagne e stampa per il campo",
        "Principi di gioco, stagione e valutazioni",
      ],
    },
    squad: {
      pill: "Squadra",
      name: "Trama Squad",
      path: "/gestione-squadra",
      title: "Trama Squad: gestione della squadra, convocazioni e distinta",
      description:
        "Rosa, calendario, convocazioni, distinta, risultati e squalifiche della tua squadra, collegati alla settimana di allenamento.",
      payoff: "Sai chi c'è prima di venerdì.",
      points: [
        "Convocazioni e distinta dalla disponibilità della settimana",
        "Risultati, minuti, gol e cartellini",
        "Squalifiche e statistiche della stagione",
      ],
    },
    match: {
      pill: "Partita",
      name: "Trama Match",
      path: "/analisi-video",
      title: "Trama Match: analisi video della partita",
      description:
        "L'analisi della partita sul tuo Mac: eventi, clip e report, collegati ai principi che alleni durante la settimana.",
      payoff: "La partita analizzata, non solo guardata.",
      points: [
        "Analisi del video sul Mac, senza caricare la partita",
        "Clip ed eventi per principio di gioco",
        "Dalla partita alla settimana di allenamento",
      ],
    },
  },
  plans: {
    title: "Piani e prezzi di Trama Football",
    description:
      "Trama Board gratuito o Pro, mensile o annuale: cosa cambia tra i piani. Coach per chi allena e prepara la partita, Club per le società.",
    heading: "Piani",
    lead: "Si comincia gratis, senza carta. Pro toglie il marchio e aggiunge gli strumenti per presentare.",
    tableLabel: "Confronto dei piani di Trama Board",
    feature: "Funzione",
    columns: [
      { key: "free", name: "Gratuito", note: "Per sempre" },
      { key: "monthly", name: "Pro mensile", note: "Consigliato" },
      { key: "yearly", name: "Pro annuale", note: "Pagato una volta l'anno" },
    ],
    price: "Prezzo in arrivo",
    free: "0 €",
    start: "Inizia gratis",
    yes: "Sì",
    no: "No",
    unlimited: "Illimitate",
    /** One label per limit of Trama Board in @trama/plans (a test checks they match). */
    limits: {
      boards_max: "Lavagne salvate",
      phases_max: "Fasi per lavagna",
      export_max_height: "Video ed esportazioni fino a",
      video_watermark: "Video senza marchio",
      pdf_watermark: "PDF senza marchio",
      svg: "Esportazione SVG",
      effects: "Faro, Focus e disegno progressivo",
      presentation: "Modalità presentazione",
      ai_monthly: "Lavagne dall'AI al mese",
    },
    /** Limits shown inverted: the plan has «no mark» when the mark is off. */
    inverted: ["video_watermark", "pdf_watermark"],
    height: (px: number) => (px >= 2160 ? "4K" : `${px}p`),
    othersHeading: "Per lo staff e le società",
    others: [
      {
        name: "Coach",
        text: "Trama Train, Trama Squad e Trama Board Pro insieme, per chi allena e prepara la partita.",
      },
      { name: "Club", text: "Più squadre, staff e giocatori della società, con i ruoli e i consensi." },
    ],
    soon: "In arrivo",
  },
  contacts: {
    title: "Contatti · Trama Football",
    description: "Come scrivere a Trama Football per domande, prove della suite e proposte per le società.",
    heading: "Contatti",
    text: "Per domande, prove e società: scrivici.",
    email: "ciao@tramafootball.com",
  },
  /**
   * Privacy of the site and of the app during the public beta (docs/PIANO_BETA_PUBBLICA.md, block 1): a DRAFT for Stefano and
   * then the privacy consultant. Words in [square brackets] are still to be filled in.
   */
  privacy: {
    title: "Informativa privacy · Trama Football",
    description: "Come Trama Football tratta i dati di chi visita il sito e di chi usa l'app durante la beta gratuita.",
    heading: "Informativa privacy",
    updated: "Bozza del 3 dicembre 2026, da rileggere prima della pubblicazione definitiva.",
    intro:
      "Questa informativa vale per il sito tramafootball.com e per l'app tramafootball.app durante la beta gratuita. Riguarda chi visita il sito e chi crea un account; i dati dei giocatori inseriti dall'allenatore hanno regole loro, scritte più sotto.",
    sections: [
      {
        heading: "Chi tratta i dati",
        paragraphs: [
          "Titolare del trattamento: [nome, indirizzo e codice fiscale o partita IVA del titolare]. Contatti: ciao@tramafootball.com.",
        ],
      },
      {
        heading: "Il sito",
        paragraphs: [
          "Il sito non usa cookie e non misura le visite. Le pagine si leggono senza account. Il fornitore che ospita il sito (Vercel) registra per pochi giorni i dati tecnici delle richieste, come l'indirizzo IP, per sicurezza e funzionamento.",
          "Se arrivi da un link con un'indicazione della provenienza (per esempio da Instagram), il sito la passa all'app quando premi «Entra gratis»: è un'etichetta come «ig-bio», non un dato su di te.",
        ],
      },
      {
        heading: "L'account dell'app",
        paragraphs: [
          "Per entrare usi un account Google o il link che ti mandiamo per email. Trattiamo il tuo indirizzo email, il nome e l'immagine del profilo Google se scegli Google, la data di iscrizione e degli accessi, la versione dei termini che hai accettato e quando.",
          "Base giuridica: esecuzione del servizio che hai chiesto (art. 6, par. 1, lett. b del GDPR).",
        ],
      },
      {
        heading: "I dati della tua squadra",
        paragraphs: [
          "Lavagne, sedute, settimane, rosa, calendario, presenze e partite li inserisci tu: li trattiamo solo per farti usare l'app e non li guardiamo. Per i giocatori minorenni l'app registra solo l'anno di nascita.",
          "Se inserisci dati di giocatori, li tratti tu (o la tua società) come titolare; noi li conserviamo per tuo conto. Inserisci solo ciò che serve all'attività sportiva e non scrivere diagnosi nelle note.",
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
          "Le funzioni con l'intelligenza artificiale mandano al fornitore del servizio AI solo ciò che serve alla richiesta, senza nomi dei giocatori né dati di benessere. Il fornitore non usa questi dati per addestrare i suoi modelli.",
        ],
      },
      {
        heading: "Dove stanno i dati e chi li riceve",
        paragraphs: [
          "Database e file: Supabase, server nell'Unione europea (Francoforte). Sito e funzioni: Vercel. Email di accesso: Resend. Assistente AI: [fornitore del servizio AI]. Sono fornitori che trattano i dati per nostro conto, con accordi di trattamento. Non vendiamo dati e non li usiamo per pubblicità.",
        ],
      },
      {
        heading: "Per quanto tempo",
        paragraphs: [
          "Account e dati della squadra: finché usi l'app; se elimini l'account si cancellano. Misura d'uso: 12 mesi. Errori tecnici: 90 giorni. Segnalazioni: finché servono a rispondere, al massimo fino alla fine della beta.",
        ],
      },
      {
        heading: "I tuoi diritti",
        paragraphs: [
          "Puoi chiedere accesso, rettifica, cancellazione, limitazione, portabilità dei dati e opporti al trattamento scrivendo a ciao@tramafootball.com. Puoi eliminare l'account dall'app. Hai diritto di presentare reclamo al Garante per la protezione dei dati personali.",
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
   * Terms of the public beta, accepted in the app at the first sign-in (docs/PIANO_BETA_PUBBLICA.md, block 1). A DRAFT for
   * Stefano. When they change, the app's TERMS_VERSION goes up and everyone accepts them again.
   */
  betaTerms: {
    title: "Termini della beta · Trama Football",
    description: "Le condizioni per usare gratis Trama Board, Trama Train e Trama Squad durante la beta.",
    heading: "Termini della beta",
    updated: "Versione 2026-12-03 (bozza del 3 dicembre 2026, da rileggere prima della pubblicazione definitiva).",
    intro:
      "Usando l'app tramafootball.app durante la beta accetti queste condizioni. Le accetti al primo accesso; se cambiano, te le chiediamo di nuovo.",
    sections: [
      {
        heading: "Cos'è la beta",
        paragraphs: [
          "Trama Football è in prova: Trama Board, Trama Train e Trama Squad si usano gratis, con i limiti indicati nell'app. Le funzioni possono cambiare, arrivare o sparire mentre le miglioriamo con le segnalazioni di chi le usa.",
        ],
      },
      {
        heading: "Gratis, senza impegno",
        paragraphs: [
          "Durante la beta non si paga nulla e non chiediamo carte di pagamento. Quando la beta finirà ti avviseremo almeno 30 giorni prima, nell'app e per email, e ti diremo cosa resta gratuito e cosa no. Non passerai mai a un piano a pagamento senza sceglierlo tu.",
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
          "Se inserisci dati di giocatori, sei tu (o la tua società) a rispondere di averli raccolti in modo corretto. Inserisci solo ciò che serve all'attività sportiva; per i minorenni l'app registra solo l'anno di nascita. Non scrivere diagnosi né dati sanitari nelle note e nelle segnalazioni.",
        ],
      },
      {
        heading: "Regole d'uso",
        paragraphs: [
          "Non usare l'app per scopi illeciti, non provare ad accedere ai dati di altri, non caricare contenuti di cui non hai i diritti. Possiamo sospendere un account che viola queste regole, avvisandoti quando possibile.",
        ],
      },
      {
        heading: "Fine dell'uso",
        paragraphs: [
          "Puoi smettere quando vuoi ed eliminare l'account dall'app: i tuoi dati si cancellano. Se la beta chiude senza un seguito, ti lasciamo il tempo di esportare i dati prima di cancellarli.",
        ],
      },
      {
        heading: "Privacy, legge e contatti",
        paragraphs: [
          "Come trattiamo i dati è scritto nell'informativa privacy. Questi termini sono regolati dalla legge italiana; restano salvi i diritti che la legge ti riconosce come consumatore. Per qualsiasi domanda: ciao@tramafootball.com. Gestore del servizio: [nome, indirizzo e codice fiscale o partita IVA].",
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
    lead: "Esercizi animati scelti da Trama: guardali fase per fase, senza account, e aprili in Trama Board per farli tuoi.",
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
    board: "Trama Board: una nuova fase, i difensori che si allargano, poi «Riproduci».",
    train: "Trama Train: la settimana tipo e una seduta aperta con gli esercizi disegnati.",
    squad: "Trama Squad: un allenamento in calendario, tutti presenti con un tocco e l'RPE.",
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
