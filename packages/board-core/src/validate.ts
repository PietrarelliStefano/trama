/**
 * BoardDoc validation (docs/BOARDMIND_PROGETTAZIONE.md §4.5, §12): document size, Zod schema,
 * then cross-field coherence rules that a schema alone cannot express.
 * Every issue carries the path of the wrong field and an Italian message.
 */
import type { z } from "zod";
import { it } from "./it";
import { LIMITS } from "./limits";
import { boardDocSchema } from "./schema";
import { totalDuration } from "./timeline";
import type { Anchor, BoardDoc, Phase } from "./types";

export interface BoardIssue {
  /** Path of the wrong field, e.g. `phases[2].positions.p7.x`; empty for the whole document. */
  path: string;
  message: string;
}

export type ValidationResult =
  { ok: true; doc: BoardDoc; warnings: BoardIssue[] } | { ok: false; errors: BoardIssue[]; warnings: BoardIssue[] };

export class BoardValidationError extends Error {
  readonly code = "BOARD_INVALID";
  readonly issues: BoardIssue[];
  constructor(issues: BoardIssue[]) {
    super(`${it.validation.summary(issues.length)}\n${issues.map(formatIssue).join("\n")}`);
    this.name = "BoardValidationError";
    this.issues = issues;
  }
}

export const formatIssue = (issue: BoardIssue): string =>
  issue.path ? `${issue.path}: ${issue.message}` : issue.message;

export function formatPath(path: readonly PropertyKey[]): string {
  let out = "";
  for (const key of path) {
    if (typeof key === "number") out += `[${key}]`;
    else out += out ? `.${String(key)}` : String(key);
  }
  return out;
}

/** Validates an unknown value (e.g. parsed JSON) as a `board/2` document. Never throws. */
export function validateBoard(input: unknown): ValidationResult {
  const sizeError = checkSize(input);
  if (sizeError) return { ok: false, errors: [sizeError], warnings: [] };

  const parsed = boardDocSchema.safeParse(input, { error: italianError });
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues.map(toIssue), warnings: [] };
  }

  const doc = parsed.data;
  const { errors, warnings } = checkCoherence(doc);
  return errors.length ? { ok: false, errors, warnings } : { ok: true, doc, warnings };
}

/**
 * Like `validateBoard`, but returns the document or throws `BoardValidationError`.
 * The returned document is a parsed copy, with keys in schema order.
 */
export function assertBoard(input: unknown): BoardDoc {
  const result = validateBoard(input);
  if (!result.ok) throw new BoardValidationError(result.errors);
  return result.doc;
}

// ── Size ───────────────────────────────────────────────────────────────────

function utf8Length(s: string): number {
  let bytes = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      bytes += 4; // surrogate pair
      i++;
    } else bytes += 3;
  }
  return bytes;
}

/** Size of the document serialised as UTF-8 JSON, in bytes. */
export function documentBytes(input: unknown): number {
  return utf8Length(JSON.stringify(input) ?? "");
}

function checkSize(input: unknown): BoardIssue | null {
  let bytes: number;
  try {
    bytes = documentBytes(input);
  } catch {
    return { path: "", message: it.coherence.notSerializable };
  }
  return bytes > LIMITS.maxDocumentBytes
    ? { path: "", message: it.coherence.documentTooLarge(bytes, LIMITS.maxDocumentBytes) }
    : null;
}

// ── Zod issues → Italian ───────────────────────────────────────────────────

type RawIssue = z.core.$ZodRawIssue;

function italianError(iss: RawIssue): string | undefined {
  switch (iss.code) {
    case "invalid_type": {
      if (iss.input === undefined) return it.schema.required;
      if (iss.expected === "number" && typeof iss.input === "number") return it.schema.notFinite;
      if (iss.expected === "int") return it.schema.notInteger;
      return it.schema.invalidType(iss.expected, receivedType(iss.input));
    }
    case "too_small": {
      const inclusive = iss.inclusive ?? true;
      if (iss.origin === "array") return it.schema.minItems(iss.minimum);
      if (iss.origin === "string") return it.schema.minLength(iss.minimum);
      return it.schema.minNumber(iss.minimum, inclusive);
    }
    case "too_big": {
      const inclusive = iss.inclusive ?? true;
      if (iss.origin === "array") return it.schema.maxItems(iss.maximum);
      if (iss.origin === "string") return it.schema.maxLength(iss.maximum);
      return it.schema.maxNumber(iss.maximum, inclusive);
    }
    case "invalid_value":
      return it.schema.invalidValue(iss.values);
    case "unrecognized_keys":
      return it.schema.unknownKeys(iss.keys);
    case "invalid_union": {
      const disc = (iss as { discriminator?: string }).discriminator;
      if (disc) return it.schema.invalidDiscriminator(disc, discriminatorValues(iss));
      return it.schema.invalidUnion;
    }
    case "invalid_format":
      return it.schema.invalidFormat;
    default:
      return it.schema.invalid;
  }
}

