/**
 * BoardMind engine: pure TypeScript, no DOM (docs/BOARDMIND_PROGETTAZIONE.md §4–5).
 * Interpolation and `sceneAt` arrive in the next block of phase 0.
 */

/** Current version of the BoardDoc format. */
export const BOARD_SCHEMA = "board/1" as const;

/** Standard full pitch, in metres. */
export const FULL_PITCH = { w: 105, h: 68 } as const;

export type * from "./types";
export * from "./schema";
export { LIMITS } from "./limits";
export {
  assertBoard,
  BoardValidationError,
  documentBytes,
  formatIssue,
  totalDuration,
  validateBoard,
} from "./validate";
export type { BoardIssue, ValidationResult } from "./validate";
export {
  applyMigrations,
  BoardFormatError,
  BoardVersionTooNewError,
  CURRENT_VERSION,
  isVersionTooNewError,
  migrate,
  MIGRATIONS,
  parseBoard,
  readVersion,
  serializeBoard,
} from "./migrate";
export type { Migration, RawBoard } from "./migrate";
export { createBoard, DEFAULT_HOLD } from "./create";
export type { CreateBoardOptions } from "./create";
