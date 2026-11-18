/**
 * BoardMind engine: pure TypeScript, no DOM.
 * Model, validation, migrations, interpolation and `sceneAt` arrive in phase 0
 * (docs/BOARDMIND_PROGETTAZIONE.md §4–5).
 */

/** Current version of the BoardDoc format. */
export const BOARD_SCHEMA = "board/1" as const;

/** Standard full pitch, in metres. */
export const FULL_PITCH = { w: 105, h: 68 } as const;
