import { describe, expect, it } from "vitest";
import { BOARD_SCHEMA, FULL_PITCH } from "./index";

describe("board-core", () => {
  it("exposes the current format version", () => {
    expect(BOARD_SCHEMA).toBe("board/1");
  });

  it("uses a 105×68 m full pitch", () => {
    expect(FULL_PITCH).toEqual({ w: 105, h: 68 });
  });
});
