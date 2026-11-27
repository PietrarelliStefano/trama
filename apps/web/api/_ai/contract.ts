/**
 * Contract between the app and the AI function of Trama Train (`/api/ai`): what the app sends (an anonymous
 * picture of the week: numbers, MD days, principles and exercise names, never player names or wellness),
 * the JSON schemas of the answers, the prompts, and the check that refuses any request carrying a player's
 * name (docs/TRAIN_STAGIONE_E_GIOCATORI.md §8, CLAUDE.md «mai nomi verso l'AI»). Pure: used by the
 * function on Vercel and by the app; no dependency.
 */

export type AiKind = "week" | "session" | "chat" | "review" | "exercise" | "drawing" | "adapt" | "board" | "today";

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
  /**
   * The week after: what is already planned there, the target of `"week": "next"` changes and of the week
   * proposal; `plan` is its tactical plan (idea, systems, goal, goalkeeping coach), which guides the proposal.
   */
  nextWeek?: AiContext["week"] & { plan?: AiWeekPlan | null };
  /** The coach's choices for the week proposal (TrainMind's «Progetta il microciclo»). */
  design?: AiWeekDesign | null;
}

/** What the coach sets before the AI designs the week: which sessions, how many players each day, free idea. */
export interface AiWeekDesign {
  /** Days to design (0 = Monday); the other trainings of the week stay as they are. */
  days: number[];
  /** Players expected each designed day: field players and goalkeepers. */
  expected: { day: number; field: number; goalkeepers: number }[];
  /** TrainMind's «Idea libera»: the fixed rules are only a reference this time, the coach's request comes first. */
  free: boolean;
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
  /** The team's usual week (Train › Metodo): length of a session in minutes. */
  sessionMinutes?: number;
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
  /** Tactical goal of the week in one sentence (TrainMind's «obiettivo»): fills the week's goal when empty. */
  goal?: string;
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
  required: ["observations", "principles", "goal", "days"],
  properties: {
    observations: { type: "array", items: { type: "string" } },
    principles: { type: "array", items: { type: "string" } },
    goal: { type: "string", description: "obiettivo tattico della settimana in una frase" },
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

const numberType = { type: "number" } as const;
const idOrNull = { anyOf: [{ type: "string" }, { type: "null" }] } as const;

/** «Lavagna da testo» (Trama Board): entities, then phase by phase positions in metres, the ball and arrows. */
export const BOARD_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "pitch", "entities", "phases"],
  properties: {
    title: { type: "string" },
    pitch: { type: "string", enum: ["full", "half"] },
    entities: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "kind", "team", "label"],
        properties: {
          id: { type: "string" },
          kind: { type: "string", enum: ["player", "goalkeeper", "ball", "cone"] },
          team: { anyOf: [{ type: "string", enum: ["A", "B"] }, { type: "null" }] },
          label: { type: "string", description: "numero o sigla del ruolo, al massimo 3 caratteri" },
        },
      },
    },
    phases: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["caption", "positions", "ball", "arrows"],
        properties: {
          caption: { type: "string" },
          positions: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["id", "x", "y"],
              properties: { id: { type: "string" }, x: numberType, y: numberType },
            },
          },
          ball: {
            type: "object",
            additionalProperties: false,
            required: ["owner", "passTo"],
            properties: { owner: idOrNull, passTo: idOrNull },
          },
          arrows: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["style", "from", "fromX", "fromY", "to", "toX", "toY"],
              properties: {
                style: { type: "string", enum: ["pass", "run", "dribble", "press"] },
                from: idOrNull,
                fromX: numberType,
                fromY: numberType,
                to: idOrNull,
                toX: numberType,
                toY: numberType,
              },
            },
          },
        },
      },
    },
  },
} as const;

