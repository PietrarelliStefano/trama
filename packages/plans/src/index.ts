/** Plans of Trama: catalog, rights per module and limits (docs/TRAINMIND_SCORPORO.md §12). */
export { FREE_GRANTS, LIMITS, MODULES, MOR_ENVS, PRODUCTS, TIERS } from "./catalog";
export type { Grant, LimitValue, Limits, Module, MorEnv, Product, Tier } from "./catalog";
export { priceOf, productOfPrice } from "./products";
export { catalogProblems } from "./check";
export { tierRank, isUnlimited, withinLimit } from "./rights";
