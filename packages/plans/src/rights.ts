/** Small helpers shared by the app and the server functions (the database decides; these only read). */
import type { LimitValue, Tier } from "./catalog";

/** free < pro < club (the database orders tiers the same way: private.tier_rank). */
export const tierRank = (tier: Tier): number => ({ free: 1, pro: 2, club: 3 })[tier];

/** -1 = unlimited. */
export const isUnlimited = (v: LimitValue | null | undefined) => v === -1;

/** Whether `used + 1` stays within a numeric limit (unlimited or missing limits never block here). */
export function withinLimit(limit: LimitValue | null | undefined, used: number): boolean {
  if (typeof limit !== "number" || limit === -1) return true;
  return used < limit;
}
