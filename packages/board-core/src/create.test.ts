import { describe, expect, it } from "vitest";
import { field } from "@trama/tokens";
import { createBoard, DEFAULT_HOLD, DEFAULT_TEAMS, defaultTeam, TRAMA_TEAMS } from "./create";
import { boardDocSchemaV2 } from "./schema";
import { ensureTeam } from "./ops";
import { FULL_PITCH } from "./index";
import { parseBoard, serializeBoard } from "./migrate";
import { validateBoard } from "./validate";

describe("createBoard", () => {
  it("creates a valid empty board without warnings", () => {
    const result = validateBoard(createBoard());
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([]);
  });

  it("uses the full pitch and both teams", () => {
    const doc = createBoard();
    expect(doc.schema).toBe("board/4");
    expect(doc.pitch).toMatchObject({ kind: "full", ...FULL_PITCH, view: "top", marks: "standard" });
    expect(doc.teams.map((t) => t.id)).toEqual(["A", "B"]);
    expect(doc.teams[0]!.primary).not.toBe(doc.teams[1]!.primary);
    expect(doc.entities).toEqual([]);
    expect(doc.phases).toEqual([{ id: "f1", duration: 0, hold: DEFAULT_HOLD, positions: {}, annotations: [] }]);
    expect(doc.meta.locale).toBe("it");
    expect(doc.title).toBe("Nuova lavagna");
  });

  it("accepts id, title and time, and is then deterministic", () => {
    const opts = { id: "b-1", title: "Pressing alto", now: "2026-11-18T10:00:00.000Z" };
    const doc = createBoard(opts);
    expect(doc).toEqual(createBoard(opts));
    expect(doc).toMatchObject({ id: "b-1", title: "Pressing alto" });
    expect(doc.meta.createdAt).toBe(opts.now);
    expect(doc.meta.updatedAt).toBe(opts.now);
  });

  it("generates distinct ids and a current timestamp", () => {
    const a = createBoard();
    const b = createBoard();
    expect(a.id).not.toBe(b.id);
    expect(Number.isNaN(Date.parse(a.meta.createdAt))).toBe(false);
  });

  it("returns independent objects", () => {
    const a = createBoard({ id: "x" });
    a.teams[0]!.name = "Rossi";
    expect(createBoard({ id: "x" }).teams[0]!.name).toBe("Squadra A");
  });

  it("round-trips through JSON", () => {
    const doc = createBoard();
    expect(parseBoard(serializeBoard(doc))).toEqual(doc);
  });
});

describe("Trama pitch (identity 3.0, BRAND §13)", () => {
  it("is the surface of new boards, with the Trama teams", () => {
    const doc = createBoard();
    expect(doc.pitch.surface).toBe("trama");
    expect(doc.teams).toEqual([
      { id: "A", ...TRAMA_TEAMS.A },
      { id: "B", ...TRAMA_TEAMS.B },
    ]);
    expect(doc.teams[0]).toMatchObject({ primary: field.trama.teamA, secondary: field.trama.ring });
  });

  it("adds a missing team in the colours of the board's surface", () => {
    const fresh = ensureTeam(createBoard(), "N");
    expect(fresh.teams.at(-1)).toEqual(defaultTeam("N", "trama"));
    const old = createBoard();
    old.pitch.surface = "grass";
    old.teams = [
      { id: "A", ...DEFAULT_TEAMS.A },
      { id: "B", ...DEFAULT_TEAMS.B },
    ];
    expect(ensureTeam(old, "N").teams.at(-1)).toEqual({ id: "N", ...DEFAULT_TEAMS.N });
  });

  it("is not part of board/2, which Trama Match writes", () => {
    const doc = { ...createBoard({ now: "2026-12-03T10:00:00.000Z" }), schema: "board/2" };
    expect(boardDocSchemaV2.safeParse(doc).success).toBe(false);
    expect(boardDocSchemaV2.safeParse({ ...doc, pitch: { ...doc.pitch, surface: "grass" } }).success).toBe(true);
  });
});
