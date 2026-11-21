/**
 * Contracts between the suite and Trama Match (docs/MATCH_TRAIN_COLLEGAMENTO.md §4): what Match sends
 * (`match-analysis/1`: counts by principle and outcome, never video, frames, tracks or player names) and what it
 * downloads (`match-model/1`: the game model, the tag mapping, the teams). The database checks the same rules in
 * `submit_match_analysis` and `match_model`; Match gets these schemas as JSON Schema (`pnpm sync:matchmind`).
 */
import { z } from "zod";

export const CONTRACTS_VERSION = "1";

const uuid = z.uuid();
export const OUTCOMES = ["positive", "negative", "neutral"] as const;
export type Outcome = (typeof OUTCOMES)[number];
export const PHASES = ["possession", "non_possession", "transition_pos", "transition_neg", "set_pieces"] as const;

export const findingSchema = z.strictObject({
  principle_id: uuid,
  outcome: z.enum(OUTCOMES),
  clip_count: z.int().min(0).max(999),
  total_seconds: z.int().min(0).max(36000),
  /** Minute of play of each clip. */
  minutes: z.array(z.int().min(0).max(150)).max(200),
});

export const matchAnalysisSchema = z.strictObject({
  schema: z.literal("match-analysis/1"),
  /** Id of the analysis in Match: sending again replaces. */
  client_id: uuid,
  team_id: uuid,
  /** The match of Trama's calendar, when linked. */
  event_id: uuid.nullable(),
  opponent: z.string().trim().min(1).max(120),
  played_on: z.iso.date(),
  competition: z.string().max(120).nullable(),
  score_for: z.int().min(0).max(99).nullable(),
  score_against: z.int().min(0).max(99).nullable(),
  analyzed_minutes: z.int().min(1).max(150),
  app_version: z.string().min(1).max(40),
  findings: z.array(findingSchema).max(600),
});
export type MatchAnalysisPayload = z.infer<typeof matchAnalysisSchema>;
export type MatchFindingPayload = z.infer<typeof findingSchema>;

export const matchModelSchema = z.strictObject({
  schema: z.literal("match-model/1"),
  org_id: uuid,
  principles: z.array(
    z.strictObject({
      id: uuid,
      parent_id: uuid.nullable(),
      phase: z.enum(PHASES),
      name: z.string(),
      sort: z.int(),
    }),
  ),
  tags: z.array(
    z.strictObject({ match_tag: z.string(), principle_id: uuid, default_outcome: z.enum(OUTCOMES).nullable() }),
  ),
  teams: z.array(z.strictObject({ id: uuid, name: z.string(), season: z.string() })),
  /** Changes when the model or the mapping change: Match downloads again only then. */
  version: z.string(),
});
export type MatchModel = z.infer<typeof matchModelSchema>;

/** What `submit_match_analysis` answers. */
export const submitResultSchema = z.strictObject({
  id: uuid,
  findings: z.int(),
  rejected: z.array(z.strictObject({ principle_id: uuid, reason: z.string() })),
});
export type SubmitResult = z.infer<typeof submitResultSchema>;

/** Name of a tag as the mapping stores it: lower case, spaces collapsed. */
export const normalizeTag = (tag: string) => tag.trim().replace(/\s+/g, " ").toLowerCase();

/** The schemas as JSON Schema, for Match's Python engine. */
export function jsonSchemas(): Record<string, unknown> {
  return {
    "match-analysis-1.schema.json": z.toJSONSchema(matchAnalysisSchema),
    "match-model-1.schema.json": z.toJSONSchema(matchModelSchema),
    "submit-result-1.schema.json": z.toJSONSchema(submitResultSchema),
  };
}
