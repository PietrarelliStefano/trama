import { describe, expect, it } from "vitest";
import { pageSize, pdfLayout } from "./boardPdf";

const ratio = 68 / 105;

describe("PDF A4 della lavagna", () => {
  it("una fase per pagina orizzontale, il disegno dentro i margini", () => {
    const boxes = pdfLayout(ratio, 3, "page");
    expect(boxes.map((b) => b.page)).toEqual([0, 1, 2]);
    const { w, h } = pageSize("page");
    for (const b of boxes) {
      expect(b.x).toBeGreaterThanOrEqual(14);
      expect(b.x + b.w).toBeLessThanOrEqual(w - 14 + 1e-9);
      expect(b.y + b.h).toBeLessThanOrEqual(h - 14);
      expect(b.h / b.w).toBeCloseTo(ratio);
    }
  });

  it("in sequenza: due campi interi per pagina verticale, senza sovrapporsi", () => {
    const boxes = pdfLayout(ratio, 5, "strip");
    expect(boxes.map((b) => b.page)).toEqual([0, 0, 1, 1, 2]);
    expect(boxes[1]!.labelY).toBeGreaterThanOrEqual(boxes[0]!.y + boxes[0]!.h);
    expect(boxes[1]!.y + boxes[1]!.h).toBeLessThanOrEqual(pageSize("strip").h - 14);
  });

  it("un mezzo campo (più basso) ne mette tre per pagina", () => {
    expect(pdfLayout(0.45, 3, "strip").map((b) => b.page)).toEqual([0, 0, 0]);
  });
});
