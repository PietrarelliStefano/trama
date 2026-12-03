/**
 * BoardDoc migrations (docs/BOARDMIND_PROGETTAZIONE.md §4.5).
 * `MIGRATIONS[n]` turns a `board/n` document into `board/n+1`. Migrations are only ever
 * appended, never modified: a document saved years ago must still open the same way.
 */
import { it } from "./it";
import type { BoardDoc } from "./types";
import { assertBoard } from "./validate";

/** Latest version of the format this build understands. */
export const CURRENT_VERSION = 4;

export type RawBoard = Record<string, unknown>;
export type Migration = (doc: RawBoard) => RawBoard;

/** Registry of migrations, keyed by the version they start from. */
export const MIGRATIONS: Readonly<Record<number, Migration>> = Object.freeze({
  /**
   * board/1 → board/2 (19/11/2026, §16): board/2 only adds optional fields (labels, photo, size,
   * colour, connect, stripes, dash gap, arrow shadow, checker surface, spotlight style, draw-in
   * reveal), so a board/1 document is already a valid board/2 one once the version changes.
   */
  1: (doc) => ({ ...doc, schema: "board/2" }),
  /**
   * board/2 → board/3 (23/11/2026): board/3 only adds the optional camera of a phase, so a board/2 document
   * (Trama Match writes them) is a valid board/3 one once the version changes.
   */
  2: (doc) => ({ ...doc, schema: "board/3" }),
  /**
   * board/3 → board/4 (03/12/2026, identity 3.0): board/4 only adds the `trama` surface, so a board/3 document is
   * a valid board/4 one once the version changes and keeps its own surface (saved boards keep their look).
   */
  3: (doc) => ({ ...doc, schema: "board/4" }),
});

/** The document comes from a newer version of the app: open it read-only and ask to update. */
export class BoardVersionTooNewError extends Error {
  readonly code = "BOARD_VERSION_TOO_NEW";
  readonly version: number;
  readonly supported: number;
  constructor(version: number, supported: number) {
    super(it.migrate.tooNew(version, supported));
    this.name = "BoardVersionTooNewError";
    this.version = version;
    this.supported = supported;
  }
}

/** The input is not a BoardDoc at all (no object, no `board/n` schema, or broken JSON). */
export class BoardFormatError extends Error {
  readonly code = "BOARD_FORMAT_UNKNOWN";
  constructor(message: string) {
    super(message);
    this.name = "BoardFormatError";
  }
}

export function isVersionTooNewError(e: unknown): e is BoardVersionTooNewError {
  return e instanceof BoardVersionTooNewError;
}

/** Reads `n` from `schema: "board/n"`; throws `BoardFormatError` if the input is not a board. */
export function readVersion(input: unknown): number {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new BoardFormatError(it.migrate.notAnObject);
  }
  const schema = (input as RawBoard).schema;
  const match = typeof schema === "string" ? /^board\/([1-9]\d*)$/.exec(schema) : null;
  if (!match?.[1]) throw new BoardFormatError(it.migrate.unknownFormat(schema));
  return Number(match[1]);
}

/**
 * Brings a raw document up to `target` through `registry`, without validating it.
 * Exported with injectable parameters so the chain can be tested before a real migration exists.
 */
export function applyMigrations(
  input: unknown,
  registry: Readonly<Record<number, Migration>> = MIGRATIONS,
  target: number = CURRENT_VERSION,
): RawBoard {
  let version = readVersion(input);
  if (version > target) throw new BoardVersionTooNewError(version, target);
  let doc = input as RawBoard;
  while (version < target) {
    const step = registry[version];
    if (!step) throw new BoardFormatError(it.migrate.missingMigration(version));
    doc = step(doc);
    version++;
    if (readVersion(doc) !== version) {
      throw new BoardFormatError(it.migrate.unknownFormat(doc.schema));
    }
  }
  return doc;
}

/**
 * `migrate(doc) → BoardDoc`: any `board/n` up to the current version, migrated and validated.
 * Throws `BoardVersionTooNewError`, `BoardFormatError` or `BoardValidationError`.
 */
export function migrate(input: unknown): BoardDoc {
  return assertBoard(applyMigrations(input));
}

/** Parses a JSON string and migrates it: the way to load a saved board. */
export function parseBoard(json: string): BoardDoc {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new BoardFormatError(it.migrate.invalidJson);
  }
  return migrate(data);
}

/** Serialises a board for saving. */
export function serializeBoard(doc: BoardDoc): string {
  return JSON.stringify(doc);
}
