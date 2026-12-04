/**
 * The administrator's invitations, waiting list and access mode (docs/BETA_INVITO.md, dashboard «Inviti»). Without accounts
 * (development) a few demo rows and nothing saved.
 */
import { supabase } from "../store";
import { rpc, type AccessMode, type Invite, type WaitCategory, type WaitRole, type WaitRow } from "./access";

const demoInvites: Invite[] = [
  {
    email: "allenatore.a@example.test",
    cohort: "ondata-1",
    note: null,
    invitedAt: "2026-12-04T10:00:00Z",
    usedAt: "2026-12-04T18:00:00Z",
    used: true,
  },
  {
    email: "preparatore.b@example.test",
    cohort: "ondata-1",
    note: "dal corso",
    invitedAt: "2026-12-04T10:00:00Z",
    usedAt: null,
    used: false,
  },
  {
    email: "analista.c@example.test",
    cohort: "ondata-2",
    note: null,
    invitedAt: "2026-12-05T09:00:00Z",
    usedAt: null,
    used: false,
  },
];

const demoWaitlist: WaitRow[] = [
  {
    userId: "demo-w1",
    email: "mister.d@example.test",
    role: "coach",
    category: "youth",
    expectation: "Programmare la settimana senza fogli.",
    origin: "ig-reel",
    status: "waiting",
    createdAt: "2026-12-05T08:00:00Z",
    updatedAt: "2026-12-05T08:00:00Z",
  },
  {
    userId: "demo-w2",
    email: "vice.e@example.test",
    role: "assistant",
    category: "grassroots",
    expectation: null,
    origin: null,
    status: "waiting",
    createdAt: "2026-12-05T12:00:00Z",
    updatedAt: "2026-12-05T12:00:00Z",
  },
];

export async function adminInvites(): Promise<Invite[]> {
  if (!supabase) return demoInvites;
  return (await rpc<Invite[] | null>(supabase, "admin_invites")) ?? [];
}

export async function adminInvite(emails: string[], cohort: string, note: string | null) {
  if (!supabase) return { added: emails, existing: [] as string[] };
  return rpc<{ added: string[]; existing: string[] }>(supabase, "admin_invite", {
    p_emails: emails,
    p_cohort: cohort,
    p_note: note,
  });
}

export async function adminUninvite(email: string): Promise<void> {
  if (supabase) await rpc(supabase, "admin_uninvite", { p_email: email });
}

export async function adminWaitlist(role: WaitRole | null, category: WaitCategory | null): Promise<WaitRow[]> {
  if (!supabase)
    return demoWaitlist.filter((w) => (!role || w.role === role) && (!category || w.category === category));
  return (await rpc<WaitRow[] | null>(supabase, "admin_waitlist", { p_role: role, p_category: category })) ?? [];
}

export async function adminWaitlistInvite(userId: string, cohort: string): Promise<void> {
  if (supabase) await rpc(supabase, "admin_waitlist_invite", { p_user: userId, p_cohort: cohort });
}

export async function adminWaitlistDismiss(userId: string): Promise<void> {
  if (supabase) await rpc(supabase, "admin_waitlist_dismiss", { p_user: userId });
}

export async function adminBetaAccess(mode: AccessMode): Promise<void> {
  if (supabase) await rpc(supabase, "admin_beta_access", { p_mode: mode });
}
