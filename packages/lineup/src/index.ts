/** Pure logic of teams and line-ups for Trama Train and Squad (from TrainMind classic, same results). */
export { attendanceRate, expectedCounts, parseTeams } from "./counts";
export type { TeamSizes } from "./counts";
export { it as lineupStrings } from "./it";
export { categoriesOf, coverage, needsOf, needTotal, POSITION_CATEGORIES, slotsOf } from "./positions";
export type { Category, Foot, LineupPlayer, Need, Role, Slot, Weights } from "./positions";
export { mulberry32 } from "./random";
export {
  balanceCost,
  isMatchEve,
  optimize,
  proposeFormation,
  proposeSessionTeams,
  proposeStarters,
  sessionSystems,
} from "./teams";
export type { Random, SplitTeam, StartersSplit } from "./teams";
