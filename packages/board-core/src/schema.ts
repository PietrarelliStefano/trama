/**
 * Zod schema of the BoardDoc format `board/4` (docs/BOARDMIND_PROGETTAZIONE.md §4, §16).
 * board/2 = board/1 plus optional style fields (labels, photo, size, connect, stripes…); board/3 = board/2 plus the
 * phase camera; board/4 = board/3 plus the `trama` surface (identity 3.0, docs/BRAND.md §13): see migrate.ts.
 * The TypeScript types in `types.ts` are inferred from here: the schema is the single source of truth.
 * Objects are strict: an unknown field is an error, so typos do not slip through silently.
 * Cross-field rules (unique ids, references, total duration…) live in `validate.ts`.
 */
import { z } from "zod";
import { it } from "./it";
import { LIMITS } from "./limits";

const id = z.string().min(1);
const finite = z.number();
const unit = z.number().min(0).max(1);
const seconds = z.number().min(0);
const color = z.string().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, { error: it.schema.invalidColor });
const point = z.strictObject({ x: finite, y: finite });

// ── Document parts (§4.1) ──────────────────────────────────────────────────

/** Surfaces up to board/3; board/4 adds `trama`, the default of new boards. */
const SURFACES_V3 = ["grass", "stripes", "checker", "plain", "print"] as const;

export const pitchSchema = z.strictObject({
  kind: z.enum(["full", "half", "box", "rect"]),
  w: z.number().positive(),
  h: z.number().positive(),
  surface: z.enum([...SURFACES_V3, "trama"]),
  marks: z.enum(["standard", "none"]),
  view: z.enum(["top", "tilted"]),
});

export const teamIdSchema = z.enum(["A", "B", "N"]);

export const teamSchema = z.strictObject({
  id: teamIdSchema,
  name: z.string(),
  primary: color,
  secondary: color,
  text: color,
});

export const entityKindSchema = z.enum([
  "player",
  "goalkeeper",
  "ball",
  "cone",
  "marker",
  "pole",
  "mannequin",
  "ladder",
  "hurdle",
  "goal",
  "minigoal",
]);

export const entitySchema = z.strictObject({
  id,
  kind: entityKindSchema,
  team: teamIdSchema.exactOptional(),
  label: z.string().exactOptional(),
  labelTop: z.string().max(LIMITS.maxLabelLength).exactOptional(),
  labelBottom: z.string().max(LIMITS.maxLabelLength).exactOptional(),
  photo: z
    .strictObject({
      asset: id,
      crop: z.strictObject({ x: finite, y: finite, scale: z.number().positive() }),
    })
    .exactOptional(),
  size: z.number().min(LIMITS.entitySize[0]).max(LIMITS.entitySize[1]).exactOptional(),
  color: color.exactOptional(),
  rosterRef: z.string().exactOptional(),
  rotation: finite.exactOptional(),
});

// ── Phases (§4.2) ──────────────────────────────────────────────────────────

export const posSchema = z.strictObject({ x: finite, y: finite, r: finite.exactOptional() });

export const motionSchema = z.strictObject({
  start: unit.exactOptional(),
  end: unit.exactOptional(),
  via: point.exactOptional(),
  easing: z.enum(["linear", "inOut", "out"]).exactOptional(),
});

const carrySchema = z.strictObject({ type: z.literal("carry"), owner: id });
const passSchema = z.strictObject({
  type: z.literal("pass"),
  from: id,
  to: id,
  lofted: z.boolean().exactOptional(),
  start: unit.exactOptional(),
  end: unit.exactOptional(),
});
const freeSchema = z.strictObject({ type: z.literal("free") });

/**
 * A ball rule mixing carry and pass fields (§12: "Pallone con due regole") gets its own
 * explicit error instead of a generic "unknown field".
 */
function hasCarryAndPass(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  const carry = v.type === "carry" || "owner" in v;
  const pass = v.type === "pass" || "from" in v || "to" in v;
  return carry && pass;
}

export const ballMotionSchema = z
  .unknown()
  .superRefine((value, ctx) => {
    if (hasCarryAndPass(value)) ctx.addIssue({ code: "custom", message: it.schema.ballCarryAndPass });
  })
  .pipe(z.discriminatedUnion("type", [carrySchema, passSchema, freeSchema]));

// ── Annotations (§4.3) ─────────────────────────────────────────────────────

export const anchorSchema = z.union(
  [point, z.strictObject({ entity: id, dx: finite.exactOptional(), dy: finite.exactOptional() })],
  {
    error: "ancora non valida: atteso un punto { x, y } oppure un'entità { entity, dx?, dy? }",
  },
);

export const revealSchema = z.strictObject({ at: unit, fade: seconds, mode: z.enum(["fade", "draw"]).exactOptional() });

const strokeWidth = z.number().positive().max(2);
const gap = z.number().positive().max(10);

