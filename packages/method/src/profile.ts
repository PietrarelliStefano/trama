/**
 * The team's method (parity with TrainMind classic, `squadra.info`): what the coach tells the planner about
 * the team and how they work, the week's tactical plan and the post-match review (`settimane[]`). Pure data
 * and normalisation: the database stores the JSON, the app edits it, the AI reads it.
 */
import { GAME_PHASES, type GamePhase } from "./season";

export const SYSTEM_STAGES = ["introduction", "building", "consolidated"] as const;
export type SystemStage = (typeof SYSTEM_STAGES)[number];

export const PRIORITIES = ["high", "medium", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

/** Types of work with a range of space per player in m² (TrainMind's `APP_TYPES`, `APP_DEF`). */
export const SPACE_TYPES = ["rondo", "possession", "tension", "endurance", "speed", "game"] as const;
export type SpaceType = (typeof SPACE_TYPES)[number];
export const DEFAULT_SPACES: Record<SpaceType, [number, number]> = {
  rondo: [8, 35],
  possession: [50, 150],
  tension: [60, 120],
  endurance: [150, 250],
  speed: [200, 320],
  game: [120, 320],
};

/** The coach's switches for the AI (TrainMind's `REGOLE`), all on unless turned off. */
export const AI_RULES = [
  "system",
  "starters",
  "days",
  "space",
  "evidence",
  "conditioning",
  "activation",
  "finalGame",
] as const;
export type AiRule = (typeof AI_RULES)[number];

export interface GameSystem {
  name: string;
  /** When it is used (e.g. «base, build-up with four»). */
  use: string;
  stage: SystemStage;
}

export interface PhaseIntent {
  /** How the coach wants to play this phase («VOGLIO»). */
  want: string;
  /** What the team does today («OGGI LA SQUADRA»). */
  today: string;
  priority: Priority;
}

export interface TrainProfile {
  level: string;
  systems: GameSystem[];
  /** The coach's game model, in their own words (rules and verbal cues included). */
  gameModel: string;
  /** How a session is built (blocks and minutes). */
  sessionStructure: string;
  /** Style of each training day, by weekday 0 = Monday … 6 = Sunday. */
  dayStyles: Partial<Record<string, string>>;
  phases: Partial<Record<GamePhase, PhaseIntent>>;
  spaces: Record<SpaceType, [number, number]>;
  fitnessCoach: boolean;
  goalkeeperCoach: "never" | "sometimes" | "always";
  /** Days the goalkeeping coach is usually there (when «sometimes»), 0 = Monday. */
  goalkeeperDays: number[];
  /** Only one coach on the pitch: no separate groups that need a second one. */
  coachAlone: boolean;
  /**
   * The AI draws every new exercise of the week it proposes (one more request each, paid on the API account);
   * off by default: the drawing is then guessed from the text, at no cost.
   */
  aiDrawings: boolean;
  /** Minutes of warm-up and of final game (0 = none). */
  activation: number;
  finalGame: number;
  /**
   * The team's usual week (TrainMind's `giorni`, `orari`, `durata`): training days (0 = Monday; empty = the
   * template's), the time of each day ("HH:MM", 18:00 when missing) and the length of a session.
   */
  trainingDays: number[];
  times: Partial<Record<string, string>>;
  sessionMinutes: number;
  facilities: string;
  referenceCoach: string;
  referencePrinciples: string;
  notes: string;
  rules: Record<AiRule, boolean>;
}

export interface WeekPlan {
  matchSystem: string;
  opponentSystem: string;
  /** The tactical idea for the match: it guides every session of the week. */
  idea: string;
  /** Tactical goal of the week. */
  goal: string;
  groupState: string;
  groupGoal: string;
  /** Days the goalkeeping coach is there this week (null = as usual). */
  goalkeeperDays: number[] | null;
  notes: string;
  /**
   * Match day of this week when the calendar has no match in it (TrainMind's «Giorno partita»): 0–6, «rest» for
   * a week without a match, null = the team's usual day.
   */
  matchDay?: number | "rest" | null;
}

export const IDEA_OUTCOMES = ["yes", "partly", "no"] as const;
export type IdeaOutcome = (typeof IDEA_OUTCOMES)[number];

export interface ReviewAnalysis {
  summary: string;
  priorities: string[];
  goal: string;
  load: string;
  guidance: string;
}

export interface MatchReview {
  goalsFor: number | null;
  goalsAgainst: number | null;
  /** RPE of the match for the team, 0–10. */
  rpe: number | null;
  groupState: string;
  idea: IdeaOutcome | null;
  ideaNote: string;
  phases: Partial<Record<GamePhase, { vote: number | null; note: string }>>;
  worked: string;
  failed: string;
  goals: string;
  notes: string;
  /** ISO date of the review. */
  date: string;
  ai: ReviewAnalysis | null;
}

const LONG = 8000;
const SHORT = 300;

const text = (v: unknown, max = LONG): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const int = (v: unknown, lo: number, hi: number): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : null;
};
const num = (v: unknown, lo: number, hi: number): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null;
};
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const days = (v: unknown): number[] =>
  Array.isArray(v) ? [...new Set(v.map((d) => int(d, 0, 6)).filter((d): d is number => d !== null))].sort() : [];