/** The board draft read from the model's JSON (the app makes and validates the board); null if it is not one. */
export function readBoardDraft(
  raw: unknown,
): { title: string; pitch: string; entities: unknown[]; phases: unknown[] } | null {
  const d = raw as { title?: unknown; pitch?: unknown; entities?: unknown; phases?: unknown } | null;
  if (!d || !Array.isArray(d.entities) || !Array.isArray(d.phases) || !d.phases.length) return null;
  return {
    title: String(d.title ?? "").slice(0, 120),
    pitch: d.pitch === "half" ? "half" : "full",
    entities: d.entities.slice(0, 60),
    phases: d.phases.slice(0, 12),
  };
}

export const DRAWING_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["drawing"],
  properties: { drawing: drawingSchema },
} as const;

/** «OGGI LA SQUADRA» per phase from the match reviews (TrainMind's «Compila "oggi" dalle analisi»). */
export interface TodayDraft {
  phases: Record<"possession" | "non_possession" | "transition_pos" | "transition_neg" | "set_pieces", string>;
}

export const TODAY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["phases"],
  properties: {
    phases: {
      type: "object",
      additionalProperties: false,
      required: ["possession", "non_possession", "transition_pos", "transition_neg", "set_pieces"],
      properties: Object.fromEntries(
        ["possession", "non_possession", "transition_pos", "transition_neg", "set_pieces"].map((k) => [
          k,
          { type: "string", description: "2-3 frasi su come si comporta oggi la squadra, o stringa vuota" },
        ]),
      ),
    },
  },
} as const;

export function readTodayDraft(raw: unknown): TodayDraft | null {
  const p = (raw as { phases?: Record<string, unknown> } | null)?.phases;
  if (!p || typeof p !== "object") return null;
  const t = (k: string) => (typeof p[k] === "string" ? (p[k] as string).trim().slice(0, 1500) : "");
  return {
    phases: {
      possession: t("possession"),
      non_possession: t("non_possession"),
      transition_pos: t("transition_pos"),
      transition_neg: t("transition_neg"),
      set_pieces: t("set_pieces"),
    },
  };
}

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

/**
 * The assistant as a member of the staff (22/11, TrainMind's «```trainmind» block): when a change is agreed it
 * closes its answer with the actions in a ```trama block; the app shows them and applies them only when the
 * coach says so.
 */
export const STAFF_ACTIONS_TAG = "```trama";
const STAFF_ACTIONS = `MODIFICARE LE SEDUTE: se l'allenatore chiede di creare, cambiare, spostare o togliere sedute o esercizi della settimana che ricevi (o se nella discussione concordate una modifica), rispondi normalmente spiegando cosa cambi e perché, poi chiudi il messaggio con UN blocco di codice che inizia con ${STAFF_ACTIONS_TAG} e contiene solo JSON:
{"actions":[
 {"type":"new_session","day":1,"title":"","focus":"","minutes":90,"plannedRpe":6,"exercises":[ESERCIZIO]},
 {"type":"edit_session","day":2,"title":"","focus":"","minutes":90,"plannedRpe":6},
 {"type":"move_session","day":2,"to":3},
 {"type":"remove_session","day":4},
 {"type":"replace_exercise","day":2,"index":1,"exercise":ESERCIZIO},
 {"type":"add_exercise","day":2,"position":2,"exercise":ESERCIZIO},
 {"type":"remove_exercise","day":2,"index":3},
 {"type":"week_goal","text":""},
 {"type":"match_idea","text":""}
]}
ESERCIZIO = {"libraryId":null,"name":"","phase":"attivazione|iniziale|centrale|finale|condizionale","minutes":15,"space":"","players":"numeri esatti con totale","description":"","coaching":"","principle":"","constraints":"","setup":"","conditional":"","system":"","steps":[],"drawing":null}
"day" è 0=lunedì … 6=domenica della settimana che ricevi (week.events); per cambiare la settimana successiva (nextWeek, quella da impostare dopo la partita) aggiungi a ogni azione "week":"next", e i giorni MD sono quelli di nextWeek.md; "index" e "position" contano da 0 nell'elenco "exercises" di quella seduta. In edit_session metti solo i campi che cambiano. new_session su un giorno che ha già una seduta la sostituisce; nel giorno della partita non si crea nulla. Preferisci gli esercizi della libreria (libraryId con il loro id); per un esercizio nuovo libraryId null e, se puoi, "drawing" con le regole del disegno, altrimenti null.
Usa solo le azioni necessarie. Non mettere il blocco se state solo discutendo senza una modifica concordata: l'allenatore vede le modifiche e decide se applicarle.`;

