import { totalDuration, validateBoard } from "@trama/board-core";
import { describe, expect, it } from "vitest";
import { demoBoard } from "./demoBoard";

describe("demo board", () => {
  it("is a valid 5-phase board (start + 4 movements) without warnings", () => {
    const doc = demoBoard();
    const result = validateBoard(doc);
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([]);
    expect(doc.phases).toHaveLength(5);
    expect(totalDuration(doc)).toBeGreaterThan(10);
  });
});
