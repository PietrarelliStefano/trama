import { createBoard, serializeBoard, validateBoard } from "@trama/board-core";
import { describe, expect, it } from "vitest";
import { fromTemplate } from "./templates";

describe("new board templates", () => {
  it("makes valid boards from every template", () => {
    for (const t of [
      { kind: "full" },
      { kind: "formations", a: "4-3-3", b: "4-4-2" },
      { kind: "half" },
      { kind: "rect", w: 30, h: 40 },
    ] as const) {
      const doc = fromTemplate(t, "Prova");
      expect(validateBoard(doc).ok).toBe(true);
      expect(doc.title).toBe("Prova");
    }
  });

  it("puts the long side of a delimited space along x and keeps it within §2 limits", () => {
    expect(fromTemplate({ kind: "rect", w: 30, h: 40 }, "x").pitch).toMatchObject({
      kind: "rect",
      w: 40,
      h: 30,
      marks: "none",
    });
    expect(fromTemplate({ kind: "rect", w: 500, h: 1 }, "x").pitch).toMatchObject({ w: 110, h: 4 });
  });

  it("imports a JSON board, keeping its title unless a new one is given", () => {
    const json = serializeBoard(createBoard({ title: "Importata" }));
    expect(fromTemplate({ kind: "import", json }, "").title).toBe("Importata");
    expect(fromTemplate({ kind: "import", json }, "Nuovo nome").title).toBe("Nuovo nome");
    expect(() => fromTemplate({ kind: "import", json: "{}" }, "")).toThrow();
  });
});