/** Which week an action changes: the one in `week` (default) or the one after (`nextWeek`). */
export type StaffWeek = "this" | "next";

export type StaffAction = { week?: StaffWeek } & (
  | {
      type: "new_session";
      day: number;
      title: string;
      focus: string;
      minutes: number;
      plannedRpe: number;
      exercises: AiDraftExercise[];
    }
  | { type: "edit_session"; day: number; title?: string; focus?: string; minutes?: number; plannedRpe?: number }
  | { type: "move_session"; day: number; to: number }
  | { type: "remove_session"; day: number }
  | { type: "replace_exercise"; day: number; index: number; exercise: AiDraftExercise }
  | { type: "add_exercise"; day: number; position: number | null; exercise: AiDraftExercise }
  | { type: "remove_exercise"; day: number; index: number }
  | { type: "week_goal"; text: string }
  | { type: "match_idea"; text: string }
);

const isDay = (d: unknown): d is number => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6;
const isIndex = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < 40;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: unknown, lo: number, hi: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : undefined;

/** An exercise written by the assistant, with every field (missing ones empty). */
function staffExercise(raw: unknown): AiDraftExercise | null {
  const e = raw as Partial<AiDraftExercise> | null;
  if (!e || typeof e.name !== "string" || !e.name.trim()) return null;
  return cleanExercise({
    libraryId: typeof e.libraryId === "string" && e.libraryId ? e.libraryId : null,
    drawing: e.drawing ?? null,
    name: e.name.trim().slice(0, 120),
    phase: e.phase as AiDraftExercise["phase"],
    minutes: Number(e.minutes) || 10,
    space: text(e.space, 120),
    players: text(e.players, 120),
    description: text(e.description, 2000),
    coaching: text(e.coaching, 1500),
    principle: text(e.principle, 200),
    constraints: text(e.constraints, 1500),
    setup: text(e.setup, 1500),
    conditional: text(e.conditional, 1000),
    system: text(e.system, 60),
    steps: Array.isArray(e.steps) ? e.steps : [],
  });
}

/** One action of the block, checked and kept in range; null when it cannot be done as written. */
function staffAction(raw: unknown): StaffAction | null {
  const one = staffActionOf(raw);
  return one && (raw as { week?: unknown }).week === "next" ? { ...one, week: "next" } : one;
}

function staffActionOf(raw: unknown): StaffAction | null {
  const a = raw as Record<string, unknown> | null;
  if (!a || typeof a.type !== "string") return null;
  switch (a.type) {
    case "week_goal":
    case "match_idea":
      return text(a.text, 1500) ? { type: a.type, text: text(a.text, 1500) } : null;
    case "move_session":
      return isDay(a.day) && isDay(a.to) && a.day !== a.to ? { type: a.type, day: a.day, to: a.to } : null;
    case "remove_session":
      return isDay(a.day) ? { type: a.type, day: a.day } : null;
    case "remove_exercise":
      return isDay(a.day) && isIndex(a.index) ? { type: a.type, day: a.day, index: a.index } : null;
    case "replace_exercise": {
      const exercise = staffExercise(a.exercise);
      return isDay(a.day) && isIndex(a.index) && exercise
        ? { type: a.type, day: a.day, index: a.index, exercise }
        : null;
    }
    case "add_exercise": {
      const exercise = staffExercise(a.exercise);
      return isDay(a.day) && exercise
        ? { type: a.type, day: a.day, position: isIndex(a.position) ? a.position : null, exercise }
        : null;
    }
    case "edit_session": {
      if (!isDay(a.day)) return null;
      const out: StaffAction = { type: "edit_session", day: a.day };
      if (text(a.title, 200)) out.title = text(a.title, 200);
      if (text(a.focus, 500)) out.focus = text(a.focus, 500);
      const minutes = num(a.minutes, 10, 240);
      const rpe = num(a.plannedRpe, 1, 10);
      if (minutes !== undefined) out.minutes = minutes;
      if (rpe !== undefined) out.plannedRpe = rpe;
      return Object.keys(out).length > 2 ? out : null;
    }
    case "new_session": {
      if (!isDay(a.day)) return null;
      const exercises = (Array.isArray(a.exercises) ? a.exercises : []).map(staffExercise).filter((e) => !!e);
      return {
        type: "new_session",
        day: a.day,
        title: text(a.title, 200) || "Seduta",
        focus: text(a.focus, 500),
        minutes: num(a.minutes, 10, 240) ?? (exercises.reduce((t, e) => t + e.minutes, 0) || 90),
        plannedRpe: num(a.plannedRpe, 1, 10) ?? 5,
        exercises: exercises.slice(0, 12),
      };
    }
    default:
      return null;
  }
}

