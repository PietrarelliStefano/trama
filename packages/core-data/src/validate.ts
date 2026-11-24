/**
 * Checks on what the client writes, the same as the database's (so the error says which field and
 * why, in Italian, before the request leaves). The database checks again: it is the authority.
 */
import { z } from "zod";
import { it } from "./it";

const f = it.fields;
const r = it.rules;

const text = (field: string, max: number) =>
  z
    .string({ error: it.invalid(field, r.required) })
    .trim()
    .max(max, { error: it.invalid(field, r.tooLong(max)) });
const required = (field: string, max: number) => text(field, max).min(1, { error: it.invalid(field, r.required) });
const optionalText = (field: string, max: number) =>
  text(field, max)
    .nullish()
    .transform((v) => (v ? v : null));
const intIn = (field: string, min: number, max: number, rule: string) =>
  z
    .number({ error: it.invalid(field, rule) })
    .int({ error: it.invalid(field, rule) })
    .min(min, { error: it.invalid(field, rule) })
    .max(max, { error: it.invalid(field, rule) });
const date = (field: string) => z.iso.date({ error: it.invalid(field, r.date) });

export const teamInput = z.object({
  name: required(f.name, 120),
  season: z.string().regex(/^\d{4}\/\d{2}$/, { error: it.invalid(f.season, r.season) }),
  category: optionalText(f.category, 80),
  matchWeekday: intIn(f.matchWeekday, 1, 7, r.weekday)
    .nullish()
    .transform((v) => v ?? null),
});

export const playerInput = z.object({
  firstName: optionalText(f.firstName, 80),
  lastName: required(f.lastName, 80),
  number: intIn(f.number, 0, 99, r.number)
    .nullish()
    .transform((v) => v ?? null),
  // Position names as TrainMind writes them, e.g. «Braccetto (difesa a 3)».
  positions: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(40, { error: it.invalid(f.positions, r.tooLong(40)) }),
    )
    .max(10, { error: it.invalid(f.positions, r.tooMany(10)) })
    .default([]),
  foot: z
    .enum(["left", "right", "both"])
    .nullish()
    .transform((v) => v ?? null),
  birthYear: intIn(f.birthYear, 1900, 2100, r.birthYear)
    .nullish()
    .transform((v) => v ?? null),
  userId: z
    .uuid()
    .nullish()
    .transform((v) => v ?? null),
});

export const eventInput = z
  .object({
    kind: z.enum(["match", "training", "other"]),
    startsAt: z.iso.datetime({ offset: true, error: it.invalid(f.startsAt, r.dateTime) }),
    durationMin: intIn(f.durationMin, 1, 600, r.duration)
      .nullish()
      .transform((v) => v ?? null),
    title: optionalText(f.title, 200),
    location: optionalText(f.location, 200),
    match: z
      .object({
        opponent: z.string().trim().max(120).optional(),
        home: z.boolean().optional(),
        competition: z.string().trim().max(120).optional(),
        goalsFor: z.number().int().min(0).max(99).optional(),
        goalsAgainst: z.number().int().min(0).max(99).optional(),
      })
      .nullish()
      .transform((v) => v ?? null),
    source: z
      .string()
      .min(1)
      .max(40)
      .nullish()
      .transform((v) => v ?? null),
    sourceUid: z
      .string()
      .min(1)
      .max(500)
      .nullish()
      .transform((v) => v ?? null),
  })
  // Only a match has match data; an import source comes with its id.
  .transform((e) => (e.kind === "match" ? e : { ...e, match: null }))
  .refine((e) => (e.source === null) === (e.sourceUid === null), { error: "source e sourceUid vanno insieme" });

export const attendanceInput = z.object({
  playerId: z.uuid(),
  status: z.enum(["present", "absent", "excused", "injured", "late"]),
  rpe: intIn(it.fields.rpe, 1, 10, r.rpe)
    .nullish()
    .transform((v) => v ?? null),
  minutes: intIn(it.fields.minutes, 0, 600, r.minutes)
    .nullish()
    .transform((v) => v ?? null),
});

export const availabilityInput = z
  .object({
    playerId: z.uuid(),
    status: z.enum(["injured", "ill", "absent", "suspended", "doubtful", "first_team"]),
    fromDate: date(f.fromDate),
    toDate: date(f.toDate)
      .nullish()
      .transform((v) => v ?? null),
    matches: intIn(f.matches, 1, 99, r.matches)
      .nullish()
      .transform((v) => v ?? null),
    // Free text: no diagnosis is ever required (minors, GDPR).
    note: optionalText(f.note, 500),
  })
  .refine((a) => a.toDate === null || a.toDate >= a.fromDate, { error: it.invalid(f.toDate, r.toBeforeFrom) });

