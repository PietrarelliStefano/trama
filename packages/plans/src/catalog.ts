/**
 * The catalog of Trama (docs/TRAINMIND_SCORPORO.md §12.2, docs/ARCHITETTURA.md A13 and §4.6): the only
 * place where plans, rights and limits are written. The database receives it through the migration
 * `pnpm plans:sync` generates (plan_limits, plan_free_grants, plan_products).
 *
 * Today only the free plan exists (one user, nothing sold yet: ARCHITETTURA §8). The paid products
 * (Pro, Coach, Club, Match) are added here when they are sold, with their MoR variant ids.
 */

export const MODULES = ["board", "train", "squad", "match"] as const;
export type Module = (typeof MODULES)[number];

/** «club» is a tier (and the name of a plan), never a module (A13). */
export const TIERS = ["free", "pro", "club"] as const;
export type Tier = (typeof TIERS)[number];

export interface Grant {
  module: Module;
  tier: Tier;
}

/** Environments of the Merchant of Record (Paddle): the sandbox for tests, production for real sales. */
export const MOR_ENVS = ["sandbox", "production"] as const;
export type MorEnv = (typeof MOR_ENVS)[number];

/** What is sold on the Merchant of Record (docs/PIANO_VENDITA.md V1). */
export interface Product {
  /** e.g. "trama-coach-monthly". */
  id: string;
  /** Billing period of its prices. */
  interval: "month" | "year";
  /** Price ids on Paddle (`pri_…`) per environment: not secrets, the webhook maps them back to the product. */
  paddle: Partial<Record<MorEnv, string[]>>;
  /** Rights it grants, dependencies already expanded (Coach: train, squad and board). */
  grants: Grant[];
  /** Seats included (Club plans). */
  seats?: number;
  trialDays?: number;
}

/** A limit: a number (-1 = unlimited) or a switch. */
export type LimitValue = number | boolean;
export type Limits = Record<string, LimitValue>;

/**
 * Rights every organisation has from the start, without buying anything. Since 24/11/2026 (Trama for Stefano and a
 * few colleagues, ROADMAP v2): whoever signs in with Google finds Board and Train at once, without being enabled by
 * hand, with the team's base (squad list, calendar, staff). Squad (the match: call-ups, line-up, plan, result,
 * standings) stays out and is given by hand (`entitlements`, source manual). Since 25/11 the AI of Train is in the free
 * plan too, with few monthly credits (`ai_credits_monthly`) and a cap in euro on what the free plan spends in a month
 * (`private.ai_settings`, migration 20261125150000_ai_credits): it spends Stefano's key. When Trama is sold, the free
 * plan goes back to board: free. Since 03/12 (public beta, docs/PIANO_BETA_PUBBLICA.md block 4) new organisations get Train,
 * Squad and Board at the tier `free` with `source = 'beta'` from the database (private.beta_settings), not from this catalog.
 */
export const FREE_GRANTS: readonly Grant[] = [
  { module: "board", tier: "free" },
  { module: "train", tier: "free" },
];

/**
 * Products sold on the MoR (docs/PIANO_VENDITA.md V4): Trama Board Pro, monthly and yearly. The Paddle prices are
 * written here when Stefano creates them (sandbox first, production at V7); a product without prices is in the
 * database but cannot be bought. Whoever buys one keeps the free grants of the other modules.
 */
export const PRODUCTS: readonly Product[] = [
  {
    id: "trama-board-pro-monthly",
    interval: "month",
    paddle: {},
    grants: [{ module: "board", tier: "pro" }],
  },
  {
    id: "trama-board-pro-yearly",
    interval: "year",
    paddle: {},
    grants: [{ module: "board", tier: "pro" }],
  },
];

/**
 * Limits per module and tier. Only the tiers that some plan grants are written: today board/free
 * (BOARDMIND_PROGETTAZIONE §9.3, revised 19/11/2026: generous free plan, small mark on the video) and Train
 * (TRAIN_STAGIONE_E_GIOCATORI §7). Squad and Match get theirs with their paid plans.
 */
export const LIMITS: Readonly<Record<Module, Partial<Record<Tier, Limits>>>> = {
  board: {
    free: {
      boards_max: -1,
      phases_max: 40,
      export_max_height: 1080,
      video_watermark: true,
      pdf_watermark: true,
      svg: false,
      effects: false,
      presentation: false,
      ai_monthly: 3,
    },
    // TRAINMIND_SCORPORO §12.2: no mark, video up to 4K, SVG, effects, presentation, AI boards without a monthly limit.
    pro: {
      boards_max: -1,
      phases_max: 40,
      export_max_height: 2160,
      video_watermark: false,
      pdf_watermark: false,
      svg: true,
      effects: true,
      presentation: true,
      ai_monthly: -1,
    },
  },
  // TRAIN_STAGIONE_E_GIOCATORI §7. The database checks `staff_seats` (22/11/2026) and `ai_credits_monthly` (25/11:
  // credits of the AI per person per month, a question 1, a session 2, a week 4; numbers from the business plan of the
  // launch strategy, TRAINMIND_SCORPORO §12.2); the others are written so that the plans are complete when they are
  // sold. -1 = unlimited.
  train: {
    free: {
      staff_seats: 4,
      player_accounts_max: 35,
      share_links_active_max: 50,
      week_reviews_monthly: 4,
      ai_credits_monthly: 20,
    },
    pro: {
      staff_seats: 4,
      player_accounts_max: 35,
      share_links_active_max: 50,
      week_reviews_monthly: 4,
      ai_credits_monthly: 60,
    },
    club: {
      staff_seats: -1,
      player_accounts_max: -1,
      share_links_active_max: -1,
      week_reviews_monthly: 4,
      ai_credits_monthly: 60,
    },
  },
  squad: {},
  match: {},
};
