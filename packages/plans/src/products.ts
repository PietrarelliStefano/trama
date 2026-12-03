/** Products sold on the Merchant of Record and their Paddle prices (docs/PIANO_VENDITA.md V1). */
import { PRODUCTS, type MorEnv, type Product } from "./catalog";

/** The product a Paddle price belongs to, in any environment (price ids are unique across sandbox and production). */
export function productOfPrice(priceId: string, products: readonly Product[] = PRODUCTS): Product | null {
  return products.find((p) => Object.values(p.paddle).some((list) => list?.includes(priceId))) ?? null;
}

/** The price to open at checkout for a product in an environment (the first one listed), or null if it has none. */
export function priceOf(productId: string, env: MorEnv, products: readonly Product[] = PRODUCTS): string | null {
  return products.find((p) => p.id === productId)?.paddle[env]?.[0] ?? null;
}
