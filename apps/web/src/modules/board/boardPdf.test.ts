import { describe, expect, it } from "vitest";
import { collectionOrder, collectionPages, pageSize, pdfLayout } from "./boardPdf";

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

describe("raccolta di lavagne (playbook)", () => {
  it("ordina per titolo, con i numeri in ordine naturale", () => {
    const boards = ["10. Rimessa", "2. Corner", "1. Uscita", "angolo corto"].map((title) => ({ title }));
    expect(collectionOrder(boards).map((b) => b.title)).toEqual([
      "1. Uscita",
      "2. Corner",
      "10. Rimessa",
      "angolo corto",
    ]);
  });

  it("la prima pagina di ogni lavagna dopo copertina e indice", () => {
    expect(collectionPages([3, 1, 2], 1)).toEqual([2, 5, 6]);
    expect(collectionPages([], 1)).toEqual([]);
  });
});
