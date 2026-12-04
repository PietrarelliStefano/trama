/** Shapes of the beta's functions in the database (docs/BETA_ADMIN.md §4.3). No imports: pure data. */
export interface MyBeta {
  admin: boolean;
  noticeSeen: boolean;
  optedOut: boolean;
  /** Time to ask «Quanto ti mancherebbe Trama?» (P3). */
  survey?: boolean;
}

export type FeedbackKind = "problem" | "idea" | "question" | "other";
export type FeedbackStatus = "new" | "read" | "in_progress" | "done" | "dismissed";

export interface MyFeedback {
  id: string;
  kind: FeedbackKind;
  body: string;
  status: FeedbackStatus;
  admin_reply: string | null;
  created_at: string;
}

export type StepKey = "entered" | "teamReady" | "firstSession" | "firstBoard" | "weekPlanned" | "onField" | "habitual";
export const STEP_KEYS: readonly StepKey[] = [
  "entered",
  "teamReady",
  "firstSession",
  "firstBoard",
  "weekPlanned",
  "onField",
  "habitual",
];
export type Steps = Record<StepKey, string | null>;
export type Device = "phone" | "tablet" | "desktop";
export type UseProduct = "train" | "board" | "squad" | "ai";

/** Where a tester came from (docs/PIANO_BETA_PUBBLICA.md, block 3); null = before the public beta or objected. */
export type Origin = "ig-bio" | "ig-reel" | "tiktok" | "yt" | "sito" | "passaparola" | "invito" | "altro" | "diretto";

export interface TesterRow {
  userId: string;
  name: string;
  email: string;
  cohort: string;
  source: "invited" | "spontaneous";
  status: "active" | "paused" | "left";
  joinedAt: string;
  lastSeen: string | null;
  days: boolean[];
  activeDays: number;
  optedOut: boolean;
  orgs: string[];
  steps: Steps;
  products: UseProduct[];
  devices: Device[];
  feedbackOpen: number;
  errors7: number;
  origin: Origin | null;
  originDetail: string | null;
}

/** The public beta (docs/PIANO_BETA_PUBBLICA.md, block 4): new organisations get the suite until `until`. */
export interface BetaSettings {
  open: boolean;
  /** ISO, or null = no end. */
  until: string | null;
  aiCredits: number;
  orgs: number;
  /** Who can enter (docs/BETA_INVITO.md): the invited only, or anyone. */
  accessMode: "invite" | "open";
  invites: number;
  invitesUsed: number;
  /** People waiting for an invitation (app and site, one per address). */
  waiting: number;
  /** Requests from the site taken in an hour, in all (docs/BETA_INVITO.md §10). */
  requestCap?: number;
}

/** What the AI cost this month (admin_ai_overview, migration 20261125150000_ai_credits). */
export interface AiOverview {
  freeCapEur: number;
  freeSpentEur: number;
  /** First day of the next month (ISO). */
  resets: string;
  /** free, pro, club, admin (and other for the rows before the credits). */
  byPlan: Record<string, { requests: number; users: number; credits: number; costEur: number }>;
}

export interface Overview {
  days: number;
  testers: number;
  active: number;
  activePrev: number;
  newTesters: number;
  activated: number;
  feedbackNew: number;
  feedbackNewByKind: Partial<Record<FeedbackKind, number>>;
  errors24: number;
  errorUsers24: number;
  daily: { day: string; n: number }[];
  products: Record<UseProduct, number>;
  cohorts: { week: string; n: number; cells: (number | null)[] }[];
}

export interface TimelineEvent {
  at: string;
  name: string;
  props: Record<string, unknown>;
  route: string | null;
  device: Device | null;
  session: string;
}

export interface TesterDetail {
  profile: {
    userId: string;
    name: string;
    email: string;
    cohort: string;
    source: "invited" | "spontaneous";
    status: "active" | "paused" | "left";
    note: string | null;
    joinedAt: string;
    noticeSeenAt: string | null;
    optedOutAt: string | null;
    lastSignIn: string | null;
    origin?: Origin | null;
    originDetail?: string | null;
  };
  orgs: {
    id?: string;
    name: string;
    kind: string;
    teams: string[];
    rights: { module: string; tier: string; active: boolean; source?: string }[];
  }[];
  counts: Record<"players" | "events" | "sessions" | "attendance" | "boards" | "exports" | "ai" | "staff", number>;
  steps: Steps;
  heat: { day: string; n: number }[];
  features: { name: string; n: number }[];
  devices: { device: Device; standalone: boolean; n: number }[];
  timeline: TimelineEvent[];
  feedback: {
    id: string;
    kind: FeedbackKind;
    body: string;
    status: FeedbackStatus;
    route: string | null;
    device: Device | null;
    reply: string | null;
    at: string;
  }[];
  errors: { fingerprint: string; message: string; n: number; last: string }[];
}

// ── P2 ──────────────────────────────────────────────────────────────────

export interface InboxItem {
  id: string;
  userId: string;
  name: string;
  kind: FeedbackKind;
  body: string;
  route: string | null;
  version: string | null;
  device: Device | null;
  screenshot: string | null;
  status: FeedbackStatus;
  reply: string | null;
  at: string;
  updatedAt: string;
}

export interface Features {
  testers: number;
  features: { name: string; users: number; total: number; median: number }[];
}

export interface ErrorGroup {
  fingerprint: string;
  message: string;
  n: number;
  users: number;
  versions: string[];
  routes: string[];
  browsers: string[];
  devices: Device[];
  first: string;
  last: string;
  stack: string | null;
  trail: { at: string; name: string; props: Record<string, unknown>; route: string | null }[];
}

export type GrantModule = "board" | "train" | "squad";
export type GrantTier = "free" | "pro" | "club";

// ── P3 ──────────────────────────────────────────────────────────────────

export interface Survey {
  eligible: number;
  answered: number;
  average: number | null;
  distribution: number[];
  answers: { userId: string; name: string; score: number; reason: string | null; at: string }[];
}
