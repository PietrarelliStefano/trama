/**
 * A match summary from a file (`match-analysis/1`, docs/MATCH_TRAIN_COLLEGAMENTO.md §4), for when Trama Match is
 * not linked yet: the file may name the principles instead of giving their ids, and leave the team out. Pure:
 * gives the payload for `submit_match_analysis` and the principles it could not find.
 */
import { matchAnalysisSchema, type MatchAnalysisPayload } from "@trama/contracts";

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").trim().replace(/\s+/g, " ").toLowerCase();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function resolveAnalysisFile(
  raw: unknown,
  ctx: { teamId: string; principles: readonly { id: string; name: string }[]; newId: () => string },
): { payload: MatchAnalysisPayload; unknown: string[] } | null {
  const d = raw as Record<string, unknown> | null;
  if (!d || typeof d !== "object" || d.schema !== "match-analysis/1" || !Array.isArray(d.findings)) return null;
  const byName = new Map(ctx.principles.map((p) => [fold(p.name), p.id]));
  const ids = new Set(ctx.principles.map((p) => p.id));
  const unknown: string[] = [];
  const findings: unknown[] = [];
  for (const f of d.findings as Record<string, unknown>[]) {
    const { principle, principle_name, principle_id, ...rest } = f ?? {};
    const name = typeof principle === "string" ? principle : typeof principle_name === "string" ? principle_name : "";
    const id = typeof principle_id === "string" && ids.has(principle_id) ? principle_id : byName.get(fold(name));
    if (!id) {
      unknown.push(name || String(principle_id ?? "?"));
      continue;
    }
    findings.push({ minutes: [], total_seconds: 0, ...rest, principle_id: id });
  }
  const parsed = matchAnalysisSchema.safeParse({
    event_id: null,
    competition: null,
    score_for: null,
    score_against: null,
    app_version: "file",
    ...d,
    client_id: typeof d.client_id === "string" && UUID.test(d.client_id) ? d.client_id : ctx.newId(),
    team_id: ctx.teamId,
    findings,
  });
  return parsed.success ? { payload: parsed.data, unknown: [...new Set(unknown)] } : null;
}
