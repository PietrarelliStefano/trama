/**
 * The POST of the form at /invito (docs/BETA_INVITO.md §10): checks the fields, asks the database (`request_invite`, public
 * key) with the fingerprint of the visitor's IP, and answers with a page. Never cached; a robot that filled the hidden field
 * gets «Sei in lista» and nothing is saved. Pure apart from the data source: the function, the local preview and the tests
 * call it.
 */
import { createHash } from "node:crypto";
import type { ReactNode } from "react";
import type { SiteData } from "../data";
import { renderDocument, type Assets } from "../html";
import { parseInvite } from "../invite";
import { it } from "../it";
import { InviteDone, InviteFormPage } from "../pages/invite";
import type { Reply } from "./respond";

const t = it.invite;
const HEADERS = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

/** At most this much of the form is read (the fields are small; anything larger is not a person). */
export const INVITE_BODY_MAX = 8 * 1024;

/**
 * The visitor's IP as Vercel passes it (the first address of `x-forwarded-for`, else `x-real-ip`); the local preview has
 * neither and uses the socket's.
 */
export function clientIp(headers: Record<string, string | string[] | undefined>, socket?: string): string {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return one(headers["x-forwarded-for"])?.split(",")[0]?.trim() || one(headers["x-real-ip"])?.trim() || socket || "";
}

/** sha256 of the IP with the site's pepper (`SITE_IP_PEPPER`): the database never sees the address. */
export const clientHash = (ip: string, pepper: string): string =>
  createHash("sha256").update(`${ip}\n${pepper}`).digest("hex");

const page = (status: number, title: string, body: ReactNode, assets: Assets): Reply => ({
  status,
  headers: HEADERS,
  body: renderDocument({ title, description: t.description, path: "/invito", noindex: true }, body, assets),
});

/** `hash`: the visitor's fingerprint, `null` when the site has no pepper (the request cannot be limited, so it is refused). */
export async function inviteReply(body: string, hash: string | null, data: SiteData, assets: Assets): Promise<Reply> {
  const parsed = parseInvite(body);
  if (parsed.kind === "robot") return page(200, t.doneTitle, <InviteDone email={parsed.form.email} />, assets);
  if (parsed.kind === "invalid")
    return page(400, t.title, <InviteFormPage form={parsed.form} problems={parsed.problems} />, assets);
  const again = (status: number, message: string) =>
    page(status, t.title, <InviteFormPage form={parsed.form} message={message} />, assets);
  if (!hash) return again(503, t.unavailable);
  let result;
  try {
    result = await data.requestInvite({ ...parsed.request, clientHash: hash });
  } catch {
    return again(503, t.unavailable);
  }
  if (!result.ok) return again(result.limited ? 429 : 503, result.limited ? t.limited : t.unavailable);
  return page(200, t.doneTitle, <InviteDone email={parsed.request.email} />, assets);
}
