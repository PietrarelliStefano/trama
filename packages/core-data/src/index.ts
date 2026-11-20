/** Trama core (docs/TRAINMIND_SCORPORO.md §5): types, checks and Supabase access with RLS. */
export { dayOf, statusOn, unavailableOn } from "./availability";
export { it as coreStrings } from "./it";
export { MemoryCoreData } from "./memory";
export type { CoreApi } from "./memory";
export { CoreData, coreError } from "./supabase";
export { applyContent, applyImport, compareImport, planImport, readImported } from "./trainmind";
export type { ImportComparison, Imported, ImportPlan, TrainMindBackup } from "./trainmind";
export {
  attendanceFromRow,
  entitlementFromRow,
  sessionFromRow,
  principleFromRow,
  seasonFromRow,
  cycleFromRow,
  drillFromRow,
  consentFromRow,
  wellnessFromRow,
  availabilityFromRow,
  EDITOR_ROLES,
  eventFromRow,
  memberFromRow,
  orgFromRow,
  playerFromRow,
  playerName,
  ROLES,
  STAFF_FUNCTIONS,
  STAFF_ROLES,
  teamFromRow,
} from "./types";
export type {
  Attendance,
  AttendanceStatus,
  Availability,
  AvailabilityStatus,
  CalendarEvent,
  Entitlement,
  EventKind,
  Foot,
  MatchInfo,
  Member,
  Org,
  OrgKind,
  Player,
  Role,
  StaffFunction,
  Team,
  TrainSession,
  Consent,
  ConsentKind,
  Wellness,
  Drill,
  Principle,
  Season,
  Cycle,
  GamePhase,
} from "./types";
export {
  attendanceInput,
  availabilityInput,
  check,
  eventInput,
  playerInput,
  sessionInput,
  teamInput,
  wellnessInput,
  drillInput,
  principleInput,
  seasonInput,
  cycleInput,
} from "./validate";
export type {
  AttendanceInput,
  AvailabilityInput,
  EventInput,
  PlayerInput,
  SessionInput,
  TeamInput,
  WellnessInput,
  DrillInput,
  PrincipleInput,
  SeasonInput,
  CycleInput,
} from "./validate";
