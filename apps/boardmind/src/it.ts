/** Italian strings of the Trama Board app (code name: boardmind). */
/** Supabase and Google answer in English: the usual reasons in Italian, the rest as they come. */
function signInReason(msg: string): string {
  if (msg === "sign-in incomplete")
    return "Google ti ha riconosciuto, ma l'accesso non si è completato. Riprova aprendo questa pagina direttamente nel browser (Safari, Chrome…); se succede ancora, la configurazione dell'app va controllata.";
  if (/signups? not allowed|not allowed for this instance/i.test(msg)) return "questo account non è abilitato.";
  if (/access[_ ]denied|cancel/i.test(msg)) return "accesso annullato.";
  if (/provider is not enabled|unsupported provider/i.test(msg)) return "l'accesso con Google non è ancora attivo.";
  return msg;
}

export const it = {
  app: "Trama Board",
  suite: "Trama",
  suiteMark: "Football",
  payoff: "La settimana, la lavagna, la partita. Una trama sola.",
  loginIntro: "Accedi per aprire le tue lavagne: le ritrovi su ogni dispositivo.",
  boards: "Lavagne",
  allBoards: "Tutte le lavagne",
  noFolder: "Senza cartella",
  folders: "Cartelle",
  newFolder: "Nuova cartella",
  folderName: "Nome della cartella",
  rename: "Rinomina",
  delete: "Elimina",
  confirmDelete: "Conferma eliminazione",
  cancel: "Annulla",
  create: "Crea",
  open: "Apri",
  duplicate: "Duplica",
  moveTo: "Sposta in",
  newBoard: "Nuova lavagna",
  empty: "Nessuna lavagna qui. Creane una con «Nuova lavagna».",
  cloudNotice: (email: string) => `Lavagne salvate nel tuo account (${email}): le ritrovi su ogni dispositivo.`,
  signOut: "Esci",
  signInGoogle: "Continua con Google",
  signInError: (msg: string) => `Accesso non riuscito: ${signInReason(msg)}`,
  importLocal: (n: number) =>
    n === 1
      ? "C'è 1 lavagna salvata solo su questo dispositivo."
      : `Ci sono ${n} lavagne salvate solo su questo dispositivo.`,
  importAction: "Spostale nel tuo account",
  imported: (n: number) => (n === 1 ? "1 lavagna spostata nel tuo account." : `${n} lavagne spostate nel tuo account.`),
  localNotice:
    "Le lavagne sono salvate in questo browser, su questo dispositivo: scarica il JSON di quelle importanti.",
  phases: (n: number) => (n === 1 ? "1 fase" : `${n} fasi`),
  edited: (when: string) => `modificata ${when}`,
  today: (time: string) => `oggi alle ${time}`,
  title: "Titolo",
  untitled: "Nuova lavagna",
  template: "Parti da",
  templates: {
    full: "Campo intero vuoto",
    formations: "Due squadre schierate",
    half: "Metà campo",
    rect: "Spazio delimitato",
    import: "File JSON (Trama Board o esportato)",
  },
  teamA: "Squadra A",
  teamB: "Squadra B",
  width: "Lunghezza (m)",
  height: "Larghezza (m)",
  file: "File",
  folder: "Cartella",
  importError: "Il file non contiene una lavagna valida",
  back: "Lavagne",
  edit: "Modifica",
  play: "Riproduci",
  export: "Esporta",
  exportVideo: "Video",
  exportPng: "PNG della fase",
  exportSvg: "SVG della fase",
  exportJson: "JSON",
  exporting: "Esportazione del video…",
  videoCards: "Nel video",
  introCard: "Cartello iniziale",
  lineupCard: (team: string) => `Formazione: ${team}`,
  bannerCard: "Banner numerato per fase",
  clubTheme: "Tema del club",
  clubColor: "Colore",
  clubLogo: "Stemma",
  clubLogoChoose: "Scegli un'immagine…",
  clubLogoRemove: "Togli lo stemma",
  clubLogoCorner: "Stemma nell'angolo del campo",
  clubLogoError: "Immagine non leggibile: usa un PNG, JPG o SVG",
  saved: (time: string) => `Salvata alle ${time}`,
  saving: "Salvataggio…",
  unsaved: "Modifiche da salvare",
  saveError: (msg: string) => `Non salvata: ${msg}`,
  notFound: "Questa lavagna non esiste più.",
  loading: "Caricamento…",
} as const;