const oneOf = <T extends string>(list: readonly T[], v: unknown, fallback: T): T =>
  list.includes(v as T) ? (v as T) : fallback;

/** Times by weekday, only the valid "HH:MM" ones. */
function timesOf(v: unknown): TrainProfile["times"] {
  const o = obj(v);
  const out: TrainProfile["times"] = {};
  for (let d = 0; d < 7; d++) {
    const t = o[String(d)];
    if (typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) out[String(d)] = t;
  }
  return out;
}

/** The time of a training day: the team's, or 18:00. */
export const timeOfDay = (p: Pick<TrainProfile, "times">, day: number): string => p.times[String(day)] ?? "18:00";

export const DEFAULT_PROFILE: TrainProfile = {
  level: "",
  systems: [],
  gameModel: "",
  sessionStructure: "",
  dayStyles: {},
  phases: {},
  spaces: DEFAULT_SPACES,
  fitnessCoach: false,
  goalkeeperCoach: "sometimes",
  goalkeeperDays: [],
  coachAlone: true,
  aiDrawings: false,
  activation: 10,
  finalGame: 15,
  trainingDays: [],
  times: {},
  sessionMinutes: 90,
  facilities: "",
  referenceCoach: "",
  referencePrinciples: "",
  notes: "",
  rules: Object.fromEntries(AI_RULES.map((r) => [r, true])) as Record<AiRule, boolean>,
};

/** A stored profile, completed with the defaults and kept in range (unknown keys dropped). */
export function readProfile(raw: unknown): TrainProfile {
  const p = obj(raw);
  const phasesIn = obj(p.phases);
  const phases: TrainProfile["phases"] = {};
  for (const k of GAME_PHASES) {
    const x = obj(phasesIn[k]);
    const want = text(x.want);
    const today = text(x.today);
    const priority = oneOf(PRIORITIES, x.priority, "medium");
    if (want || today || priority !== "medium") phases[k] = { want, today, priority };
  }
  const spacesIn = obj(p.spaces);
  const spaces = { ...DEFAULT_SPACES };
  for (const k of SPACE_TYPES) {
    const r = spacesIn[k];
    if (Array.isArray(r)) {
      const lo = int(r[0], 1, 2000);
      const hi = int(r[1], 1, 2000);
      if (lo !== null && hi !== null && lo <= hi) spaces[k] = [lo, hi];
    }
  }
  const stylesIn = obj(p.dayStyles);
  const dayStyles: TrainProfile["dayStyles"] = {};
  for (let d = 0; d < 7; d++) {
    const s = text(stylesIn[String(d)], 1000);
    if (s) dayStyles[String(d)] = s;
  }
  const rulesIn = obj(p.rules);
  return {
    level: text(p.level, SHORT),
    systems: (Array.isArray(p.systems) ? p.systems : [])
      .map((s) => {
        const x = obj(s);
        return { name: text(x.name, 40), use: text(x.use, SHORT), stage: oneOf(SYSTEM_STAGES, x.stage, "building") };
      })
      .filter((s) => s.name)
      .slice(0, 6),
    gameModel: text(p.gameModel, 20000),
    sessionStructure: text(p.sessionStructure, 3000),
    dayStyles,
    phases,
    spaces,
    fitnessCoach: p.fitnessCoach === true,
    goalkeeperCoach: oneOf(["never", "sometimes", "always"] as const, p.goalkeeperCoach, "sometimes"),
    goalkeeperDays: days(p.goalkeeperDays),
    coachAlone: p.coachAlone !== false,
    aiDrawings: p.aiDrawings === true,
    activation: int(p.activation, 0, 30) ?? DEFAULT_PROFILE.activation,
    finalGame: int(p.finalGame, 0, 45) ?? DEFAULT_PROFILE.finalGame,
    trainingDays: days(p.trainingDays),
    times: timesOf(p.times),
    sessionMinutes: int(p.sessionMinutes, 30, 240) ?? DEFAULT_PROFILE.sessionMinutes,
    facilities: text(p.facilities, 1000),
    referenceCoach: text(p.referenceCoach, SHORT),
    referencePrinciples: text(p.referencePrinciples, 2000),
    notes: text(p.notes, 3000),
    rules: Object.fromEntries(AI_RULES.map((r) => [r, rulesIn[r] !== false])) as Record<AiRule, boolean>,
  };
}

