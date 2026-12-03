/**
 * Deletes the files of the session clips (docs/PIANO_GIOCATORI.md §6): those expired (60 days after the session) and
 * those whose row is gone (deleted by the staff, or with the session). Daily Vercel cron, `Authorization: Bearer
 * CRON_SECRET`. It reads the list with the secret key (`clips_expired`, the only caller), removes the files through the
 * Storage API and confirms with `clips_purged`, which removes the rows. Without the variables it answers 503.
 */
import type { IncomingMessage, ServerResponse } from "node:http";

const supabaseUrl = () => process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;

function reply(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(body));
}

function headers(): Record<string, string> {
  const key = process.env.SUPABASE_SECRET_KEY!;
  return {
    apikey: key,
    // The old service_role keys are JWTs and go in Authorization too; the new secret keys only in apikey.
    ...(key.startsWith("eyJ") ? { authorization: `Bearer ${key}` } : {}),
    "content-type": "application/json",
  };
}

/** One round: list, delete the files, confirm. Pure apart from `fetchFn`, for the test. */
export async function purge(base: string, fetchFn: typeof fetch = fetch): Promise<{ removed: number }> {
  const listed = await fetchFn(`${base}/rest/v1/rpc/clips_expired`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ p_limit: 500 }),
  });
  if (!listed.ok) throw new Error(`database ${listed.status}`);
  const paths = (await listed.json()) as string[];
  if (!paths.length) return { removed: 0 };
  // Missing files are not an error: the Storage API skips them.
  const removed = await fetchFn(`${base}/storage/v1/object/session-clips`, {
    method: "DELETE",
    headers: headers(),
    body: JSON.stringify({ prefixes: paths }),
  });
  if (!removed.ok) throw new Error(`storage ${removed.status}`);
  const done = await fetchFn(`${base}/rest/v1/rpc/clips_purged`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ p_paths: paths }),
  });
  if (!done.ok) throw new Error(`database ${done.status}`);
  return { removed: paths.length };
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "GET" && req.method !== "POST") return reply(res, 405, { error: "method" });
  // Names only, never values.
  const missing = [
    ...["CRON_SECRET", "SUPABASE_SECRET_KEY"].filter((k) => !process.env[k]),
    ...(supabaseUrl() ? [] : ["VITE_SUPABASE_URL"]),
  ];
  if (missing.length) return reply(res, 503, { error: "not_configured", missing });
  if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`)
    return reply(res, 401, { error: "unauthorized" });
  try {
    return reply(res, 200, await purge(supabaseUrl()!));
  } catch (e) {
    return reply(res, 502, { error: (e as Error).message });
  }
}
