/**
 * Contract between the app and the AI function of Trama Train (`/api/ai`): what the app sends (an anonymous
 * picture of the week: numbers, MD days, principles and exercise names, never player names or wellness),
 * the JSON schemas of the answers, the prompts, and the check that refuses any request carrying a player's
 * name (docs/TRAIN_STAGIONE_E_GIOCATORI.md §8, CLAUDE.md «mai nomi verso l'AI»). Pure: used by the
 * function on Vercel and by the app; no dependency.
 */

export type AiKind = "week" | "session" | "chat";

export const PHASES = ["attivazione", "iniziale", "centrale", "finale", "condizionale"] as const;

/** An exercise as the app describes it to the AI (names of exercises and principles, no people). */
export interface AiExercise {
  name: string;
  phase: string;
  minutes: number;
  principle?: string;
}

export interface AiContext {
  team: {
    category: string | null;
    season: string;
    squadSize: number;
    available: number;
    unavailable: Record<string, number>;
  };
  week: {
    monday: string;
    compressed: boolean;
    /** MD label of each day, Monday first. */
    md: (string | null)[];
    events: {
      day: number;
      kind: "training" | "match" | "other";
      md: string | null;
      title: string | null;
      minutes: number | null;
      plannedRpe: number | null;
      focus: string | null;
      present: number;
      meanRpe: number | null;
      exercises: AiExercise[];
      opponent?: string | null;
    }[];
  };
  loads: { plannedWeek: number; realWeek: number; previousRealWeek: number | null; monotony: number | null };
  readiness: { red: number; yellow: number; green: number; grey: number };
  cycle: { name: string; goals: string | null; principles: { name: string; weight: number }[] } | null;
  model: { phase: string; name: string }[];
  coverage: { principle: string; minutes: number; weight: number }[];
  library: { id: string; name: string; phase: string; minutes: number; principles: string[]; md: string[] }[];
}

/** Drawing of an exercise in TrainMind's schema (metres, origin top-left, x along the length), converted to a board by the app. */
export interface AiDrawing {
  campo: "intero" | "meta" | "area" | "rett";
  w: number;
  h: number;
  el: { k: string; x: number; y: number; x2: number | null; y2: number | null }[];
}

export interface AiDraftExercise {
  libraryId: string | null;
  /** Only for a new exercise (libraryId null): the drawing. */
  drawing: AiDrawing | null;
  name: string;
  phase: (typeof PHASES)[number];
  minutes: number;
  space: string;
  players: string;
  description: string;
  coaching: string;
  principle: string;
}

export interface WeekDraft {
  observations: string[];
  principles: string[];
  days: {
    day: number;
    md: string;
    title: string;
    focus: string;
    plannedRpe: number;
    minutes: number;
    exercises: AiDraftExercise[];
  }[];
}

export interface SessionDraft {
  focus: string;
  exercises: AiDraftExercise[];
}

const exerciseSchema = {
  type: "object",
  additionalProperties: false,
  required: ["libraryId", "name", "phase", "minutes", "space", "players", "description", "coaching", "principle"],
  properties: {
    libraryId: {
      anyOf: [{ type: "string" }, { type: "null" }],
      description: "id dalla libreria, o null per un esercizio nuovo",
    },
    name: { type: "string" },
    phase: { type: "string", enum: [...PHASES] },
    minutes: { type: "integer" },
    space: { type: "string" },
    players: { type: "string" },
    description: { type: "string" },
    coaching: { type: "string" },
    principle: { type: "string" },
  },
} as const;

export const WEEK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["observations", "principles", "days"],
  properties: {
    observations: { type: "array", items: { type: "string" } },
    principles: { type: "array", items: { type: "string" } },
    days: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["day", "md", "title", "focus", "plannedRpe", "minutes", "exercises"],
        properties: {
          day: { type: "integer", description: "0 = lunedì … 6 = domenica" },
          md: { type: "string" },
          title: { type: "string" },
          focus: { type: "string" },
          plannedRpe: { type: "integer" },
          minutes: { type: "integer" },
          exercises: { type: "array", items: exerciseSchema },
        },
      },
    },
  },
} as const;

export const SESSION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["focus", "exercises"],
  properties: { focus: { type: "string" }, exercises: { type: "array", items: exerciseSchema } },
} as const;

const METHOD = `Sei l'assistente di Trama Train, un'app per allenatori di calcio dilettanti e giovanili.
Lavori con il metodo della squadra: morfociclo con giorni MD (MD+1 recupero, MD+2 ripresa e tensione, MD-3 durata, MD-2 velocità, MD-1 attivazione, MD partita), carico come RPE × minuti (UA), monotonia e strain di Foster, cicli di qualche settimana con principi di gioco in evidenza.
Nelle settimane compresse (due partite a meno di 5 giorni) niente giorni di carico alto: MD+1 recupero, MD-1 attivazione.
Ricevi solo dati anonimi: numeri, giorni MD, principi ed esercizi. Non chiedere e non usare nomi di giocatori; per riferirti a qualcuno usa il numero o il ruolo.
Non dai indicazioni mediche: prontezza e carichi sono segnali per l'allenatore, non diagnosi.
Scrivi in italiano, in modo concreto e breve, come un collega esperto.`;