/** The actions closing an answer of the assistant (empty without a complete, valid block). */
export function readStaffActions(answer: string): StaffAction[] {
  const at = answer.indexOf(STAFF_ACTIONS_TAG);
  if (at < 0) return [];
  const rest = answer.slice(at + STAFF_ACTIONS_TAG.length);
  const end = rest.indexOf("```");
  if (end < 0) return [];
  try {
    const parsed = JSON.parse(rest.slice(0, end).trim()) as { actions?: unknown };
    return (Array.isArray(parsed.actions) ? parsed.actions : [])
      .map(staffAction)
      .filter((x): x is StaffAction => !!x)
      .slice(0, 20);
  } catch {
    return [];
  }
}

/** What the coach reads of an answer: the text before the block of actions (also while it is arriving). */
export function staffText(answer: string): string {
  const at = answer.indexOf(STAFF_ACTIONS_TAG);
  return (at < 0 ? answer : answer.slice(0, at)).trim();
}

export const SYSTEM: Record<AiKind, string> = {
  today: `Sei il match analyst di una squadra di calcio. Dalle analisi delle partite scritte dall'allenatore (e dai conteggi dell'analisi video, se ci sono) descrivi in modo concreto e sintetico, in 2-3 frasi per fase, come si comporta OGGI la squadra in ogni fase di gioco, confrontandolo con il modello voluto. Non inventare: se le analisi non dicono nulla su una fase, rispondi con stringa vuota. Scrivi in italiano, senza nomi di giocatori.`,
  week: `${METHOD}
Proponi la settimana successiva: per ogni giorno di allenamento il tipo di seduta (giorno MD), obiettivo, RPE previsto, minuti ed esercizi.
Ciò che è già in programma nella settimana da proporre è in "nextWeek" (partita e giorni MD compresi): usa i suoi giorni MD; le sedute che proponi prendono il posto di quelle già presenti negli stessi giorni.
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
  board: `Sei l'assistente di Trama Board, la lavagna tattica animata di Trama. L'allenatore descrive a parole una situazione di gioco; tu la trasformi in una lavagna animata.
Campo in metri, origine in alto a sinistra, x lungo il lato lungo: "full" = campo intero 105×68, "half" = metà campo 52,5×68 con la porta attaccata sul lato destro (x = 52,5). La squadra A (quella dell'allenatore) attacca verso destra; B è l'avversario.
Entità: i giocatori che servono a spiegare la situazione (di solito 4–11 per squadra, non tutti e 22 se non servono), un solo pallone, coni solo se richiesti. "id" brevi e unici (es. "a6", "b9", "palla"), "label" il numero di maglia o la sigla del ruolo (al massimo 3 caratteri).
Fasi: da 2 a 6, ognuna un momento della sequenza con una "caption" breve in italiano. In ogni fase metti in "positions" chi si muove (chi non compare resta dov'era; nella prima fase mettili tutti). "ball": chi ha il pallone ("owner") e, se nella fase lo passa, a chi ("passTo"), altrimenti null. "arrows": al massimo 3 per fase per il movimento chiave (pass, run, dribble, press), con "from"/"to" id di un'entità oppure null e le coordinate in fromX/fromY/toX/toY.
Posizioni realistiche per un modulo di calcio a 11, distanze credibili tra i reparti. Non usare nomi di persone. Scrivi in italiano.`,
  review: `${METHOD}
La partita è finita: leggi il feedback del mister e indica cosa allenare la settimana prossima.
Collega le priorità al modello di gioco (VOGLIO/OGGI) e alle fasi con voto più basso; tieni conto dei minuti giocati per il carico dei primi giorni.
Rispondi con una sintesi di 2-3 frasi, 3 priorità concrete e allenabili in ordine, l'obiettivo tattico della prossima settimana in una frase, un'indicazione sul carico dei primi giorni e 3-5 righe di indicazioni per progettare la settimana. Non usare nomi di giocatori.`,
  chat: `${METHOD}
Lavori come un membro dello staff: rispondi alle domande dell'allenatore sulla sua settimana, sui carichi, sui principi e sugli esercizi, usando i dati della squadra che ricevi. Se proponi esercizi, descrivili in modo che si possano fare in campo (spazio, giocatori, regole, punti di coaching).
Quando si imposta la settimana parti dal feedback dell'ultima partita (SETTIMANA PRECEDENTE e PARTITA DI QUESTA SETTIMANA), da ciò che emerge dall'analisi video (matchSeen) e da ciò che racconta l'allenatore, poi carichi e prontezza: di' in due righe cosa ne ricavi e cosa proponi.
${STAFF_ACTIONS}`,
};

/** The request to the model: the anonymous picture of the team, then what the coach asks. */
export function userPrompt(kind: AiKind, context: AiContext, request: string): string {
  const ask =
    kind === "week"
      ? `Proponi la settimana successiva a questa.${request ? `\nRICHIESTA DEL MISTER, VINCOLANTE (rispettala in ogni seduta e in ogni esercizio, anche nei numeri, negli spazi e nelle durate che indica): ${request}` : ""}`
      : kind === "session"
        ? `Costruisci la seduta richiesta: ${request}`
        : kind === "review"
          ? "Analizza la partita e indica cosa allenare la settimana prossima."
          : kind === "today"
            ? `Compila «oggi la squadra» per fase da queste analisi delle partite:\n${request}`
            : kind === "board"
              ? `Situazione da disegnare: ${request}`
              : kind === "exercise"
                ? `Esercizio richiesto: ${request}`
                : kind === "drawing"
                  ? `Esercizio da disegnare: ${request}`
                  : kind === "adapt"
                    ? `Seduta da adattare: ${request}`
                    : request;
  return `Dati della squadra (anonimi):\n${JSON.stringify(dataOf(context))}\n\n${ask}`;
}

/** Messages of the assistant the function reads: the last 30, each cut at 8,000 characters (the app sends only these). */
export const MAX_MESSAGES = 30;
export const MAX_MESSAGE_CHARS = 8000;
export function lastMessages<T extends { content: string }>(list: readonly T[]): T[] {
  return list.slice(-MAX_MESSAGES).map((m) => ({ ...m, content: m.content.slice(0, MAX_MESSAGE_CHARS) }));
}

/** The numbers of the context, without the method and the week's texts (those go in `methodPrompt`). */
export function dataOf(context: AiContext): Omit<AiContext, "method" | "plan" | "review" | "previousWeek" | "design"> {
  const { method: _m, plan: _p, review: _r, previousWeek: _w, design: _d, ...rest } = context;
  if (!rest.nextWeek) return rest;
  const { plan: _np, ...nextWeek } = rest.nextWeek;
  return { ...rest, nextWeek };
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
    goal: typeof d.goal === "string" ? d.goal.trim().slice(0, 300) : "",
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
