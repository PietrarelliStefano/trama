import { describe, expect, it } from "vitest";
import { jsonSchemas, matchAnalysisSchema, normalizeTag } from "./index";

const ok = {
  schema: "match-analysis/1",
  client_id: "6f1c1b1e-0000-4000-8000-000000000001",
  team_id: "6f1c1b1e-0000-4000-8000-000000000002",
  event_id: null,
  opponent: "Avversaria",
  played_on: "2026-11-15",
  competition: "Juniores Regionale",
  score_for: 2,
  score_against: 1,
  analyzed_minutes: 94,
  app_version: "1.8.0",
  findings: [
    {
      principle_id: "6f1c1b1e-0000-4000-8000-000000000003",
      outcome: "negative",
      clip_count: 6,
      total_seconds: 71,
      minutes: [8, 23, 31, 55, 70, 88],
    },
  ],
};

describe("match-analysis/1", () => {
  it("accepts the example of the design document", () => {
    expect(matchAnalysisSchema.parse(ok).findings).toHaveLength(1);
  });

  it("carries only counts: any other field (names, frames, tracks) is refused", () => {
    expect(matchAnalysisSchema.safeParse({ ...ok, players: ["Nome Cognome"] }).success).toBe(false);
    expect(
      matchAnalysisSchema.safeParse({ ...ok, findings: [{ ...ok.findings[0], frame: "data:image/png" }] }).success,
    ).toBe(false);
    expect(matchAnalysisSchema.safeParse({ ...ok, analyzed_minutes: 0 }).success).toBe(false);
    expect(matchAnalysisSchema.safeParse({ ...ok, schema: "match-analysis/2" }).success).toBe(false);
  });

  it("gives JSON Schemas for Match's engine and normalises tag names", () => {
    const s = jsonSchemas()["match-analysis-1.schema.json"] as { additionalProperties: boolean; required: string[] };
    expect(s.additionalProperties).toBe(false);
    expect(s.required).toContain("client_id");
    expect(normalizeTag("  Perdita   Palla ")).toBe("perdita palla");
  });
});
