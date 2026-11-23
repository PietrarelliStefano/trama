import { describe, expect, it } from "vitest";
import { createBoard, DEFAULT_HOLD } from "./create";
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
    expect(doc.schema).toBe("board/3");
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
