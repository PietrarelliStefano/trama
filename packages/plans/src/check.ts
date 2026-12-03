/** Consistency of the catalog: what the generated migration and the database rely on. */
import { FREE_GRANTS, LIMITS, MODULES, PRODUCTS, TIERS, type Grant, type Module, type Tier } from "./catalog";

const KEY = /^[a-z][a-z0-9_]*$/;
/** A Paddle price id. */
const PRICE = /^pri_[a-z0-9]+$/;

/** Problems of the catalog, in Italian; empty when it is consistent. */
export function catalogProblems(catalog = { freeGrants: FREE_GRANTS, products: PRODUCTS, limits: LIMITS }): string[] {
  const out: string[] = [];
  const granted = new Set<string>();
  const grant = (g: Grant, where: string) => {
    if (!MODULES.includes(g.module)) out.push(`${where}: modulo sconosciuto «${g.module}»`);
    if (!TIERS.includes(g.tier)) out.push(`${where}: livello sconosciuto «${g.tier}»`);
    granted.add(`${g.module}/${g.tier}`);
  };
  const free = new Set<Module>();
  for (const g of catalog.freeGrants) {
    if (free.has(g.module)) out.push(`diritti gratuiti: «${g.module}» due volte`);
    free.add(g.module);
    grant(g, "diritti gratuiti");
  }
  const ids = new Set<string>();
  const prices = new Map<string, string>();
  for (const p of catalog.products) {
    if (ids.has(p.id)) out.push(`prodotto «${p.id}» due volte`);
    ids.add(p.id);
    const mods = new Set<Module>();
    for (const g of p.grants) {
      if (mods.has(g.module)) out.push(`prodotto «${p.id}»: modulo «${g.module}» due volte`);
      mods.add(g.module);
      grant(g, `prodotto «${p.id}»`);
    }
    if (!p.grants.length) out.push(`prodotto «${p.id}»: non concede nulla`);
    for (const [env, list] of Object.entries(p.paddle ?? {}))
      for (const price of list ?? []) {
        if (!PRICE.test(price)) out.push(`prodotto «${p.id}»: prezzo ${env} non valido «${price}»`);
        const owner = prices.get(price);
        if (owner && owner !== p.id) out.push(`prezzo «${price}» in due prodotti («${owner}», «${p.id}»)`);
        if (owner === p.id) out.push(`prodotto «${p.id}»: prezzo «${price}» due volte`);
        prices.set(price, p.id);
      }
  }
  for (const m of MODULES)
    for (const t of TIERS) {
      const limits = catalog.limits[m]?.[t as Tier];
      if (granted.has(`${m}/${t}`) && !limits) out.push(`limiti mancanti per ${m}/${t}, che un piano concede`);
      for (const [k, v] of Object.entries(limits ?? {})) {
        if (!KEY.test(k)) out.push(`${m}/${t}: chiave non valida «${k}»`);
        if (typeof v === "number" && (!Number.isInteger(v) || v < -1))
          out.push(`${m}/${t}: «${k}» deve essere un intero ≥ -1`);
      }
    }
  // The same keys in every tier of a module, so that a change of plan never loses a limit.
  for (const m of MODULES) {
    const tiers = Object.entries(catalog.limits[m] ?? {});
    const keys = tiers.map(([, l]) =>
      Object.keys(l ?? {})
        .sort()
        .join(","),
    );
    if (new Set(keys).size > 1) out.push(`${m}: i livelli non hanno le stesse chiavi`);
  }
  return out;
}
