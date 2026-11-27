/**
 * Limits of the AI function (`/api/ai`), checked before the model is called and before any credit is taken
 * (docs/PIANO_CRITICITA.md, C1): the size of the request body, the shape of `context` (only the fields of
 * `AiContext`, with caps on strings and arrays; unknown fields are dropped, never passed on) and the input tokens of
 * each kind of request. Used by the function only (the app does not bundle Zod for this).
 */
import { z } from "zod";
import type { AiKind } from "./contract.js";

/** Largest request body accepted, in bytes (Vercel alone would take 4.5 MB). */
export const MAX_BODY_BYTES = 200 * 1024;

/**
 * Largest count of input tokens of each kind, measured with the token-counting endpoint before `ai_begin`.
 * Bound by the cap of `ai_end` (cost ≤ 8 × the estimate): `ai.test.ts` checks that these many tokens at the input
 * price never cost more than 8 times the estimate of the kind, so the cap never cuts a real expense.
 */
export const MAX_INPUT_TOKENS: Record<AiKind, number> = {
  chat: 120_000,
  exercise: 100_000,
  drawing: 100_000,
  session: 150_000,
  adapt: 150_000,
  board: 150_000,
  review: 150_000,
  today: 150_000,
  week: 150_000,
};

// Caps: about twice what the app's normalisers keep (`readProfile`, `readWeekPlan`, `readReview` in @trama/method),
// because the app replaces names with «un giocatore» and a text can grow a little.
const LABEL = 300;
const TEXT = 8_000;
const GAME_MODEL = 40_000;

const str = (max: number) => z.string().max(max);
const num = z.number().finite();
const list = <T extends z.ZodType>(item: T, max: number) => z.array(item).max(max);
/** A record with string keys and at most `max` of them (days of the week, game phases, statuses). */
const dict = <T extends z.ZodType>(value: T, max: number) =>
  z.record(str(40), value).refine((r) => Object.keys(r).length <= max, { message: "too_many_keys" });

const exercise = z.object({
  name: str(LABEL),
  phase: str(LABEL),
  minutes: num,
  principle: str(LABEL).exactOptional(),
});

const week = z.object({
  monday: str(40),
  compressed: z.boolean(),
  md: list(str(40).nullable(), 7),
  events: list(
    z.object({
      day: num,
      kind: z.enum(["training", "match", "other"]),
      md: str(40).nullable(),
      title: str(LABEL).nullable(),
      minutes: num.nullable(),
      plannedRpe: num.nullable(),
      focus: str(TEXT).nullable(),
      present: num,
      meanRpe: num.nullable(),
      exercises: list(exercise, 40),
      opponent: str(LABEL).nullable().exactOptional(),
    }),
    30,
  ),
});

const weekPlan = z.object({
  matchSystem: str(LABEL),
  opponentSystem: str(LABEL),
  idea: str(TEXT),
  goal: str(TEXT),
  groupState: str(TEXT),
  groupGoal: str(TEXT),
  goalkeeperDays: list(num, 7).nullable(),
  notes: str(TEXT),
});

const reviewAnalysis = z.object({
  summary: str(TEXT),
  priorities: list(str(TEXT), 10),
  goal: str(TEXT),
  load: str(TEXT),
  guidance: str(TEXT),
});

const review = z.object({
  goalsFor: num.nullable(),
  goalsAgainst: num.nullable(),
  rpe: num.nullable(),
  groupState: str(TEXT),
  idea: z.enum(["yes", "partly", "no"]).nullable(),
  ideaNote: str(TEXT),
  phases: dict(z.object({ vote: num.nullable(), note: str(TEXT) }).optional(), 10),
  worked: str(TEXT),
  failed: str(TEXT),
  goals: str(TEXT),
  notes: str(TEXT),
  minutes: z.object({ heavy: num, little: num, none: num }).nullable().exactOptional(),
  ai: reviewAnalysis.nullable().exactOptional(),
});

const method = z.object({
  level: str(LABEL),
  systems: list(
    z.object({ name: str(LABEL), use: str(TEXT), stage: z.enum(["introduction", "building", "consolidated"]) }),
    12,
  ),
  gameModel: str(GAME_MODEL),
  sessionStructure: str(TEXT),
  dayStyles: dict(str(TEXT).optional(), 7),
  phases: dict(
    z.object({ want: str(TEXT), today: str(TEXT), priority: z.enum(["high", "medium", "low"]) }).optional(),
    10,
  ),
  spaces: dict(z.tuple([num, num]), 12),
  fitnessCoach: z.boolean(),
  goalkeeperCoach: z.enum(["never", "sometimes", "always"]),
  goalkeeperDays: list(num, 7),
  coachAlone: z.boolean(),
  activation: num,
  finalGame: num,
  facilities: str(TEXT),
  referenceCoach: str(LABEL),
  referencePrinciples: str(TEXT),
  notes: str(TEXT),
  rules: dict(z.boolean(), 20),
  sessionMinutes: num.exactOptional(),
});

/** `AiContext` of contract.ts as a schema: `ai.test.ts` checks that the two stay the same type. */
export const aiContextSchema = z.object({
  team: z.object({
    category: str(LABEL).nullable(),
    season: str(LABEL),
    squadSize: num,
    available: num,
    unavailable: dict(num, 20),
  }),
  week,
  loads: z.object({
    plannedWeek: num,
    realWeek: num,
    previousRealWeek: num.nullable(),
    monotony: num.nullable(),
  }),
  readiness: z.object({ red: num, yellow: num, green: num, grey: num }),
  cycle: z
    .object({
      name: str(LABEL),
      goals: str(TEXT).nullable(),
      principles: list(z.object({ name: str(LABEL), weight: num }), 50),
    })
    .nullable(),
  model: list(z.object({ phase: str(LABEL), name: str(LABEL) }), 100),
  coverage: list(z.object({ principle: str(LABEL), minutes: num, weight: num }), 100),
  library: list(
    z.object({
      id: str(LABEL),
      name: str(LABEL),
      phase: str(LABEL),
      minutes: num,
      principles: list(str(LABEL), 30),
      md: list(str(40), 14),
    }),
    200,
  ),
  available: z.object({ field: num, goalkeepers: num, limited: num.exactOptional() }).exactOptional(),
  matchSeen: list(
    z.object({ principle: str(LABEL), neg90: num, pos90: num, toTrain: z.boolean() }),
    20,
  ).exactOptional(),
  standings: z
    .object({ updated: str(LABEL), position: num.nullable(), points: num.nullable(), table: str(TEXT) })
    .nullable()
    .exactOptional(),
  method: method.nullable().exactOptional(),
  plan: weekPlan.nullable().exactOptional(),
  review: review.nullable().exactOptional(),
  previousWeek: z
    .object({ goal: str(TEXT), idea: str(TEXT), review: review.nullable() })
    .nullable()
    .exactOptional(),
  nextWeek: week.extend({ plan: weekPlan.nullable().exactOptional() }).exactOptional(),
  design: z
    .object({
      days: list(num, 7),
      expected: list(z.object({ day: num, field: num, goalkeepers: num }), 7),
      free: z.boolean(),
    })
    .nullable()
    .exactOptional(),
});
