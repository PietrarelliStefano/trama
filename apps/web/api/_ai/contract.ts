/**
 * Contract between the app and the AI function of Trama Train (`/api/ai`): what the app sends (an anonymous
 * picture of the week: numbers, MD days, principles and exercise names, never player names or wellness),
 * the JSON schemas of the answers, the prompts, and the check that refuses any request carrying a player's
 * name (docs/TRAIN_STAGIONE_E_GIOCATORI.md §8, CLAUDE.md «mai nomi verso l'AI»). Pure: used by the
 * function on Vercel and by the app; no dependency.
 */

export type AiKind = "week" | "session" | "chat" | "review" | "exercise" | "drawing" | "adapt";

/** Kinds that plan training (the method's rules apply). */
export const PLANNING_KINDS: readonly AiKind[] = ["week", "session", "chat", "exercise", "adapt"];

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
  /** Players available today: field players and goalkeepers, and how many of them train with a limit. */
  available?: { field: number; goalkeepers: number; limited?: number };
  /** Seen in the last analysed matches (Trama Match), worst first: clips per 90 minutes, by principle name. */
  matchSeen?: { principle: string; neg90: number; pos90: number; toTrain: boolean }[];
  /** The league table: position and points of the team, and the table as text (team names, no people). */
  standings?: { updated: string; position: number | null; points: number | null; table: string } | null;
  /** The team's method (Train › Metodo), free texts already cleaned of players' names by the app. */
  method?: AiMethod | null;
  /** This week's tactical plan. */
  plan?: AiWeekPlan | null;
  /** This week's post-match review (for the analysis), and last week's plan and review (for the next week). */
  review?: AiReview | null;
  previousWeek?: { goal: string; idea: string; review: AiReview | null } | null;
}

/** Same shape as `TrainProfile` of `@trama/method` (kept here: the function has no dependency). */
export interface AiMethod {
  level: string;
  systems: { name: string; use: string; stage: "introduction" | "building" | "consolidated" }[];
  gameModel: string;
  sessionStructure: string;
  dayStyles: Partial<Record<string, string>>;
  phases: Partial<Record<string, { want: string; today: string; priority: "high" | "medium" | "low" }>>;
  spaces: Record<string, [number, number]>;
  fitnessCoach: boolean;
  goalkeeperCoach: "never" | "sometimes" | "always";
  goalkeeperDays: number[];
  coachAlone: boolean;
  activation: number;
  finalGame: number;
  facilities: string;
  referenceCoach: string;
  referencePrinciples: string;
  notes: string;
  rules: Record<string, boolean>;
}

export interface AiWeekPlan {
  matchSystem: string;
  opponentSystem: string;
  idea: string;
  goal: string;
  groupState: string;
  groupGoal: string;
  goalkeeperDays: number[] | null;
  notes: string;
}

export interface AiReview {
  goalsFor: number | null;
  goalsAgainst: number | null;
  rpe: number | null;
  groupState: string;
  idea: "yes" | "partly" | "no" | null;
  ideaNote: string;
  phases: Partial<Record<string, { vote: number | null; note: string }>>;
  worked: string;
  failed: string;
  goals: string;
  notes: string;
  /** Minutes in the match as counts (heavy = 75' or more, little = under 45'), never names. */
  minutes?: { heavy: number; little: number; none: number } | null;
  ai?: ReviewAnalysis | null;
}

/** What the AI says after the match (TrainMind's `feedback.ai`). */
export interface ReviewAnalysis {
  summary: string;
  priorities: string[];
  goal: string;
  load: string;
  guidance: string;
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
  /** Rules used and expected effect on the pitch. */
  constraints: string;
  /** How to set up the pitch, balls, where the coach stands, how to move to the next exercise. */
  setup: string;
  /** Physical goal and parameters, when there is one. */
  conditional: string;
  /** System the exercise is played with, or «entrambi». */
  system: string;
  /** Progression steps (2–3) for progressive exercises, otherwise empty. */
  steps: { title: string; players: string; description: string }[];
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

const DRAWING_ELEMENTS = [
  "A",
  "B",
  "J",
  "P",
  "palla",
  "cono",
  "porta",
  "porticina",
  "corsa",
  "passaggio",
  "conduzione",
];

/** The drawing in TrainMind's schema (strict: every key required, nulls where not used). */
export const drawingSchema = {
  type: "object",
  additionalProperties: false,
  required: ["campo", "w", "h", "el"],
  properties: {
    campo: { type: "string", enum: ["intero", "meta", "area", "rett"] },
    w: { type: "number", description: "larghezza dello spazio in metri (lato lungo)" },
    h: { type: "number", description: "altezza dello spazio in metri" },
    el: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["k", "x", "y", "x2", "y2"],
        properties: {
          k: { type: "string", enum: DRAWING_ELEMENTS },
          x: { type: "number" },
          y: { type: "number" },
          x2: { anyOf: [{ type: "number" }, { type: "null" }] },
          y2: { anyOf: [{ type: "number" }, { type: "null" }] },
        },
      },
    },
  },
} as const;

const exerciseSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "libraryId",
    "drawing",
    "name",
    "phase",
    "minutes",
    "space",
    "players",
    "description",
    "coaching",
    "principle",
    "constraints",
    "setup",
    "conditional",
    "system",
    "steps",
  ],
  properties: {
    libraryId: {
      anyOf: [{ type: "string" }, { type: "null" }],
      description: "id dalla libreria, o null per un esercizio nuovo",
    },
    drawing: {
      anyOf: [drawingSchema, { type: "null" }],
      description: "schema dell'esercizio nuovo; null per quelli della libreria",
    },
    name: { type: "string" },
    phase: { type: "string", enum: [...PHASES] },
    minutes: { type: "integer" },
    space: { type: "string" },
    players: { type: "string" },
    description: { type: "string" },
    coaching: { type: "string" },
    principle: { type: "string" },
    constraints: { type: "string", description: "vincoli usati e effetto atteso in campo" },
    setup: {
      type: "string",
      description: "organizzazione: campo, palloni, posizione dell'allenatore, passaggio al successivo",
    },
    conditional: { type: "string", description: "obiettivo fisico e parametri, o stringa vuota" },
    system: { type: "string", description: "sistema dell'esercizio, «entrambi» o stringa vuota" },
    steps: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "players", "description"],
        properties: { title: { type: "string" }, players: { type: "string" }, description: { type: "string" } },
      },
    },
  },
} as const;

/**
 * Exercises of a whole week: everything but the drawing. Drawing every new exercise of four or five sessions made the
 * answer thousands of tokens long (minutes of waiting, 22/11); the drawing is asked later, one exercise at a time.
 */
const weekExerciseSchema = {
  ...exerciseSchema,
  required: exerciseSchema.required.filter((k) => k !== "drawing"),
  properties: Object.fromEntries(Object.entries(exerciseSchema.properties).filter(([k]) => k !== "drawing")),
};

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
          exercises: { type: "array", items: weekExerciseSchema },
        },
      },
    },
  },
} as const;

export const EXERCISE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["exercise"],
  properties: { exercise: exerciseSchema },
} as const;

export const DRAWING_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["drawing"],
  properties: { drawing: drawingSchema },
} as const;

