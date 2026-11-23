/**
 * BoardDoc types (docs/BOARDMIND_PROGETTAZIONE.md §4), inferred from the Zod schema.
 * `types.test.ts` checks at compile time that they match §4 field by field.
 */
import type { z } from "zod";
import type {
  anchorSchema,
  annotationSchema,
  ballMotionSchema,
  boardDocSchema,
  boardSettingsSchema,
  cameraSchema,
  entityKindSchema,
  entitySchema,
  motionSchema,
  phaseSchema,
  pitchSchema,
  posSchema,
  revealSchema,
  teamIdSchema,
  teamSchema,
} from "./schema";

export type BoardDoc = z.infer<typeof boardDocSchema>;
export type PhaseCamera = z.infer<typeof cameraSchema>;
export type Pitch = z.infer<typeof pitchSchema>;
export type TeamId = z.infer<typeof teamIdSchema>;
export type Team = z.infer<typeof teamSchema>;
export type EntityKind = z.infer<typeof entityKindSchema>;
export type Entity = z.infer<typeof entitySchema>;
export type Phase = z.infer<typeof phaseSchema>;
export type Pos = z.infer<typeof posSchema>;
export type Motion = z.infer<typeof motionSchema>;
export type BallMotion = z.infer<typeof ballMotionSchema>;
export type Annotation = z.infer<typeof annotationSchema>;
export type Anchor = z.infer<typeof anchorSchema>;
export type Reveal = z.infer<typeof revealSchema>;
export type BoardSettings = z.infer<typeof boardSettingsSchema>;