function receivedType(input: unknown): string {
  if (input === null) return "null";
  if (Array.isArray(input)) return "array";
  if (typeof input === "number" && Number.isNaN(input)) return "nan";
  return typeof input;
}

/** Allowed values of a discriminated union, read from the schema's options. */
function discriminatorValues(iss: RawIssue): string[] {
  const inst = (iss as { inst?: { _zod?: { def?: { options?: unknown[] } } } }).inst;
  const options = inst?._zod?.def?.options ?? [];
  const values: string[] = [];
  for (const opt of options) {
    const shape = (opt as { shape?: { type?: { value?: unknown } } }).shape;
    const v = shape?.type?.value;
    if (typeof v === "string") values.push(v);
  }
  return values;
}

function toIssue(iss: z.core.$ZodIssue): BoardIssue {
  return { path: formatPath(iss.path), message: iss.message };
}

// ── Coherence ──────────────────────────────────────────────────────────────

const CARRIERS = new Set(["player", "goalkeeper"]);

function checkCoherence(doc: BoardDoc): { errors: BoardIssue[]; warnings: BoardIssue[] } {
  const errors: BoardIssue[] = [];
  const warnings: BoardIssue[] = [];
  const err = (path: string, message: string) => errors.push({ path, message });

  // Teams: unique ids, A and B always present (N is optional).
  const teamPaths = new Map<string, string>();
  doc.teams.forEach((team, i) => {
    const path = `teams[${i}].id`;
    const first = teamPaths.get(team.id);
    if (first) err(path, it.coherence.duplicateId(team.id, first));
    else teamPaths.set(team.id, `teams[${i}]`);
  });
  for (const required of ["A", "B"] as const) {
    if (!teamPaths.has(required)) err("teams", it.coherence.missingTeam(required));
  }

  // Entities: unique ids, `team` only (and always) on players and goalkeepers.
  const entityPaths = new Map<string, string>();
  const kinds = new Map<string, string>();
  const playersPerTeam = new Map<string, number>();
  doc.entities.forEach((e, i) => {
    const first = entityPaths.get(e.id);
    if (first) err(`entities[${i}].id`, it.coherence.duplicateId(e.id, first));
    else {
      entityPaths.set(e.id, `entities[${i}]`);
      kinds.set(e.id, e.kind);
    }
    if (CARRIERS.has(e.kind)) {
      if (e.team === undefined) err(`entities[${i}]`, it.coherence.teamRequired);
      else {
        if (!teamPaths.has(e.team)) err(`entities[${i}].team`, it.coherence.unknownTeam(e.team));
        playersPerTeam.set(e.team, (playersPerTeam.get(e.team) ?? 0) + 1);
      }
    } else if (e.team !== undefined) {
      err(`entities[${i}].team`, it.coherence.teamNotAllowed(e.kind));
    }
  });
  for (const [team, n] of playersPerTeam) {
    if (team !== "N" && n > LIMITS.playersPerTeamWarning) {
      warnings.push({
        path: "entities",
        message: it.warnings.tooManyPlayers(team, n, LIMITS.playersPerTeamWarning),
      });
    }
  }

  const exists = (id: string) => entityPaths.has(id);
  const m = LIMITS.outOfPitchMargin;
  const bounds = { x: [-m, doc.pitch.w + m], y: [-m, doc.pitch.h + m] } as const;

  const phasePaths = new Map<string, string>();
  doc.phases.forEach((phase, pi) => {
    const base = `phases[${pi}]`;
    const first = phasePaths.get(phase.id);
    if (first) err(`${base}.id`, it.coherence.duplicateId(phase.id, first));
    else phasePaths.set(phase.id, base);

    if (pi === 0 && phase.duration > 0) {
      warnings.push({ path: `${base}.duration`, message: it.warnings.firstPhaseDuration });
    }

    // Positions: existing entities, at most 5 m outside the lines.
    for (const [entityId, pos] of Object.entries(phase.positions)) {
      const path = `${base}.positions.${entityId}`;
      if (!exists(entityId)) {
        err(path, it.coherence.unknownEntity(entityId));
        continue;
      }
      for (const axis of ["x", "y"] as const) {
        const [min, max] = bounds[axis];
        if (pos[axis] < min || pos[axis] > max) {
          err(`${path}.${axis}`, it.coherence.outOfPitch(axis, pos[axis], min, max));
        }
      }
    }

    checkEnterExit(phase, base, exists, err);

    for (const [entityId, motion] of Object.entries(phase.motion ?? {})) {
      const path = `${base}.motion.${entityId}`;
      if (!exists(entityId)) err(path, it.coherence.unknownEntity(entityId));
      const start = motion.start ?? 0;
      const end = motion.end ?? 1;
      if (start >= end) err(path, it.coherence.startAfterEnd(start, end));
    }

    checkBall(phase, base, kinds, err);

    const annotationPaths = new Map<string, string>();
    phase.annotations.forEach((a, ai) => {
      const path = `${base}.annotations[${ai}]`;
      const firstA = annotationPaths.get(a.id);
      if (firstA) err(`${path}.id`, it.coherence.duplicateId(a.id, firstA));
      else annotationPaths.set(a.id, path);

      const anchor = (anc: Anchor, at: string) => {
        if ("entity" in anc && !exists(anc.entity)) {
          err(`${at}.entity`, it.coherence.unknownEntity(anc.entity));
        }
      };
      switch (a.type) {
        case "arrow":
          anchor(a.from, `${path}.from`);
          anchor(a.to, `${path}.to`);
          break;
        case "zone": {
          const n = a.points.length;
          if (a.shape === "polygon" ? n < 3 : n !== 2) {
            err(`${path}.points`, it.coherence.zonePoints(a.shape, n));
          }
          a.points.forEach((p, k) => anchor(p, `${path}.points[${k}]`));
          break;
        }
        case "line":
          if (a.points.length < 2) err(`${path}.points`, it.coherence.linePoints(a.points.length));
          a.points.forEach((p, k) => anchor(p, `${path}.points[${k}]`));
          break;
        case "text":
          anchor(a.at, `${path}.at`);
          break;
        case "connect": {
          if (a.members.length < 2) err(`${path}.members`, it.coherence.connectMembers(a.members.length));
          const seen = new Set<string>();
          a.members.forEach((m, k) => {
            if (!exists(m)) err(`${path}.members[${k}]`, it.coherence.unknownEntity(m));
            else if (seen.has(m)) err(`${path}.members[${k}]`, it.coherence.duplicateInList(m));
            seen.add(m);
          });
          break;
        }
        case "spotlight":
          if (!exists(a.target)) err(`${path}.target`, it.coherence.unknownEntity(a.target));
          break;
      }
    });
  });

  const total = totalDuration(doc);
  if (total > LIMITS.maxTotalDuration) {
    err("phases", it.coherence.totalDurationTooLong(total, LIMITS.maxTotalDuration));
  }

  return { errors, warnings };
}