const DRAWING = `Per ogni esercizio nuovo (libraryId null) disegna lo schema in "drawing"; per quelli della libreria metti null.
Regole del disegno: misure in metri, origine in alto a sinistra, x lungo il lato lungo. "campo": "intero" (105×68), "meta" (52,5×68), "area" (36×44) oppure "rett" con w e h dello spazio dell'esercizio (es. 30×20).
Elementi "el": "A" e "B" i giocatori delle due squadre (rossi e blu), "J" i jolly, "P" i portieri, "palla", "cono" (delimita lo spazio, di solito ai quattro angoli), "porta" e "porticina" sui lati corti; x2 e y2 null.
Frecce: "corsa", "passaggio", "conduzione" da (x, y) a (x2, y2), al massimo 3-4 per spiegare il movimento chiave.
Metti tutti i giocatori indicati in "players" (es. 4c4+3 = 4 A, 4 B, 3 J) in posizioni realistiche dentro lo spazio, e una palla.`;

export const SYSTEM: Record<AiKind, string> = {
  week: `${METHOD}
Proponi la settimana successiva: per ogni giorno di allenamento il tipo di seduta (giorno MD), obiettivo, RPE previsto, minuti ed esercizi.
Preferisci gli esercizi della libreria (usa il loro id in libraryId); crea esercizi nuovi solo se mancano, con libraryId null e descrizione completa.
Le osservazioni (da 3 a 5) spiegano le scelte partendo da carichi, prontezza, copertura dei principi e partita.
${DRAWING}`,
  session: `${METHOD}
Costruisci una seduta per il giorno indicato: attivazione, esercizi centrali coerenti con il giorno MD e con i principi del ciclo, partita finale.
Preferisci gli esercizi della libreria (usa il loro id in libraryId); crea esercizi nuovi solo se mancano. I minuti devono sommare la durata richiesta.
${DRAWING}`,
  chat: `${METHOD}
Rispondi alle domande dell'allenatore sulla sua settimana, sui carichi, sui principi e sugli esercizi, usando i dati della squadra che ricevi. Se proponi esercizi, descrivili in modo che si possano fare in campo (spazio, giocatori, regole, punti di coaching).`,
};

/** The request to the model: the anonymous picture of the team, then what the coach asks. */
export function userPrompt(kind: AiKind, context: AiContext, request: string): string {
  const ask =
    kind === "week"
      ? "Proponi la settimana successiva a questa."
      : kind === "session"
        ? `Costruisci la seduta richiesta: ${request}`
        : request;
  return `Dati della squadra (anonimi):\n${JSON.stringify(context)}\n\n${ask}`;
}

const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * Names of players found in a text (whole words, accents and case ignored; names shorter than 3 letters are
 * skipped, they match too much). The function refuses a request where this is not empty.
 */
export function findNames(text: string, names: readonly string[]): string[] {
  const t = ` ${norm(text).replace(/[^a-z0-9]+/g, " ")} `;
  return [...new Set(names.map((n) => n.trim()).filter((n) => n.length >= 3))].filter((n) =>
    t.includes(` ${norm(n).replace(/[^a-z0-9]+/g, " ")} `),
  );
}

/** A week draft read from the model's JSON, with the numbers kept in range; null if it is not one. */
export function readWeekDraft(raw: unknown): WeekDraft | null {
  const d = raw as WeekDraft | null;
  if (!d || !Array.isArray(d.days) || !Array.isArray(d.observations)) return null;
  return {
    observations: d.observations.filter((x) => typeof x === "string").slice(0, 6),
    principles: (d.principles ?? []).filter((x) => typeof x === "string").slice(0, 6),
    days: d.days
      .filter((x) => Number.isInteger(x.day) && x.day >= 0 && x.day <= 6)
      .map((x) => ({
        ...x,
        plannedRpe: Math.min(10, Math.max(1, Math.round(x.plannedRpe))),
        minutes: Math.min(240, Math.max(10, Math.round(x.minutes))),
        exercises: (x.exercises ?? []).map(cleanExercise),
      })),
  };
}

export function readSessionDraft(raw: unknown): SessionDraft | null {
  const d = raw as SessionDraft | null;
  if (!d || !Array.isArray(d.exercises)) return null;
  return { focus: String(d.focus ?? ""), exercises: d.exercises.map(cleanExercise) };
}

function cleanExercise(e: AiDraftExercise): AiDraftExercise {
  const d = e.drawing;
  return {
    ...e,
    drawing:
      !e.libraryId && d && Array.isArray(d.el)
        ? { campo: d.campo, w: Number(d.w) || 0, h: Number(d.h) || 0, el: d.el.slice(0, 60) }
        : null,
    phase: (PHASES as readonly string[]).includes(e.phase) ? e.phase : "centrale",
    minutes: Math.min(120, Math.max(1, Math.round(Number(e.minutes) || 10))),
  };
}
