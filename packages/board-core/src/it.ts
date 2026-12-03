/**
 * Italian strings of board-core: validation errors, migration errors, defaults of a new board.
 * The interface is Italian only (docs/STATO.md, 18/11/2026).
 */

import { field } from "@trama/tokens";

const fmtList = (values: readonly unknown[]): string =>
  values.map((v) => (typeof v === "string" ? `"${v}"` : String(v))).join(", ");

const TYPE_NAMES: Record<string, string> = {
  string: "un testo",
  number: "un numero",
  boolean: "vero/falso",
  object: "un oggetto",
  array: "un elenco",
  null: "null",
  undefined: "nessun valore",
  bigint: "un intero grande",
  symbol: "un simbolo",
  function: "una funzione",
  nan: "NaN",
  record: "un oggetto",
};

export const typeName = (t: string): string => TYPE_NAMES[t] ?? t;

export const it = {
  defaults: {
    title: "Nuova lavagna",
    teamA: "Squadra A",
    teamB: "Squadra B",
    neutrals: "Jolly",
  },

  schema: {
    required: "campo obbligatorio mancante",
    invalidType: (expected: string, received: string) =>
      `tipo non valido: atteso ${typeName(expected)}, trovato ${typeName(received)}`,
    notFinite: "deve essere un numero finito",
    notInteger: "deve essere un numero intero",
    minNumber: (min: number | bigint, inclusive: boolean) =>
      inclusive ? `deve essere almeno ${min}` : `deve essere maggiore di ${min}`,
    maxNumber: (max: number | bigint, inclusive: boolean) =>
      inclusive ? `deve essere al massimo ${max}` : `deve essere minore di ${max}`,
    minItems: (min: number | bigint) => `servono almeno ${min} elementi`,
    maxItems: (max: number | bigint) => `al massimo ${max} elementi`,
    minLength: (min: number | bigint) => `servono almeno ${min} caratteri`,
    maxLength: (max: number | bigint) => `al massimo ${max} caratteri`,
    invalidValue: (values: readonly unknown[]) =>
      values.length === 1
        ? `valore non ammesso: atteso ${fmtList(values)}`
        : `valore non ammesso: atteso uno tra ${fmtList(values)}`,
    unknownKeys: (keys: readonly string[]) =>
      keys.length === 1 ? `campo non previsto: "${keys[0]}"` : `campi non previsti: ${fmtList(keys)}`,
    invalidUnion: "valore non valido: non corrisponde a nessuna delle forme ammesse",
    invalidDiscriminator: (key: string, values: readonly unknown[]) =>
      `"${key}" non valido: atteso uno tra ${fmtList(values)}`,
    invalidDate: "data non valida: atteso il formato ISO 8601 (es. 2026-11-18T10:00:00Z)",
    invalidColor: `colore non valido: atteso un esadecimale come ${field.teamA}`,
    invalidFormat: "formato non valido",
    invalid: "valore non valido",
    tooManyEntities: (max: number) => `troppe entità: al massimo ${max}`,
    tooManyPhases: (max: number) => `troppe fasi: al massimo ${max}`,
    noPhases: "serve almeno una fase",
    tooManyAnnotations: (max: number) => `troppe annotazioni nella fase: al massimo ${max}`,
    ballCarryAndPass: "il pallone ha due regole nella stessa fase (conduzione e passaggio): sceglierne una",
  },

  coherence: {
    documentTooLarge: (bytes: number, max: number) =>
      `documento troppo grande: ${Math.ceil(bytes / 1024)} KB, il massimo è ${max / 1024} KB`,
    notSerializable: "il documento non si può convertire in JSON",
    duplicateId: (id: string, firstPath: string) => `id "${id}" duplicato (già usato in ${firstPath})`,
    missingTeam: (id: string) => `manca la squadra "${id}"`,
    teamNotAllowed: (kind: string) => `"team" è ammesso solo per giocatori e portieri, non per "${kind}"`,
    teamRequired: "giocatori e portieri devono avere una squadra",
    unknownTeam: (id: string) => `squadra "${id}" inesistente`,
    unknownEntity: (id: string) => `entità "${id}" inesistente`,
    notACarrier: (id: string) => `l'entità "${id}" è un pallone e non può portare né ricevere palla`,
    outOfPitch: (axis: "x" | "y", value: number, min: number, max: number) =>
      `${axis} = ${value} fuori dal campo: ammesso tra ${min} e ${max} (5 m oltre le linee)`,
    enterAndExit: (id: string) => `l'entità "${id}" entra ed esce nella stessa fase`,
    duplicateInList: (id: string) => `entità "${id}" ripetuta`,
    startAfterEnd: (start: number, end: number) => `"start" (${start}) deve essere minore di "end" (${end})`,
    passToSelf: "passatore e ricevitore devono essere entità diverse",
    receiverExits: (id: string) => `il ricevitore "${id}" esce nella stessa fase del passaggio: non permesso`,
    zonePoints: (shape: string, n: number) =>
      shape === "polygon"
        ? `una zona "polygon" richiede almeno 3 punti (trovati ${n})`
        : `una zona "${shape}" richiede esattamente 2 punti, gli angoli opposti (trovati ${n})`,
    linePoints: (n: number) => `una linea richiede almeno 2 punti (trovati ${n})`,
    connectMembers: (n: number) => `un collegamento richiede almeno 2 giocatori (trovati ${n})`,
    totalDurationTooLong: (seconds: number, max: number) =>
      `durata totale ${seconds.toFixed(1)} s: il massimo è ${max / 60} minuti (${max} s)`,
  },

  warnings: {
    firstPhaseDuration: "la prima fase non ha movimento: la sua durata viene ignorata (conta solo la pausa)",
    tooManyPlayers: (team: string, n: number, max: number) =>
      `la squadra "${team}" ha ${n} giocatori (più di ${max}): va bene per un'esercitazione`,
  },

  migrate: {
    unknownFormat: (found: unknown) =>
      `formato della lavagna non riconosciuto (schema: ${JSON.stringify(found)}): atteso "board/n"`,
    notAnObject: "la lavagna non è un oggetto JSON",
    invalidJson: "il file non contiene JSON valido",
    tooNew: (found: number, supported: number) =>
      `questa lavagna usa una versione più nuova del formato (board/${found}, questa app arriva a board/${supported}): aggiorna l'app per aprirla`,
    missingMigration: (from: number) => `manca la migrazione da board/${from} a board/${from + 1}`,
  },

  trainmind: {
    notASchema: "lo schema di TrainMind non è un oggetto",
    defaultTitle: "Esercizio",
  },

  spaces: {
    rondo41: { name: "Rondo 4c1", detail: "10×10 m" },
    rondo52: { name: "Rondo 5c2", detail: "12×12 m" },
    possession: { name: "Possesso 4c4 + 3 jolly", detail: "30×25 m" },
    possessionWide: { name: "Possesso 6c6 + 2 jolly", detail: "40×30 m" },
    smallGoals: { name: "Partita a tema 5c5 a porticine", detail: "40×30 m" },
    goalkeepers: { name: "Partita a tema 6c6 con portieri", detail: "60×40 m" },
  },

  validation: {
    summary: (n: number) => (n === 1 ? "la lavagna non è valida: 1 errore" : `la lavagna non è valida: ${n} errori`),
  },
} as const;