type Report = (path: string, message: string) => void;

function checkEnterExit(phase: Phase, base: string, exists: (id: string) => boolean, err: Report): void {
  for (const key of ["enter", "exit"] as const) {
    const seen = new Set<string>();
    (phase[key] ?? []).forEach((entityId, k) => {
      const path = `${base}.${key}[${k}]`;
      if (!exists(entityId)) err(path, it.coherence.unknownEntity(entityId));
      else if (seen.has(entityId)) err(path, it.coherence.duplicateInList(entityId));
      seen.add(entityId);
    });
  }
  const exits = new Set(phase.exit ?? []);
  (phase.enter ?? []).forEach((entityId, k) => {
    if (exits.has(entityId)) err(`${base}.enter[${k}]`, it.coherence.enterAndExit(entityId));
  });
}

function checkBall(phase: Phase, base: string, kinds: Map<string, string>, err: Report): void {
  const ball = phase.ball;
  if (!ball || ball.type === "free") return;
  const path = `${base}.ball`;
  const carrier = (entityId: string, field: string) => {
    const kind = kinds.get(entityId);
    if (kind === undefined) err(`${path}.${field}`, it.coherence.unknownEntity(entityId));
    else if (kind === "ball") err(`${path}.${field}`, it.coherence.notACarrier(entityId));
  };
  if (ball.type === "carry") {
    carrier(ball.owner, "owner");
    return;
  }
  carrier(ball.from, "from");
  carrier(ball.to, "to");
  if (ball.from === ball.to) err(`${path}.to`, it.coherence.passToSelf);
  const start = ball.start ?? 0;
  const end = ball.end ?? 1;
  if (start >= end) err(path, it.coherence.startAfterEnd(start, end));
  // §12: a pass to a receiver who leaves in the same phase is not allowed.
  if (phase.exit?.includes(ball.to)) err(`${path}.to`, it.coherence.receiverExits(ball.to));
}
