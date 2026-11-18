/** Italian strings of board-export (file names, watermark, errors). */
export const it = {
  watermark: "Fatto con BoardMind",
  phaseFile: (n: number) => `fase-${n}`,
  defaultName: "lavagna",
  errors: {
    noWebCodecs:
      "Questo browser non sa creare video (manca WebCodecs). Usa Chrome, Edge o Safari 17 o successivi, oppure esporta le fasi in PNG.",
    noCodec:
      "Questo browser non sa codificare né H.264 (MP4) né VP9 (WebM) a questa risoluzione. Prova con Chrome o Edge aggiornati, oppure esporta le fasi in PNG.",
    noCanvas: "Questo browser non permette di disegnare fuori dallo schermo (OffscreenCanvas).",
    encoder: (msg: string) => `Errore del codificatore video: ${msg}`,
    aborted: "Esportazione annullata",
  },
} as const;