export const annotationSchema = z.discriminatedUnion("type", [
  z.strictObject({
    id,
    type: z.literal("arrow"),
    style: z.enum(["pass", "run", "dribble", "press", "long"]),
    from: anchorSchema,
    to: anchorSchema,
    via: point.exactOptional(),
    color: color.exactOptional(),
    width: strokeWidth.exactOptional(),
    shadow: z.boolean().exactOptional(),
    reveal: revealSchema.exactOptional(),
  }),
  z.strictObject({
    id,
    type: z.literal("zone"),
    shape: z.enum(["rect", "ellipse", "polygon"]),
    points: z.array(anchorSchema),
    fill: color,
    opacity: unit,
    pattern: z.enum(["solid", "stripes"]).exactOptional(),
    stripeGap: gap.exactOptional(),
    border: color.exactOptional(),
    reveal: revealSchema.exactOptional(),
  }),
  z.strictObject({
    id,
    type: z.literal("line"),
    points: z.array(anchorSchema),
    style: z.enum(["solid", "dashed"]),
    dashGap: gap.exactOptional(),
    color: color.exactOptional(),
    width: strokeWidth.exactOptional(),
    reveal: revealSchema.exactOptional(),
  }),
  z.strictObject({
    id,
    type: z.literal("connect"),
    members: z.array(id),
    mode: z.enum(["open", "closed"]),
    color,
    width: strokeWidth,
    fill: color.exactOptional(),
    reveal: revealSchema.exactOptional(),
  }),
  z.strictObject({
    id,
    type: z.literal("text"),
    at: anchorSchema,
    text: z.string(),
    size: z.enum(["s", "m", "l"]),
    reveal: revealSchema.exactOptional(),
  }),
  z.strictObject({
    id,
    type: z.literal("spotlight"),
    target: id,
    style: z.enum(["focus", "lightShaft"]).exactOptional(),
    reveal: revealSchema.exactOptional(),
  }),
]);

/**
 * Camera of a phase (board/3, 23/11): what the frame shows when the phase is reached — the whole pitch, the ball
 * followed with a zoom, or a rectangle in metres. A phase without one keeps the previous phase's.
 */
export const cameraSchema = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("fit") }),
  z.strictObject({ mode: z.literal("ball"), zoom: z.number().min(1).max(4) }),
  z.strictObject({
    mode: z.literal("frame"),
    x: finite,
    y: finite,
    w: z.number().positive(),
    h: z.number().positive(),
  }),
]);

export const phaseSchema = z.strictObject({
  id,
  duration: seconds,
  hold: seconds,
  positions: z.record(z.string(), posSchema),
  enter: z.array(id).exactOptional(),
  exit: z.array(id).exactOptional(),
  motion: z.record(z.string(), motionSchema).exactOptional(),
  ball: ballMotionSchema.exactOptional(),
  annotations: z.array(annotationSchema).max(LIMITS.maxAnnotationsPerPhase, {
    error: it.schema.tooManyAnnotations(LIMITS.maxAnnotationsPerPhase),
  }),
  caption: z.string().exactOptional(),
  camera: cameraSchema.exactOptional(),
});

// ── Settings (§4.4) ────────────────────────────────────────────────────────

export const boardSettingsSchema = z.strictObject({
  playerSize: z.enum(["s", "m", "l"]),
  showLabels: z.boolean(),
  showTrails: z.boolean(),
  brand: z
    .strictObject({
      logo: z.string().exactOptional(),
      color: color.exactOptional(),
      watermark: z.boolean(),
    })
    .exactOptional(),
  aspect: z.enum(["16:9", "9:16", "1:1", "4:5"]),
});

// ── Document ───────────────────────────────────────────────────────────────

export const boardDocSchema = z.strictObject({
  schema: z.literal("board/4"),
  id,
  title: z.string(),
  pitch: pitchSchema,
  teams: z.array(teamSchema),
  entities: z.array(entitySchema).max(LIMITS.maxEntities, { error: it.schema.tooManyEntities(LIMITS.maxEntities) }),
  phases: z
    .array(phaseSchema)
    .min(1, { error: it.schema.noPhases })
    .max(LIMITS.maxPhases, { error: it.schema.tooManyPhases(LIMITS.maxPhases) }),
  settings: boardSettingsSchema,
  meta: z.strictObject({
    createdAt: z.iso.datetime({ offset: true, error: it.schema.invalidDate }),
    updatedAt: z.iso.datetime({ offset: true, error: it.schema.invalidDate }),
    tags: z.array(z.string()),
    locale: z.literal("it"),
  }),
});

/**
 * `board/2` as Trama Match writes it («Apri in Trama Board»): the same document without cameras. Exported to
 * the Match repo as JSON Schema (`pnpm sync:match`); the suite opens it through the 2 → 3 → 4 migrations.
 * Without the `trama` surface, which only board/4 knows.
 */
export const boardDocSchemaV2 = boardDocSchema.extend({
  schema: z.literal("board/2"),
  pitch: pitchSchema.extend({ surface: z.enum(SURFACES_V3) }),
  phases: z
    .array(phaseSchema.omit({ camera: true }))
    .min(1)
    .max(LIMITS.maxPhases),
});
