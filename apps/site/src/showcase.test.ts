import { validateBoard } from "@trama/board-core";
import { expect, test } from "vitest";
import { showcaseBoard } from "./showcase";

test("the home's action is a valid board on the Trama field, numbers only", () => {
  const doc = showcaseBoard();
  const result = validateBoard(doc);
  expect(result.ok ? [] : result.errors).toEqual([]);
  expect(doc.pitch.surface).toBe("trama");
  for (const e of doc.entities) expect(e.labelTop ?? e.labelBottom ?? e.photo).toBeUndefined();
});
