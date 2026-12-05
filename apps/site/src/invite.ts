/**
 * Asking for an invitation from the site, without an account (docs/BETA_INVITO.md §10): the form's fields, checked here as
 * the database checks them (`request_invite`, migration 20261205090000_invite_requests), and the fingerprint of the
 * visitor's IP. Pure: the function of the site (server/invite.ts) and the tests use it.
 */
import type { InviteRequest } from "./data";

export const INVITE_PATH = "/invito";

export const ROLES = ["coach", "assistant", "fitness", "analyst", "other"] as const;
export const CATEGORIES = ["grassroots", "youth", "u19", "senior_amateur", "other"] as const;
export const EXPECTATION_MAX = 280;
export const EMAIL_MAX = 254;
/** The hidden field that people do not see and robots fill. */
export const HONEYPOT = "sito_web";

/** The fields as typed (shown again in the form when something is missing). */
export interface InviteForm {
  email: string;
  role: string;
  category: string;
  expectation: string;
  da: string;
  privacy: boolean;
}

export type InviteProblem = "email" | "privacy";

export type Parsed =
  | { kind: "robot"; form: InviteForm }
  | { kind: "invalid"; form: InviteForm; problems: InviteProblem[] }
  | { kind: "ok"; form: InviteForm; request: Omit<InviteRequest, "clientHash"> };

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ORIGIN = /^[a-z0-9][a-z0-9_-]{0,79}$/;

/** The body of the form's POST (`application/x-www-form-urlencoded`). */
export function parseInvite(body: string): Parsed {
  const f = new URLSearchParams(body);
  const text = (name: string, max: number) => (f.get(name) ?? "").trim().slice(0, max);
  const form: InviteForm = {
    email: text("email", EMAIL_MAX + 10).toLowerCase(),
    role: text("role", 20),
    category: text("category", 20),
    expectation: text("expectation", EXPECTATION_MAX),
    da: text("da", 80).toLowerCase(),
    privacy: f.get("privacy") === "on",
  };
  if (text(HONEYPOT, 200)) return { kind: "robot", form };
  const problems: InviteProblem[] = [];
  if (form.email.length > EMAIL_MAX || !EMAIL.test(form.email)) problems.push("email");
  if (!form.privacy) problems.push("privacy");
  if (problems.length) return { kind: "invalid", form, problems };
  const pick = <T extends string>(list: readonly T[], v: string): T | null => (list.includes(v as T) ? (v as T) : null);
  return {
    kind: "ok",
    form,
    request: {
      email: form.email,
      role: pick(ROLES, form.role),
      category: pick(CATEGORIES, form.category),
      expectation: form.expectation || null,
      // `sito` when the visit had no `?da=`; the database turns the rest into its list (`beta_origin_of`).
      origin: ORIGIN.test(form.da) ? form.da : "sito",
    },
  };
}