export type TeamInput = z.input<typeof teamInput>;
export type PlayerInput = z.input<typeof playerInput>;
export type EventInput = z.input<typeof eventInput>;
export type AttendanceInput = z.input<typeof attendanceInput>;
export type AvailabilityInput = z.input<typeof availabilityInput>;

/** Parses or throws an Error with the first message (Italian, with the field). */
export function check<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const r = schema.safeParse(value);
  if (!r.success) throw new Error(r.error.issues[0]?.message ?? it.errors.database("dati non validi"));
  return r.data;
}

const MD = ["MD+1", "MD+2", "MD+3", "MD-3", "MD-2", "MD-1", "MD"] as const;

export const sessionInput = z.object({
  md: z
    .enum(MD)
    .nullish()
    .transform((v) => v ?? null),
  plannedRpe: intIn(it.fields.rpe, 1, 10, r.rpe)
    .nullish()
    .transform((v) => v ?? null),
  focus: optionalText(it.fields.focus, 500),
  // The content: a versioned document (session/1 today); the database checks the version and the size.
  doc: z
    .looseObject({
      schema: z.string().regex(/^session\/[1-9][0-9]*$/, { error: it.invalid(it.fields.doc, r.docVersion) }),
    })
    .nullish()
    .transform((v) => v ?? null),
});

export type SessionInput = z.input<typeof sessionInput>;

const hooperItem = (field: string) => intIn(field, 1, 7, r.hooper);

export const wellnessInput = z.object({
  playerId: z.uuid({ error: it.invalid(it.fields.player, it.rules.required) }),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: it.invalid(it.fields.day, it.rules.date) }),
  sleep: hooperItem(it.fields.sleep),
  stress: hooperItem(it.fields.stress),
  fatigue: hooperItem(it.fields.fatigue),
  soreness: hooperItem(it.fields.soreness),
  note: optionalText(it.fields.healthNote, 300),
});

export type WellnessInput = z.input<typeof wellnessInput>;

export const drillInput = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: it.invalid(it.fields.name, it.rules.required) })
    .max(120, { error: it.invalid(it.fields.name, it.rules.tooLong(120)) }),
  category: optionalText(it.fields.category, 60),
  phase: optionalText(it.fields.phase, 40),
  minutes: intIn(it.fields.minutes, 1, 240, it.rules.drillMinutes)
    .nullish()
    .transform((v) => v ?? null),
  exercise: z
    .record(z.string(), z.unknown())
    .nullish()
    .transform((v) => v ?? {}),
  board: z
    .looseObject({
      schema: z.string().regex(/^board\/[1-9][0-9]*$/, { error: it.invalid(it.fields.board, it.rules.docVersion) }),
    })
    .nullish()
    .transform((v) => v ?? null),
});

export type DrillInput = z.input<typeof drillInput>;

const day = (field: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: it.invalid(field, it.rules.date) });

export const principleInput = z.object({
  phase: z.enum(["possession", "non_possession", "transition_pos", "transition_neg", "set_pieces"]),
  name: z
    .string()
    .trim()
    .min(1, { error: it.invalid(it.fields.name, it.rules.required) })
    .max(80, { error: it.invalid(it.fields.name, it.rules.tooLong(80)) }),
  parentId: z
    .uuid()
    .nullish()
    .transform((v) => v ?? null),
  description: optionalText(it.fields.description, 1000),
  sort: z
    .number()
    .int()
    .nullish()
    .transform((v) => v ?? 0),
});
export type PrincipleInput = z.input<typeof principleInput>;

export const seasonInput = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, { error: it.invalid(it.fields.name, it.rules.required) })
      .max(40, { error: it.invalid(it.fields.name, it.rules.tooLong(40)) }),
    startsOn: day(it.fields.fromDate),
    endsOn: day(it.fields.toDate),
  })
  .refine((v) => v.endsOn > v.startsOn, {
    error: it.invalid(it.fields.toDate, it.rules.toBeforeFrom),
    path: ["endsOn"],
  });
export type SeasonInput = z.input<typeof seasonInput>;