export const EMPTY_WEEK_PLAN: WeekPlan = {
  matchSystem: "",
  opponentSystem: "",
  idea: "",
  goal: "",
  groupState: "",
  groupGoal: "",
  goalkeeperDays: null,
  notes: "",
  matchDay: null,
};

export function readWeekPlan(raw: unknown): WeekPlan {
  const p = obj(raw);
  return {
    matchSystem: text(p.matchSystem, 40),
    opponentSystem: text(p.opponentSystem, 40),
    idea: text(p.idea, 3000),
    goal: text(p.goal, 1000),
    groupState: text(p.groupState, SHORT),
    groupGoal: text(p.groupGoal, 1000),
    goalkeeperDays: Array.isArray(p.goalkeeperDays) ? days(p.goalkeeperDays) : null,
    notes: text(p.notes, 3000),
    matchDay:
      p.matchDay === "rest"
        ? "rest"
        : typeof p.matchDay === "number" && Number.isInteger(p.matchDay) && p.matchDay >= 0 && p.matchDay <= 6
          ? p.matchDay
          : null,
  };
}

export function readReview(raw: unknown): MatchReview | null {
  if (!raw || typeof raw !== "object") return null;
  const r = obj(raw);
  const phasesIn = obj(r.phases);
  const phases: MatchReview["phases"] = {};
  for (const k of GAME_PHASES) {
    const x = obj(phasesIn[k]);
    const vote = int(x.vote, 1, 5);
    const note = text(x.note, 1000);
    if (vote !== null || note) phases[k] = { vote, note };
  }
  const a = obj(r.ai);
  const ai: ReviewAnalysis | null = r.ai
    ? {
        summary: text(a.summary, 2000),
        priorities: (Array.isArray(a.priorities) ? a.priorities : [])
          .map((x) => text(x, 500))
          .filter(Boolean)
          .slice(0, 5),
        goal: text(a.goal, 500),
        load: text(a.load, 1500),
        guidance: text(a.guidance, 3000),
      }
    : null;
  return {
    goalsFor: int(r.goalsFor, 0, 99),
    goalsAgainst: int(r.goalsAgainst, 0, 99),
    rpe: num(r.rpe, 0, 10),
    groupState: text(r.groupState, SHORT),
    idea: IDEA_OUTCOMES.includes(r.idea as IdeaOutcome) ? (r.idea as IdeaOutcome) : null,
    ideaNote: text(r.ideaNote, 1000),
    phases,
    worked: text(r.worked, 2000),
    failed: text(r.failed, 2000),
    goals: text(r.goals, 2000),
    notes: text(r.notes, 3000),
    date: typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : "",
    ai,
  };
}

/** The game phases sorted by the coach's priority (high first), as TrainMind gave them to the AI. */
export function phasesByPriority(profile: TrainProfile): GamePhase[] {
  const rank = { high: 0, medium: 1, low: 2 } as const;
  return [...GAME_PHASES].sort(
    (a, b) => rank[profile.phases[a]?.priority ?? "medium"] - rank[profile.phases[b]?.priority ?? "medium"],
  );
}

