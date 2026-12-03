/**
 * BoardMind engine: pure TypeScript, no DOM (docs/BOARDMIND_PROGETTAZIONE.md §4–5).
 */

/** Current version of the BoardDoc format. */
export const BOARD_SCHEMA = "board/4" as const;

/** Standard full pitch, in metres. */
export const FULL_PITCH = { w: 105, h: 68 } as const;

export type * from "./types";
export * from "./schema";
export { LIMITS } from "./limits";
export { assertBoard, BoardValidationError, documentBytes, formatIssue, validateBoard } from "./validate";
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
export { createBoard, DEFAULT_HOLD, DEFAULT_TEAMS, defaultTeam, TRAMA_TEAMS } from "./create";
export type { CreateBoardOptions } from "./create";
export { locate, moveDuration, phaseStart, totalDuration } from "./timeline";
export type { TimelinePoint } from "./timeline";
export { DEFAULT_EASING, ease } from "./easing";
export type { Easing } from "./easing";
export type { Vec } from "./geometry";
export { ballOffset, connectOrder, DEFAULT_REVEAL, sceneAt, stillScene } from "./scene";
export { BALL_OFFSET_RADII } from "./size";
export type { Scene, SceneAnnotation, SceneEntity, SceneOptions, SceneTrail } from "./scene";
export { fromTrainMind, normalizeTrainMindSchema, toTrainMind, TRAINMIND_COLORS } from "./trainmind";
export { autoSchema, type ExerciseText } from "./autoSchema";
export { applySpace, SPACE_KEYS, spaceBoard, spaceLabel, type SpaceKey } from "./spaces";
export { boardFromDraft, type BoardDraft } from "./fromDraft";
export { cameraAt, cameraRect, MIN_FRAME, phaseCameras, type CameraRect } from "./camera";
export type {
  FromTrainMindOptions,
  TrainMindElement,
  TrainMindField,
  TrainMindKind,
  TrainMindSchema,
} from "./trainmind";
export * from "./ops";
export { History, HISTORY_LIMIT } from "./history";
export type { HistoryEntry } from "./history";
export {
  applyFormation,
  boardWithFormations,
  CLEARANCE,
  discRadius,
  FORMATION_KEYS,
  FORMATIONS,
  formationPositions,
} from "./formations";
export type { FormationKey } from "./formations";
