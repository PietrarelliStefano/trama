/** Italian strings of board-export (file names, watermark, cards, errors). */
export const it = {
  watermark: "Fatto con Trama Board",
  phaseFile: (n: number) => `fase-${n}`,
  defaultName: "lavagna",
  frame: {
    /** Eyebrow above the title of the e1 frame when team A has no name. */
    eyebrow: "Trama Board",
    phase: (n: number) => `Fase ${n}`,
  },
  cards: {
    eyebrow: "Lavagna tattica",
    untitled: "Lavagna senza titolo",
    lineup: "Formazione",
    versus: (a: string, b: string) => `${a} contro ${b}`,
    phases: (n: number) => (n === 0 ? "Posizione di partenza" : n === 1 ? "1 fase" : `${n} fasi`),
  },
  errors: {
    noWebCodecs:
      "Questo browser non sa creare video (manca WebCodecs). Usa Chrome, Edge o Safari 17 o successivi, oppure esporta le fasi in PNG.",
    noCodec:
      "Questo browser non sa codificare né H.264 (MP4) né VP9 (WebM) a questa risoluzione. Prova con Chrome o Edge aggiornati, oppure esporta le fasi in PNG.",
    noCanvas: "Questo browser non permette di disegnare fuori dallo schermo (OffscreenCanvas).",
    encoder: (msg: string) => `Errore del codificatore video: ${msg}`,
    aborted: "Esportazione annullata",
    worker: "L'esportazione del video si è interrotta. Riprova.",
  },
} as const;