export const REVIEW_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "priorities", "goal", "load", "guidance"],
  properties: {
    summary: { type: "string", description: "2-3 frasi su com'è andata" },
    priorities: {
      type: "array",
      items: { type: "string" },
      description: "3 priorità concrete e allenabili, in ordine",
    },
    goal: { type: "string", description: "obiettivo tattico della prossima settimana in una frase" },
    load: { type: "string", description: "indicazione sul carico dei primi giorni" },
    guidance: { type: "string", description: "3-5 righe di indicazioni per progettare la settimana" },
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

export { methodPrompt, reviewText } from "./method.js";

export const SYSTEM: Record<AiKind, string> = {
  week: `${METHOD}
Proponi la settimana successiva: per ogni giorno di allenamento il tipo di seduta (giorno MD), obiettivo, RPE previsto, minuti ed esercizi.
Preferisci gli esercizi della libreria (usa il loro id in libraryId); crea esercizi nuovi solo se mancano, con libraryId null.
Le osservazioni (da 3 a 5) spiegano le scelte partendo da carichi, prontezza, copertura dei principi e partita.
Non disegnare gli esercizi (il disegno si chiede dopo, esercizio per esercizio) e scrivi i campi di testo in modo breve: una o due frasi ciascuno.`,
  session: `${METHOD}
Costruisci una seduta per il giorno indicato: attivazione, esercizi centrali coerenti con il giorno MD e con i principi del ciclo, partita finale.
Preferisci gli esercizi della libreria (usa il loro id in libraryId); crea esercizi nuovi solo se mancano. I minuti devono sommare la durata richiesta.
${DRAWING}`,
  exercise: `${METHOD}
Progetta UN esercizio per la seduta indicata dall'allenatore: nuovo (libraryId null, con il disegno) oppure dalla libreria se uno va bene così com'è.
Se deve sostituirne uno, tieni durata, fase e spazio nella seduta e cambia ciò che l'allenatore chiede; rispetta numeri, giorno MD e principio.
${DRAWING}`,
  drawing: `Sei l'assistente di Trama Train. Disegna lo schema dell'esercizio che ricevi, fedele a spazio, giocatori e descrizione.
${DRAWING.replace(/^Per ogni esercizio nuovo[^\n]*\n/, "")}`,
  adapt: `${METHOD}
Adatta la seduta che ricevi ai giocatori presenti oggi: tieni obiettivo, giorno MD, ordine e durate, cambia numeri, squadre, jolly, rotazioni e spazi (con lo spazio per giocatore indicato) perché tutti abbiano un compito. Cambia un esercizio solo se con quei numeri non si può fare.
Per ogni esercizio restituisci tutti i campi; libraryId null e disegno aggiornato ai nuovi numeri.
${DRAWING}`,
  review: `${METHOD}
La partita è finita: leggi il feedback del mister e indica cosa allenare la settimana prossima.
Collega le priorità al modello di gioco (VOGLIO/OGGI) e alle fasi con voto più basso; tieni conto dei minuti giocati per il carico dei primi giorni.
Rispondi con una sintesi di 2-3 frasi, 3 priorità concrete e allenabili in ordine, l'obiettivo tattico della prossima settimana in una frase, un'indicazione sul carico dei primi giorni e 3-5 righe di indicazioni per progettare la settimana. Non usare nomi di giocatori.`,
  chat: `${METHOD}
Rispondi alle domande dell'allenatore sulla sua settimana, sui carichi, sui principi e sugli esercizi, usando i dati della squadra che ricevi. Se proponi esercizi, descrivili in modo che si possano fare in campo (spazio, giocatori, regole, punti di coaching).`,
};

/** The request to the model: the anonymous picture of the team, then what the coach asks. */
export function userPrompt(kind: AiKind, context: AiContext, request: string): string {
  const ask =
    kind === "week"
      ? `Proponi la settimana successiva a questa.${request ? `\nIndicazioni concordate con l'assistente (seguile): ${request}` : ""}`
      : kind === "session"
        ? `Costruisci la seduta richiesta: ${request}`
        : kind === "review"
          ? "Analizza la partita e indica cosa allenare la settimana prossima."
          : kind === "exercise"
            ? `Esercizio richiesto: ${request}`
            : kind === "drawing"
              ? `Esercizio da disegnare: ${request}`
              : kind === "adapt"
                ? `Seduta da adattare: ${request}`
                : request;
  return `Dati della squadra (anonimi):\n${JSON.stringify(dataOf(context))}\n\n${ask}`;
}

/** The numbers of the context, without the method and the week's texts (those go in `methodPrompt`). */
export function dataOf(context: AiContext): Omit<AiContext, "method" | "plan" | "review" | "previousWeek"> {
  const { method: _m, plan: _p, review: _r, previousWeek: _w, ...rest } = context;
  return rest;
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

export function readExerciseDraft(raw: unknown): { exercise: AiDraftExercise } | null {
  const d = raw as { exercise?: AiDraftExercise } | null;
  return d?.exercise && typeof d.exercise.name === "string" ? { exercise: cleanExercise(d.exercise) } : null;
}

export function readDrawing(raw: unknown): { drawing: AiDrawing } | null {
  const d = (raw as { drawing?: AiDrawing } | null)?.drawing;
  if (!d || !Array.isArray(d.el) || !d.el.length) return null;
  return { drawing: { campo: d.campo, w: Number(d.w) || 0, h: Number(d.h) || 0, el: d.el.slice(0, 60) } };
}

export function readReviewAnalysis(raw: unknown): ReviewAnalysis | null {
  const d = raw as Partial<ReviewAnalysis> | null;
  if (!d || typeof d.summary !== "string") return null;
  return {
    summary: d.summary.slice(0, 2000),
    priorities: (Array.isArray(d.priorities) ? d.priorities : []).map(String).slice(0, 5),
    goal: String(d.goal ?? "").slice(0, 500),
    load: String(d.load ?? "").slice(0, 1500),
    guidance: String(d.guidance ?? "").slice(0, 3000),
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
    constraints: String(e.constraints ?? ""),
    setup: String(e.setup ?? ""),
    conditional: String(e.conditional ?? ""),
    system: String(e.system ?? ""),
    steps: (Array.isArray(e.steps) ? e.steps : []).slice(0, 4).map((s) => ({
      title: String(s?.title ?? ""),
      players: String(s?.players ?? ""),
      description: String(s?.description ?? ""),
    })),
    phase: (PHASES as readonly string[]).includes(e.phase) ? e.phase : "centrale",
    minutes: Math.min(120, Math.max(1, Math.round(Number(e.minutes) || 10))),
  };
}
