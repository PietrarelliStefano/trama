/** Plans of Trama: catalog, rights per module and limits (docs/TRAINMIND_SCORPORO.md §12). */
export { FREE_GRANTS, LIMITS, MODULES, PRODUCTS, TIERS } from "./catalog";
export type { Grant, LimitValue, Limits, Module, Product, Tier } from "./catalog";
export { catalogProblems } from "./check";
export { tierRank, isUnlimited, withinLimit } from "./rights";
