import { describe, expect, it } from "vitest";
import { resolveAnalysisFile } from "./matchImport";

const P1 = "6f1c1b1e-0000-4000-8000-000000000003";
const ctx = {
  teamId: "6f1c1b1e-0000-4000-8000-000000000002",
  principles: [{ id: P1, name: "Riaggressione" }],
  newId: () => "6f1c1b1e-0000-4000-8000-0000000000aa",
};

describe("match summary from a file", () => {
  it("finds principles by name, fills what Match would send and reports the unknown ones", () => {
    const r = resolveAnalysisFile(
      {
        schema: "match-analysis/1",
        opponent: "Avversaria",
        played_on: "2026-11-14",
        analyzed_minutes: 90,
        findings: [
          { principle: "  riaggressióne ", outcome: "negative", clip_count: 6 },
          { principle: "Sconosciuto", outcome: "negative", clip_count: 2 },
        ],
      },
      ctx,
    )!;
    expect(r.unknown).toEqual(["Sconosciuto"]);
    expect(r.payload).toMatchObject({
      team_id: ctx.teamId,
      client_id: ctx.newId(),
      event_id: null,
      app_version: "file",
    });
    expect(r.payload.findings).toEqual([
      { principle_id: P1, outcome: "negative", clip_count: 6, total_seconds: 0, minutes: [] },
    ]);
  });

  it("refuses other files and anything beyond the counts", () => {
    expect(resolveAnalysisFile({ schema: "altro" }, ctx)).toBeNull();
    expect(
      resolveAnalysisFile(
        {
          schema: "match-analysis/1",
          opponent: "A",
          played_on: "2026-11-14",
          analyzed_minutes: 90,
          findings: [],
          players: ["x"],
        },
        ctx,
      ),
    ).toBeNull();
  });
});
