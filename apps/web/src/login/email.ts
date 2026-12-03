/**
 * Sign-in with a link by email (docs/PIANO_BETA_PUBBLICA.md, block 2): the pure parts, tested without a browser. The link of
 * the email carries a `token_hash` (template in Supabase, docs/STATO.md «Restano a Stefano»), so it works also when it opens in
 * another browser than the one that asked for it (Instagram → Mail → Safari); the 6-digit code of the same email works inside
 * the in-app browser without leaving it.
 */
import type { EmailOtpType } from "@supabase/supabase-js";

/** A plausible address (the server checks for real): something@something.tld, no spaces. */
export const validEmail = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

/** The 6 digits of the email, from whatever was typed or pasted («123 456», «123-456»). */
export const cleanCode = (typed: string): string => typed.replace(/\D/g, "").slice(0, 6);

const TYPES: readonly EmailOtpType[] = ["email", "magiclink", "signup", "invite", "recovery", "email_change"];

/** What the email's link left in the address: `?token_hash=…&type=email`, or null. */
export function emailCallback(search: string): { tokenHash: string; type: EmailOtpType } | null {
  const params = new URLSearchParams(search);
  const tokenHash = params.get("token_hash");
  if (!tokenHash) return null;
  const type = params.get("type") as EmailOtpType | null;
  return { tokenHash, type: type && TYPES.includes(type) ? type : "email" };
}

/** Seconds before «Rimanda» (Supabase refuses a new email to the same address for 60 s). */
export const RESEND_AFTER = 60;

/** Supabase's English refusals, as a key of `it.email.errors`. */
export function emailErrorKey(message: string): "rate" | "invalid" | "expired" | "disabled" | null {
  if (/rate limit|only request this after|too many/i.test(message)) return "rate";
  if (/token has expired|invalid.*(otp|token)|otp.*(expired|invalid)/i.test(message)) return "expired";
  if (/invalid.*email|email.*invalid|unable to validate email/i.test(message)) return "invalid";
  if (/signups? not allowed|email logins are disabled|provider is not enabled/i.test(message)) return "disabled";
  return null;
}
