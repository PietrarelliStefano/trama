/**
 * What the page of the plans reads and asks beyond the rights (docs/PIANO_VENDITA.md V3, V5): the organisation's
 * subscription (RLS: only its owners see it) and the address of Paddle's customer portal.
 */
import { core, supabase } from "../store";

export interface SubscriptionInfo {
  productId: string;
  status: string;
  periodEnd: string | null;
  cancelAt: string | null;
}

/** The latest subscription of the organisation, or null (nothing bought, not an owner, or no account backend). */
export async function latestSubscription(orgId: string): Promise<SubscriptionInfo | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("subscriptions")
    .select("product_id, status, current_period_end, cancel_at")
    .eq("org_id", orgId)
    .order("updated_at", { ascending: false })
    .limit(1);
  if (error || !data?.[0]) return null;
  const r = data[0] as {
    product_id: string;
    status: string;
    current_period_end: string | null;
    cancel_at: string | null;
  };
  return { productId: r.product_id, status: r.status, periodEnd: r.current_period_end, cancelAt: r.cancel_at };
}

/** Whether the signed-in user owns the organisation: only owners buy (TRAINMIND_SCORPORO §12.3). */
export async function isOwner(orgId: string, userId: string | null): Promise<boolean> {
  const members = await core.listMembers(orgId);
  // Without an account backend the memory archive's user is the owner of its organisation.
  return members.some((m) => m.role === "owner" && m.teamId === null && (userId === null || m.userId === userId));
}

/** The address of Paddle's customer portal for the organisation's subscription. */
export async function portalUrl(orgId: string): Promise<string> {
  const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : undefined;
  const r = await fetch("/api/billing/portal", {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ org_id: orgId }),
  });
  const body = (await r.json().catch(() => ({}))) as { url?: string };
  if (!r.ok || !body.url) throw new Error(`portal ${r.status}`);
  return body.url;
}
