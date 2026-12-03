import { describe, expect, it } from "vitest";
import {
  birthYearOf,
  detectSeparator,
  footOf,
  guessColumns,
  numberOf,
  planRosterImport,
  positionsOf,
  readRosterTable,
  splitCsv,
} from "./roster";

const NOW = new Date("2026-12-03T10:00:00Z");

describe("splitCsv", () => {
  it("handles quotes, doubled quotes, separators and line breaks inside quotes", () => {
    const text = 'Cognome;Note\n"Uno; Due";"dice ""ciao"""\n"Tre\nQuattro";x\n';
    expect(splitCsv(text, ";")).toEqual([
      ["Cognome", "Note"],
      ["Uno; Due", 'dice "ciao"'],
      ["Tre\nQuattro", "x"],
    ]);
  });

  it("drops the BOM, CRLF and empty rows", () => {
    expect(splitCsv("﻿a,b\r\n\r\n,\r\nc,d", ",")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
  });
});

describe("detectSeparator", () => {
  it("prefers tabs (pasted cells), then semicolons, then commas", () => {
    expect(detectSeparator("Alfa\tBeta\tTD, AD\nGamma\tDelta\tDC")).toBe("\t");
    expect(detectSeparator("Alfa;Beta;10,5\nGamma;Delta;3")).toBe(";");
    expect(detectSeparator("Alfa,Beta,10\nGamma,Delta,3")).toBe(",");
  });
});

describe("cell values", () => {
  it("reads shirt numbers", () => {
    expect(numberOf("10")).toBe(10);
    expect(numberOf("#7")).toBe(7);
    expect(numberOf("9.0")).toBe(9);
    expect(numberOf("100")).toBeNull();
    expect(numberOf("dieci")).toBeNull();
  });

  it("keeps only the year of a birth date", () => {
    expect(birthYearOf("2008", NOW)).toBe(2008);
    expect(birthYearOf("12/03/2008", NOW)).toBe(2008);
    expect(birthYearOf("2008-03-12", NOW)).toBe(2008);
    expect(birthYearOf("12.03.09", NOW)).toBe(2009);
    expect(birthYearOf("12/03/88", NOW)).toBe(1988);
    expect(birthYearOf("'07", NOW)).toBe(2007);
    expect(birthYearOf("presto", NOW)).toBeNull();
  });

  it("reads the foot in Italian and English", () => {
    expect(footOf("Destro")).toBe("right");
    expect(footOf("SX")).toBe("left");
    expect(footOf("mancino")).toBe("left");
    expect(footOf("Ambidestro")).toBe("both");
    expect(footOf("forse")).toBeNull();
  });

  it("turns roles and abbreviations into known positions", () => {
    expect(positionsOf("P")).toEqual({ positions: ["Portiere"], unknown: [] });
    expect(positionsOf("dc")).toEqual({ positions: ["Difensore centrale"], unknown: [] });
    expect(positionsOf("TD/AD")).toEqual({ positions: ["Terzino destro", "Ala destra"], unknown: [] });
    expect(positionsOf("Mezz'ala")).toEqual({ positions: ["Mezzala"], unknown: [] });
    expect(positionsOf("Braccetto (difesa a 3)").positions).toEqual(["Braccetto (difesa a 3)"]);
    expect(positionsOf("libero")).toEqual({ positions: [], unknown: ["libero"] });
  });
});

describe("guessColumns", () => {
  it("uses the header when there is one", () => {
    const t = readRosterTable("﻿N°;Cognome;Nome;Ruolo;Piede;Data di nascita\n1;Uno;Primo;P;dx;01/02/2009\n");
    expect(t.separator).toBe(";");
    expect(t.header).not.toBeNull();
    expect(guessColumns(t)).toEqual(["number", "lastName", "firstName", "role", "foot", "birthYear"]);
  });

  it("reads a lone «Nome» column as the whole name", () => {
    const t = readRosterTable("Nome,Ruolo\nUno Primo,DC\n");
    expect(guessColumns(t)).toEqual(["lastName", "role"]);
  });

  it("guesses from the values when there is no header (cells pasted from a sheet)", () => {
    const t = readRosterTable(
      ["Uno\tPrimo\t1\tP\t2008", "Due\tSecondo\t4\tDC\t2009", "Tre\tTerzo\t10\tTQ\t2008"].join("\n"),
    );
    expect(t.header).toBeNull();
    expect(guessColumns(t)).toEqual(["lastName", "firstName", "number", "role", "birthYear"]);
  });
});

describe("planRosterImport", () => {
  const text = [
    "Cognome;Nome;Numero;Ruolo;Piede;Anno",
    "Uno;Primo;1;P;destro;2008",
    '"Due";"Secondo";4;DC/TD;sinistro;2008-05-01',
    "",
    "Tre;Terzo;100;libero;forse;presto",
    ";Senza cognome;5;;;",
    "Uno;Primo;12;A;;2008",
    "Quattro;Quarto;;;;2009",
  ].join("\n");

  it("plans new players, flags duplicates and rows without a surname", () => {
    const table = readRosterTable(text);
    const plan = planRosterImport(
      table,
      guessColumns(table),
      [{ lastName: "QUATTRO", firstName: "quarto", birthYear: 2009 }],
      NOW,
    );
    expect(plan.create.map((r) => r.input)).toEqual([
      { lastName: "Uno", firstName: "Primo", number: 1, positions: ["Portiere"], foot: "right", birthYear: 2008 },
      {
        lastName: "Due",
        firstName: "Secondo",
        number: 4,
        positions: ["Difensore centrale", "Terzino destro"],
        foot: "left",
        birthYear: 2008,
      },
      { lastName: "Tre", firstName: "Terzo", number: null, positions: [], foot: null, birthYear: null },
    ]);
    // Line numbers as in the file: the empty line 4 counts.
    expect(plan.create.map((r) => r.line)).toEqual([2, 3, 5]);
    expect(plan.create[2]!.notes).toHaveLength(4);
    expect(plan.errors).toEqual([{ line: 6, message: "manca il cognome" }]);
    expect(plan.duplicates.map((d) => d.line)).toEqual([7, 8]);
    expect(plan.duplicates.map((d) => d.name)).toEqual(["Uno Primo", "Quattro Quarto"]);
  });

  it("never plans to change the existing roster and handles 20 pasted rows", () => {
    const rows = Array.from({ length: 20 }, (_, i) => `Giocatore${i + 1}\tProva\t${i + 1}\tC\t2008`).join("\n");
    const table = readRosterTable(rows);
    const plan = planRosterImport(table, guessColumns(table), [], NOW);
    expect(plan.create).toHaveLength(20);
    expect(plan.errors).toEqual([]);
    expect(plan.create.every((r) => r.input.positions?.[0] === "Centrocampista")).toBe(true);
  });
});
