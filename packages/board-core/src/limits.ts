/** Format limits (docs/BOARDMIND_PROGETTAZIONE.md §4.5 and §12). */
export const LIMITS = {
  maxEntities: 60,
  maxPhases: 40,
  maxAnnotationsPerPhase: 80,
  /** Total animation length, in seconds. */
  maxTotalDuration: 300,
  /** Serialised document size (UTF-8 JSON), in bytes. */
  maxDocumentBytes: 512 * 1024,
  /** How far entities may stand outside the pitch lines, in metres. */
  outOfPitchMargin: 5,
  /** Above this many players per team the document is valid but gets a warning. */
  playersPerTeamWarning: 11,
  /** Top and bottom labels of a player (§4.1, board/2). */
  maxLabelLength: 18,
  /** Scale of an entity's disc (§4.1, board/2). */
  entitySize: [0.6, 1.6],
} as const;
