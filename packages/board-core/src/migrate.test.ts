import { describe, expect, it } from "vitest";
import { richBoard } from "./fixtures";
import {
  applyMigrations,
  BoardFormatError,
  BoardVersionTooNewError,
  CURRENT_VERSION,
  isVersionTooNewError,
  migrate,
  MIGRATIONS,
  parseBoard,
  readVersion,
  serializeBoard,
  type Migration,
} from "./migrate";
import { BoardValidationError } from "./validate";

describe("migration registry", () => {
  it("is at board/4, with the 1 → 2, 2 → 3 and 3 → 4 steps", () => {
    expect(CURRENT_VERSION).toBe(4);
    expect(Object.keys(MIGRATIONS)).toEqual(["1", "2", "3"]);
    expect(Object.isFrozen(MIGRATIONS)).toBe(true);
  });

  it("has a migration for every version below the current one", () => {
    for (let v = 1; v < CURRENT_VERSION; v++) expect(MIGRATIONS[v]).toBeTypeOf("function");
  });
});

describe("readVersion", () => {
  it("reads n from board/n", () => {
    expect(readVersion({ schema: "board/1" })).toBe(1);
    expect(readVersion({ schema: "board/12" })).toBe(12);
  });

  it.each([null, [], "board/1", 3])("rejects a non-object: %j", (input) => {
    expect(() => readVersion(input)).toThrow(BoardFormatError);
    expect(() => readVersion(input)).toThrow("non è un oggetto JSON");
  });

  it.each([{}, { schema: 1 }, { schema: "board/0" }, { schema: "board/1.1" }, { schema: "tm/1" }])(
    "rejects an unknown format: %j",
    (input) => {
      expect(() => readVersion(input)).toThrow(/formato della lavagna non riconosciuto/);
    },
  );
});

describe("migrate", () => {
  it("returns a current document validated and unchanged", () => {
    const doc = richBoard();
    expect(migrate(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });

  it("rejects a newer version with a recognisable error", () => {
    const newer = { ...richBoard(), schema: "board/5" };
    try {
      migrate(newer);
      expect.unreachable();
    } catch (e) {
      expect(isVersionTooNewError(e)).toBe(true);
      const err = e as BoardVersionTooNewError;
      expect(err.code).toBe("BOARD_VERSION_TOO_NEW");
      expect(err.version).toBe(5);
      expect(err.supported).toBe(4);
      expect(err.message).toContain("aggiorna l'app");
    }
  });

  it("checks the version before the content: a newer document is never reported as invalid", () => {
    expect(() => migrate({ schema: "board/7", whatever: true })).toThrow(BoardVersionTooNewError);
  });

  it("opens a board/1 document as board/4, content unchanged", () => {
    const current = richBoard();
    const old = { ...JSON.parse(JSON.stringify(current)), schema: "board/1" };
    expect(migrate(old)).toEqual(current);
    expect(parseBoard(JSON.stringify(old)).schema).toBe("board/4");
  });

  it("opens a board/2 document (as Trama Match writes them) as board/4, content unchanged", () => {
    const current = richBoard();
    const old = { ...JSON.parse(JSON.stringify(current)), schema: "board/2" };
    expect(migrate(old)).toEqual(current);
  });

  it("opens a board/3 document as board/4 keeping its surface (saved boards keep their look)", () => {
    for (const surface of ["grass", "stripes", "checker", "plain", "print"] as const) {
      const current = richBoard();
      current.pitch.surface = surface;
      const old = { ...JSON.parse(JSON.stringify(current)), schema: "board/3" };
      const out = migrate(old);
      expect(out).toEqual(current);
      expect(out.pitch.surface).toBe(surface);
    }
  });

  it("a board/1 document with board/2 fields is still checked after migrating", () => {
    const old = { ...JSON.parse(JSON.stringify(richBoard())), schema: "board/1" };
    old.entities[0].size = 9;
    expect(() => migrate(old)).toThrow(BoardValidationError);
  });

  it("still validates after migrating", () => {
    const broken = { ...richBoard(), title: 42 };
    expect(() => migrate(broken)).toThrow(BoardValidationError);
  });
});

describe("applyMigrations (chain with a test registry)", () => {
  const registry: Record<number, Migration> = {
    1: (d) => ({ ...d, schema: "board/2", added: "v2" }),
    2: (d) => ({ ...d, schema: "board/3", steps: [...((d.steps as string[]) ?? []), "2→3"] }),
  };

  it("applies every step in order up to the target", () => {
    expect(applyMigrations({ schema: "board/1" }, registry, 3)).toEqual({
      schema: "board/3",
      added: "v2",
      steps: ["2→3"],
    });
    expect(applyMigrations({ schema: "board/2" }, registry, 3)).toEqual({ schema: "board/3", steps: ["2→3"] });
  });

  it("fails clearly when a step is missing", () => {
    expect(() => applyMigrations({ schema: "board/1" }, { 1: registry[1]! }, 3)).toThrow(
      "manca la migrazione da board/2 a board/3",
    );
  });

  it("fails when a step does not bump the version", () => {
    expect(() => applyMigrations({ schema: "board/1" }, { 1: (d) => d }, 2)).toThrow(BoardFormatError);
  });

  it("does not modify the input", () => {
    const input = { schema: "board/1" };
    applyMigrations(input, registry, 3);
    expect(input).toEqual({ schema: "board/1" });
  });
});

describe("parseBoard / serializeBoard", () => {
  it("round-trips through JSON", () => {
    const doc = richBoard();
    const json = serializeBoard(doc);
    expect(parseBoard(json)).toEqual(doc);
    expect(serializeBoard(parseBoard(json))).toBe(json);
  });

  it("rejects broken JSON with a format error", () => {
    expect(() => parseBoard("{ schema: board/1")).toThrow(BoardFormatError);
    expect(() => parseBoard("{ schema: board/1")).toThrow("il file non contiene JSON valido");
  });

  it("rejects a newer version", () => {
    expect(() => parseBoard('{"schema":"board/5"}')).toThrow(BoardVersionTooNewError);
  });
});