const TM_PHASE: Record<string, GamePhase> = {
  offensiva: "possession",
  difensiva: "non_possession",
  transPos: "transition_pos",
  transNeg: "transition_neg",
  inattive: "set_pieces",
};
const TM_PRIORITY: Record<string, Priority> = { alta: "high", media: "medium", bassa: "low" };
const TM_STAGE: Record<string, SystemStage> = {
  introduzione: "introduction",
  "in costruzione": "building",
  consolidato: "consolidated",
};
const TM_SPACE: Record<string, SpaceType> = {
  rondo: "rondo",
  possesso: "possession",
  tensione: "tension",
  durata: "endurance",
  velocita: "speed",
  partita: "game",
};
const TM_RULE: Record<string, AiRule> = {
  sistema: "system",
  titolari: "starters",
  giorni: "days",
  spazio: "space",
  evidenze: "evidence",
  condizionale: "conditioning",
  attivazione: "activation",
  finale: "finalGame",
};

/** TrainMind's `squadra.info` as a Trama profile (the import of the backup). */
export function profileFromTrainMind(info: Record<string, unknown>): TrainProfile {
  const pr = obj(info.principi);
  const real = obj(info.realta);
  const prio = obj(info.priorita);
  const phases: Record<string, unknown> = {};
  for (const [k, phase] of Object.entries(TM_PHASE))
    phases[phase] = { want: pr[k], today: real[k], priority: TM_PRIORITY[String(prio[k])] ?? "medium" };
  const systems = Array.isArray(info.sistemi)
    ? info.sistemi.map((s) => {
        const x = obj(s);
        return { name: x.nome, use: x.uso, stage: TM_STAGE[String(x.stato)] ?? "building" };
      })
    : String(info.sistema ?? "")
        .split(/[/,]/)
        .map((n) => ({ name: n.trim(), use: "", stage: "building" }));
  const app = obj(info.app);
  const spaces: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(TM_SPACE)) if (app[k]) spaces[v] = app[k];
  const regole = obj(info.regole);
  const rules: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(TM_RULE)) rules[v] = regole[k] !== false;
  const gk = String(info.prepPortieri ?? "a volte");
  return readProfile({
    level: info.livello,
    systems,
    gameModel: info.modelloGioco,
    sessionStructure: info.strutturaSeduta,
    dayStyles: info.stileGiorni,
    phases,
    spaces,
    fitnessCoach: info.prepAtletico === "si" || info.prepAtletico === "sì",
    goalkeeperCoach: gk === "mai" ? "never" : gk === "sempre" ? "always" : "sometimes",
    goalkeeperDays: info.gkDays,
    activation: info.attivazione,
    finalGame: info.partitaFinale,
    trainingDays: info.giorni,
    times: info.orari,
    sessionMinutes: info.durata,
    facilities: info.campo,
    referenceCoach: info.allenatoreRif,
    referencePrinciples: info.principiRif,
    notes: info.note,
    rules,
  });
}

const TM_IDEA: Record<string, IdeaOutcome> = { sì: "yes", si: "yes", "in parte": "partly", no: "no" };

/** TrainMind's week fields as plan and review (players' minutes and physical notes stay out: names, health). */
export function weekFromTrainMind(w: Record<string, unknown>): { plan: WeekPlan; review: MatchReview | null } {
  const plan = readWeekPlan({
    matchSystem: w.sistemaPartita,
    opponentSystem: w.sistemaAvversario,
    idea: w.ideaPartita,
    goal: w.obiettivo,
    groupState: w.statoGruppo,
    groupGoal: w.obiettivoGruppo,
    goalkeeperDays: Array.isArray(w.gkCoach) ? w.gkCoach : undefined,
    notes: w.note,
  });
  const f = w.feedback ? obj(w.feedback) : null;
  if (!f) return { plan, review: null };
  const fasi = obj(f.fasi);
  const phases: Record<string, unknown> = {};
  for (const [k, phase] of Object.entries(TM_PHASE)) {
    const x = obj(fasi[k]);
    phases[phase] = { vote: x.voto, note: x.nota };
  }
  const a = f.ai ? obj(f.ai) : null;
  const review = readReview({
    goalsFor: f.golFatti,
    goalsAgainst: f.golSubiti,
    rpe: w.rpePartita ?? f.rpe,
    groupState: f.statoGruppo,
    idea: TM_IDEA[String(f.idea)] ?? null,
    ideaNote: f.ideaNote,
    phases,
    worked: f.ok,
    failed: f.ko,
    goals: f.gol,
    notes: f.note,
    date: f.data,
    ai: a
      ? { summary: a.sintesi, priorities: a.priorita, goal: a.obiettivo, load: a.carico, guidance: a.indicazioni }
      : null,
  });
  return { plan, review };
}
