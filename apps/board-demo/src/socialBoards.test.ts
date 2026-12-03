import { validateBoard } from "@trama/board-core";
import { describe, expect, it } from "vitest";
import { socialBoards } from "./socialBoards";

describe("social models (identity I8)", () => {
  it("are valid 9:16 boards on the Trama pitch, every phase with a strip line and a sentence under it", () => {
    for (const make of Object.values(socialBoards)) {
      const doc = make();
      expect(validateBoard(doc).ok).toBe(true);
      expect(doc.pitch.surface).toBe("trama");
      expect(doc.settings.aspect).toBe("9:16");
      for (const p of doc.phases) expect(p.caption?.split("\n")).toHaveLength(2);
      expect(doc.phases.some((p) => p.annotations.some((a) => a.type === "spotlight"))).toBe(true);
    }
  });
});
