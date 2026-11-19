/** Italian strings of board-store. */
export const it = {
  copyOf: (title: string) => `${title} (copia)`,
  untitledFolder: "Nuova cartella",
  errors: {
    notFound: "Lavagna non trovata: forse è stata eliminata.",
    folderNotFound: "Cartella non trovata.",
    folderName: "Il nome della cartella non può essere vuoto (al massimo 80 caratteri).",
    storage: (msg: string) => `Salvataggio non riuscito sul dispositivo: ${msg}`,
    cloud: (msg: string) => `Salvataggio nell'account non riuscito: ${msg}`,
    tooLarge: "La lavagna è troppo grande per essere salvata (massimo 512 KB).",
  },
} as const;
