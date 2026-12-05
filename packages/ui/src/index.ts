/**
 * Components of the Trama suite (plan 2.0, T3). Import `@trama/ui/ui.css` once in the app, after
 * `@trama/tokens/tokens.css`. Same specification as Trama Match's own `components/` (decision of 23/11).
 */
export {
  AiButton,
  Button,
  ButtonLink,
  cx,
  Field,
  IconButton,
  Input,
  NumberStepper,
  Segmented,
  Switch,
  TextArea,
  TextLink,
} from "./base";
export type { ButtonProps, ButtonVariant, Option } from "./base";
export { Select } from "./Select";
export { DateField } from "./DateField";
export { TimeField } from "./TimeField";
export { dmyToIso, isoToDmy, maskDmy } from "./date";
export { maskHm, parseHm } from "./time";
export { ConfirmDialog, ConflictDialog, useConfirm, useConflict } from "./ConfirmDialog";
export type { ConfirmOptions, ConflictChoice } from "./ConfirmDialog";
export { TextDialog } from "./TextDialog";
export {
  EntryCard,
  EntryPage,
  EntryPitch,
  EntryStage,
  EntryText,
  EntryVeil,
  GoogleButton,
  Payoff,
  Wordmark,
} from "./entry";
export { DropMenu, EventList, EventRow, ProgressRow, ToolBar, ToolBarTitle } from "./toolbar";
export { AssistantDock, ChatBubble, ChatLog, ChatSuggestion, ChatThread } from "./assistant";
export {
  FieldCard,
  FieldClock,
  FieldHead,
  FieldLayout,
  PresenceGrid,
  PresenceTile,
  RpeScale,
  SyncState,
} from "./field";
export type { PresenceStatus } from "./field";
export { Dialog, Drawer, Menu, Sheet, SheetHead, Tabs, ToastProvider, useToast } from "./overlay";
export type { MenuItem, TabItem } from "./overlay";
export {
  AddCard,
  Card,
  CardGrid,
  CardMedia,
  DataTable,
  EmptyState,
  FieldRow,
  InlineForm,
  FormGrid,
  ListRow,
  MediaCard,
  MediaGrid,
  MediaLink,
  NavFooter,
  NavItem,
  NavList,
  Notice,
  PageHeader,
  ProductDot,
  RowList,
  Section,
  SideLayout,
  Split,
  Stack,
  Stat,
  StatGrid,
  Summary,
  TitleInput,
} from "./structure";
export type { Column, Product } from "./structure";
export {
  DrawingThumb,
  DurationBar,
  Facts,
  LineupPitch,
  MatchHero,
  MatchSteps,
  MicrocycleProfile,
  PairBars,
  PitchThumb,
  PlayerNumber,
  SeasonLine,
  ShareBars,
  SparkBars,
  StatusDot,
} from "./football";
export type {
  BarPair,
  DurationSegment,
  MatchStep,
  PitchPlayer,
  ProfileDay,
  SeasonStretch,
  ShareRow,
  Status,
} from "./football";
export { CommandPalette, filterCommands, SaveIndicator } from "./command";
export type { Command, SaveState } from "./command";
export { MonthGrid, monthDays, shiftMonth } from "./MonthGrid";
export { PhoneStrip, Rail, RailGroup, RailItem, RailMark, RailSpacer, RailSwitch, RailTabs, RailTool } from "./rail";
export type { RailColor, RailPage } from "./rail";
export type { MonthEntry } from "./MonthGrid";
export {
  Chip,
  DayAdd,
  DayCard,
  DayCardMark,
  DayCardMeta,
  DayMatch,
  RpeMeter,
  WeekDay,
  WeekGrid,
  WeekStage,
  WeekSwitch,
  WeekSwitchLabel,
} from "./week";
export type { DayKind } from "./week";
export { ActivityStrip, Bars, HeatGrid, Meter, StepTrack } from "./usage";
export type { Bar, TrackStep } from "./usage";
