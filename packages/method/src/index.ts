/** Pure logic of Trama Train (from TrainMind classic, same results: fixtures/classic-golden.json). */
export { dailyLoads, MATCH_MINUTES, monotony, PLANNED_MATCH_RPE, weekSummary } from "./load";
export type { LoadSession, LoadWeek } from "./load";
export { addDays, daysForSlots, fromIsoWeekday, isoWeek, MD_INFO, mdLabel, mondayOf, normMd } from "./md";
export type { MdInfo, MdLabel, Weekday } from "./md";
export {
  BASE_DRILLS,
  classicExercise,
  drillCopy,
  ensureFinalGame,
  finalGame,
  fitDurations,
  templateSession,
  templateSessionFor,
  TEMPLATES,
  templateWeek,
  warmUp,
} from "./session";
export type { Exercise, ExercisePhase, LibraryDrill, PlannedSession, SessionOptions, WeekSettings } from "./session";
export {
  groupMembers,
  groupMinutes,
  groupOfPlayer,
  mainOf,
  MAX_EXTRA_GROUPS,
  migrateSessionDoc,
  migrateSessionDocV2,
  TEAMS_MODES,
  teamsModeOf,
  playerMinutes,
  readSessionDoc,
  sessionDoc,
  sessionDocOf,
  weekChange,
  weekLoads,
  weekMdLabels,
} from "./week";
export type {
  GroupKind,
  SessionDoc,
  SessionDocV1,
  SessionDocV2,
  SessionDocV3,
  SessionGroup,
  SessionTeam,
  TeamsMode,
  WeekEvent,
} from "./week";
export { hooper, loadRatio, readiness, READINESS_V1 } from "./readiness";
export type { Readiness, ReadinessColor, ReadinessReason, WellnessEntry } from "./readiness";
export { coverage, cycleOf, GAME_PHASES, principlesOf, proposeCycles, seasonDates } from "./season";
export type { CoverageRow, CycleRef, GamePhase, PrincipleRef } from "./season";
export { mdOffset, suggestDrills } from "./suggest";
export type { DrillTags, SuggestContext, SuggestDrill, SuggestReason, Suggestion } from "./suggest";
export {
  calendarWeekMd,
  compressedLoadCap,
  compressedType,
  mdFromMatches,
  overCompressedCap,
  plannedWeekMd,
  weekMatchDates,
  type MatchDayChoice,
} from "./compressed";
export { proposeGroups, recoveryReason } from "./groups";
export type { GroupPlayer, GroupProposal, GroupWarning, RecoveryReason } from "./groups";
export { compareEvaluations, playerSummary } from "./player";
export type { Criterion, PlayerSummary, SummaryInput } from "./player";
export { buildSeasonTemplate, readSeasonTemplate, templateCycles } from "./seasonTemplate";
export type { SeasonTemplateV1 } from "./seasonTemplate";
export {
  AI_RULES,
  DEFAULT_PROFILE,
  DEFAULT_SPACES,
  EMPTY_WEEK_PLAN,
  IDEA_OUTCOMES,
  phasesByPriority,
  PRIORITIES,
  profileFromTrainMind,
  readProfile,
  timeOfDay,
  readReview,
  readWeekPlan,
  SPACE_TYPES,
  SYSTEM_STAGES,
  weekFromTrainMind,
} from "./profile";
export type {
  AiRule,
  GameSystem,
  IdeaOutcome,
  MatchReview,
  PhaseIntent,
  Priority,
  ReviewAnalysis,
  SpaceType,
  SystemStage,
  TrainProfile,
  WeekPlan,
} from "./profile";
export { latestPerMatch, MATCH_THRESHOLDS, matchProblems, principleTrend, seenInMatches } from "./matchLink";
export type { AnalysedMatch, MatchThresholds, PrincipleSeen, TrendPoint } from "./matchLink";
export { competitionsOf, seasonStats } from "./seasonStats";
export type { PlayerSeason, SeasonStats, SeasonStatsInput, TeamResult, TeamSeason } from "./seasonStats";
