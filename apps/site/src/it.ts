/** All the text of the site (docs/PIANO_SITO.md). Only Italian; the app names are proper names. */
export const it = {
  brand: "Trama Football",
  suitePayoff: "La settimana, la lavagna, la partita. Una trama sola.",
  support: "Undici in campo. Uno che pensa.",
  skip: "Vai al contenuto",
  nav: {
    label: "Navigazione principale",
    products: "Prodotti",
    library: "Libreria",
    plans: "Piani",
    signIn: "Accedi",
  },
  footer: {
    label: "Piè di pagina",
    contacts: "Contatti",
    privacy: "Privacy",
    terms: "Termini",
    rights: (year: number) => `© ${year} Trama Football`,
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
    heading: "La settimana, la lavagna, la partita.",
    lead: "Una trama sola: programmi la settimana, disegni l'esercizio, prepari la partita e la rivedi.",
    productsHeading: "Quattro app, una squadra",
    libraryHeading: "Esercizi animati, gratis",
    libraryText: "Una raccolta di esercizi da guardare e riprodurre senza account, pronti da aprire in Trama Board.",
    libraryLink: "Apri la libreria",
  },
  products: {
    board: {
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
    title: "Piani di Trama Football",
    description: "Il piano gratuito di Trama e i piani Pro, Coach e Club per allenatori, staff e società.",
    heading: "Piani",
    lead: "Si comincia gratis. I piani a pagamento arrivano presto.",
    tiers: [
      { name: "Free", text: "Per provare la suite: lavagne illimitate e le funzioni di base." },
      { name: "Pro", text: "Per chi allena: tutte le funzioni di un'app, senza marchio negli export." },
      { name: "Coach", text: "Per chi allena e prepara la partita: le app della suite insieme." },
      { name: "Club", text: "Per le società: più squadre, staff e giocatori." },
    ],
    soon: "Prezzi in arrivo",
  },
  contacts: {
    title: "Contatti · Trama Football",
    description: "Come scrivere a Trama Football per domande, prove della suite e proposte per le società.",
    heading: "Contatti",
    text: "Per domande, prove e società: scrivici.",
    email: "ciao@tramafootball.com",
  },
  privacy: {
    title: "Privacy del sito · Trama Football",
    description: "Come il sito tramafootball.com tratta i dati di chi lo visita.",
    heading: "Privacy del sito",
    paragraphs: [
      "Questo sito non usa cookie e non misura le visite. Le pagine si leggono senza account.",
      "L'informativa sui dati trattati dall'app è nell'app, al momento dell'iscrizione.",
    ],
  },
  terms: {
    title: "Termini del sito · Trama Football",
    description: "Termini d'uso del sito tramafootball.com.",
    heading: "Termini del sito",
    paragraphs: [
      "I contenuti del sito e della libreria si possono guardare e condividere citando Trama Football.",
      "I termini del servizio dell'app sono nell'app, al momento dell'iscrizione.",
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
  board: {
    play: "Riproduci",
    fullscreen: "Schermo intero",
    phases: (n: number) => (n === 1 ? "1 fase" : `${n} fasi`),
    seconds: (s: number) => `${Math.round(s)} secondi`,
    noScript: "Per vedere l'animazione serve JavaScript: qui sopra c'è la prima fase.",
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
