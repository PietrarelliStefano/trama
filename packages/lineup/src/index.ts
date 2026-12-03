/** Pure logic of teams and line-ups for Trama Train and Squad (from TrainMind classic, same results). */
export { attendanceRate, expectedCounts, parseTeams } from "./counts";
export type { TeamSizes } from "./counts";
export { it as lineupStrings } from "./it";
export {
  ALL_POSITIONS,
  categoriesOf,
  coverage,
  GENERIC_POSITIONS,
  lineupPlayer,
  needsOf,
  needTotal,
  POSITION_CATEGORIES,
  roleOf,
  slotsOf,
} from "./positions";
export type { Category, Foot, LineupPlayer, Need, Role, Slot, Weights } from "./positions";
export { mulberry32 } from "./random";
export {
  balanceCost,
  conditionFactor,
  isMatchEve,
  optimize,
  proposeFormation,
  proposeSessionTeams,
  proposeStarters,
  sessionSystems,
} from "./teams";
export type { ConditionReason, PlayerCondition, Random, SplitTeam, StartersSplit } from "./teams";
export { cautioned, suspensionsDue } from "./discipline";
export type { DisciplineRule, MatchCards, SuspensionDue } from "./discipline";