export const cycleInput = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, { error: it.invalid(it.fields.name, it.rules.required) })
      .max(80, { error: it.invalid(it.fields.name, it.rules.tooLong(80)) }),
    startsOn: day(it.fields.fromDate),
    endsOn: day(it.fields.toDate),
    goals: optionalText(it.fields.goals, 2000),
    principles: z
      .array(z.object({ principleId: z.uuid(), weight: intIn(it.fields.weight, 1, 3, it.rules.weight) }))
      .max(6, { error: it.invalid(it.fields.highlighted, it.rules.tooMany(6)) })
      .nullish()
      .transform((v) => v ?? []),
  })
  .refine((v) => v.endsOn >= v.startsOn, {
    error: it.invalid(it.fields.toDate, it.rules.toBeforeFrom),
    path: ["endsOn"],
  });
export type CycleInput = z.input<typeof cycleInput>;

export const drillTagsInput = z
  .object({
    objective: z
      .enum(["technical", "tactical", "physical", "mixed"])
      .nullish()
      .transform((v) => v ?? null),
    loadLevel: intIn(it.fields.loadLevel, 1, 3, it.rules.weight)
      .nullish()
      .transform((v) => v ?? null),
    playersMin: intIn(it.fields.playersMin, 1, 60, it.rules.players)
      .nullish()
      .transform((v) => v ?? null),
    playersMax: intIn(it.fields.playersMax, 1, 60, it.rules.players)
      .nullish()
      .transform((v) => v ?? null),
    mdDays: z
      .array(z.number().int().min(-4).max(3))
      .nullish()
      .transform((v) => [...new Set(v ?? [])].sort((a, b) => a - b)),
    categories: z
      .array(z.string().trim().min(1).max(20))
      .max(12)
      .nullish()
      .transform((v) => v ?? []),
    principleIds: z
      .array(z.uuid())
      .nullish()
      .transform((v) => [...new Set(v ?? [])]),
  })
  .refine((v) => v.playersMax === null || v.playersMin === null || v.playersMax >= v.playersMin, {
    error: it.invalid(it.fields.playersMax, it.rules.maxBelowMin),
    path: ["playersMax"],
  });
export type DrillTagsInput = z.input<typeof drillTagsInput>;

export const callupInput = z.object({
  playerId: z.uuid(),
  response: z.enum(["pending", "yes", "no", "maybe"]).default("pending"),
  note: optionalText(it.fields.note, 200),
});
export type CallupInput = z.input<typeof callupInput>;

export const lineupInput = z.object({
  schema: z.literal("lineup/1"),
  system: z.string().regex(/^1?-?\d(-\d){1,4}$/, { error: it.invalid(it.fields.system, it.rules.system) }),
  slots: z.array(z.string()).max(11),
  bench: z.array(z.string()).max(20),
  captain: z.string().optional(),
});
export type LineupInput = z.input<typeof lineupInput>;

export const matchPlayerInput = z.object({
  playerId: z.uuid(),
  goals: intIn(it.fields.matchGoals, 0, 20, it.rules.goals).default(0),
  assists: intIn(it.fields.assists, 0, 20, it.rules.goals).default(0),
  yellow: intIn(it.fields.yellow, 0, 2, it.rules.yellow).default(0),
  red: z.boolean().default(false),
});
export type MatchPlayerInput = z.input<typeof matchPlayerInput>;

export const disciplineInput = z.object({
  yellowLimit: intIn(it.fields.yellowLimit, 2, 20, it.rules.yellowLimit),
  redMatches: intIn(it.fields.redMatches, 1, 10, it.rules.redMatches),
});
export type DisciplineInput = z.input<typeof disciplineInput>;

const criterion = z.object({
  id: z.string().regex(/^[a-z0-9_]{1,40}$/),
  label: z.string().trim().min(1).max(80),
  group: z.enum(["technical", "tactical", "physical", "attitude"]),
});

export const templateInput = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: it.invalid(it.fields.name, it.rules.required) })
    .max(80, { error: it.invalid(it.fields.name, it.rules.tooLong(80)) }),
  criteria: z.array(criterion).min(1).max(40),
});
export type TemplateInput = z.input<typeof templateInput>;

export const evaluationInput = z.object({
  playerId: z.uuid(),
  templateId: z
    .uuid()
    .nullish()
    .transform((v) => v ?? null),
  criteria: z.array(criterion).min(1).max(40),
  evaluatedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: it.invalid(it.fields.day, it.rules.date) }),
  scores: z.record(z.string(), intIn(it.fields.score, 1, 5, it.rules.score)),
  note: optionalText(it.fields.note, 2000),
  shared: z.boolean().default(false),
});
export type EvaluationInput = z.input<typeof evaluationInput>;
