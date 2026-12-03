/**
 * Paddle.js in the app (docs/PIANO_VENDITA.md V3): the overlay checkout and the prices Paddle computes for the buyer's
 * country. Selling is on only with VITE_PADDLE_ENV (sandbox | production) and VITE_PADDLE_CLIENT_TOKEN, both from
 * Vercel's variables: without them nothing of this runs and no script is loaded. Paddle.js comes from Paddle's CDN
 * (it cannot be self-hosted): loaded only when a page of the plans opens.
 */
import type { MorEnv, Product } from "@trama/plans";
import { supabase } from "../store";

/** The environment of the sale, or null = selling off. */
export function billingEnv(): MorEnv | null {
  const env = import.meta.env.VITE_PADDLE_ENV as string | undefined;
  if ((env === "sandbox" || env === "production") && import.meta.env.VITE_PADDLE_CLIENT_TOKEN) return env;
  // Browser tests only, without an account backend (never in production, which always has one).
  if (!supabase && typeof localStorage !== "undefined") {
    try {
      if (localStorage.getItem("trama.memory.paddle") === "sandbox") return "sandbox";
    } catch {
      // Storage blocked: selling stays off.
    }
  }
  return null;
}

export const sellingOn = (): boolean => billingEnv() !== null;

/**
 * The price to open for a product in the current environment. Browser tests only, without an account backend: a price
 * from localStorage `trama.memory.paddle.prices` ({ "<product id>": "pri_…" }) when the catalog has none yet.
 */
export function checkoutPrice(product: Product | null): string | null {
  const env = billingEnv();
  if (!env || !product) return null;
  const listed = product.paddle[env]?.[0];
  if (listed) return listed;
  if (supabase) return null;
  try {
    const raw = localStorage.getItem("trama.memory.paddle.prices");
    return raw ? ((JSON.parse(raw) as Record<string, string>)[product.id] ?? null) : null;
  } catch {
    return null;
  }
}

export const PADDLE_SCRIPT = "https://cdn.paddle.com/paddle/v2/paddle.js";

/** What Paddle.js sends to the event callback (only the fields the app reads). */
export interface PaddleEvent {
  name?: string;
  data?: { transaction_id?: string; status?: string } | null;
}

export interface CheckoutOptions {
  priceId: string;
  orgId: string;
  userId: string;
  email?: string;
}

/** A price as Paddle shows it to this buyer (taxes of the country included). */
export interface PriceLabel {
  priceId: string;
  total: string;
}

/** The part of Paddle.js the app uses. */
interface PaddleJs {
  Environment: { set(env: string): void };
  Initialize(options: { token: string; eventCallback?: (e: PaddleEvent) => void }): void;
  Checkout: { open(options: Record<string, unknown>): void };
  PricePreview(request: { items: { priceId: string; quantity: number }[] }): Promise<{
    data?: { details?: { lineItems?: { price?: { id?: string }; formattedTotals?: { total?: string } }[] } };
  }>;
}

declare global {
  interface Window {
    Paddle?: PaddleJs;
  }
}

let listener: ((e: PaddleEvent) => void) | null = null;
let ready: Promise<PaddleJs> | null = null;

/** Loads and initialises Paddle.js once. */
export function loadPaddle(): Promise<PaddleJs> {
  const env = billingEnv();
  if (!env) return Promise.reject(new Error("vendita spenta"));
  ready ??= new Promise<PaddleJs>((resolve, reject) => {
    const init = () => {
      const p = window.Paddle;
      if (!p) return reject(new Error("Paddle.js non disponibile"));
      if (env === "sandbox") p.Environment.set("sandbox");
      p.Initialize({
        token: (import.meta.env.VITE_PADDLE_CLIENT_TOKEN as string | undefined) ?? "test_token",
        eventCallback: (e) => listener?.(e),
      });
      resolve(p);
    };
    if (window.Paddle) return init();
    const s = document.createElement("script");
    s.src = PADDLE_SCRIPT;
    s.async = true;
    s.onload = init;
    s.onerror = () => reject(new Error("Paddle.js non raggiungibile"));
    document.head.append(s);
  }).catch((e: Error) => {
    ready = null;
    throw e;
  });
  return ready;
}

/**
 * Opens the overlay checkout for a price. The organisation goes in `customData`: the webhook links the purchase to it
 * (never through the email: a user can be in several organisations, TRAINMIND_SCORPORO §12.5). `onEvent` receives the
 * checkout's events until the next checkout replaces it.
 */
export async function openCheckout(options: CheckoutOptions, onEvent: (e: PaddleEvent) => void): Promise<void> {
  const paddle = await loadPaddle();
  listener = onEvent;
  paddle.Checkout.open({
    items: [{ priceId: options.priceId, quantity: 1 }],
    ...(options.email ? { customer: { email: options.email } } : {}),
    customData: { org_id: options.orgId, user_id: options.userId },
    settings: { displayMode: "overlay", locale: "it", allowLogout: false },
  });
}

/** The prices for this buyer, as Paddle computes them; an empty list when Paddle cannot answer. */
export async function priceLabels(priceIds: string[]): Promise<PriceLabel[]> {
  if (!priceIds.length) return [];
  try {
    const paddle = await loadPaddle();
    const r = await paddle.PricePreview({ items: priceIds.map((priceId) => ({ priceId, quantity: 1 })) });
    return (r.data?.details?.lineItems ?? []).flatMap((l) =>
      l.price?.id && l.formattedTotals?.total ? [{ priceId: l.price.id, total: l.formattedTotals.total }] : [],
    );
  } catch {
    return [];
  }
}
