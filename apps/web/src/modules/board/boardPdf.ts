/**
 * A4 PDF of a board (docs/BOARDMIND_PROGETTAZIONE.md §3 v0.2, §8): one phase per page (landscape) or the phases in
 * sequence (portrait, two per page), each with its number and caption. «Campo bianco» draws the pitch on paper
 * (`surface: "print"`) to save ink. The free plan carries the mark «Fatto con Trama Board». Text in the suite's fonts.
 */
import type { BoardDoc } from "@trama/board-core";
import { stillScene } from "@trama/board-core";
import { buildDrawList, renderCanvas } from "@trama/board-render";
import { ui } from "@trama/tokens";
import { jsPDF } from "jspdf";
import { it } from "../../it";
import { pdfText } from "../train/pdf";
import { addSuiteFonts } from "../train/pdfFonts";

export type PdfLayout = "page" | "strip";

export interface PdfBox {
  page: number;
  /** Where the phase goes, in mm: label line at `labelY`, drawing in the box. */
  labelY: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

const MARGIN = 14;
const HEAD = 16;
const FOOT = 10;
const LABEL = 9;

/** Page size in mm of a layout. */
export const pageSize = (layout: PdfLayout) => (layout === "page" ? { w: 297, h: 210 } : { w: 210, h: 297 });

/**
 * Where each phase goes (pure): `ratio` = height / width of the drawing. One per landscape page, or as many as fit
 * on a portrait page (at least one, at most three, the drawing down to 80 % of the width), as large as it fits.
 */
export function pdfLayout(ratio: number, count: number, layout: PdfLayout): PdfBox[] {
  const { w: W, h: H } = pageSize(layout);
  const width = W - 2 * MARGIN;
  const room = H - 2 * MARGIN - HEAD - FOOT;
  if (layout === "page") {
    const h = Math.min(room - LABEL, width * ratio);
    const w = h / ratio;
    return Array.from({ length: count }, (_, i) => ({
      page: i,
      labelY: MARGIN + HEAD,
      x: (W - w) / 2,
      y: MARGIN + HEAD + LABEL,
      w,
      h,
    }));
  }
  // A drawing may shrink to 80 % of the width so that one more phase fits on the page.
  const slotH = 0.8 * width * ratio + LABEL + 6;
  const perPage = Math.max(1, Math.min(3, Math.floor(room / slotH)));
  const h = Math.min(width * ratio, room / perPage - LABEL - 6);
  const w = h / ratio;
  return Array.from({ length: count }, (_, i) => {
    const k = i % perPage;
    const top = MARGIN + HEAD + k * (room / perPage);
    return { page: Math.floor(i / perPage), labelY: top, x: (W - w) / 2, y: top + LABEL, w, h };
  });
}

/** The board on paper: same drawing, white pitch with dark lines. */
export const onPaper = (doc: BoardDoc): BoardDoc => ({ ...doc, pitch: { ...doc.pitch, surface: "print" } });

async function phaseImage(doc: BoardDoc, phase: number, width: number): Promise<{ url: string; ratio: number }> {
  const scene = stillScene(doc, phase);
  const { w, h } = buildDrawList(scene, { followCamera: false }).view;
  const ratio = h / w;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round(width * ratio);
  const ctx = canvas.getContext("2d")!;
  await document.fonts?.ready;
  renderCanvas(ctx, scene, { width: canvas.width, height: canvas.height });
  return { url: canvas.toDataURL("image/png"), ratio };
}

export async function boardPdf(
  board: BoardDoc,
  options: { layout: PdfLayout; paper: boolean; watermark: boolean },
): Promise<Blob> {
  const t = it.boardPdf;
  const source = options.paper ? onPaper(board) : board;
  const images = await Promise.all(source.phases.map((_, i) => phaseImage(source, i, 1800)));
  const ratio = images[0]?.ratio ?? 68 / 105;
  const boxes = pdfLayout(ratio, images.length, options.layout);
  const { w: W, h: H } = pageSize(options.layout);
  const pdf = new jsPDF({
    unit: "mm",
    format: "a4",
    orientation: options.layout === "page" ? "landscape" : "portrait",
  });
  const F = await addSuiteFonts(pdf);
  const T = (v: string) => pdfText(v, F.suite);
  const head = (page: number, pages: number) => {
    pdf.setFont(F.displayExtra, "bold");
    pdf.setFontSize(18);
    pdf.setTextColor(ui.light.text);
    pdf.text(T(board.title || t.untitled).toUpperCase(), MARGIN, MARGIN + 7);
    pdf.setFont(F.text, "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(ui.light.textMuted);
    pdf.text(T(t.phases(board.phases.length)), MARGIN, MARGIN + 12);
    pdf.text(T(t.page(page + 1, pages)), W - MARGIN, H - MARGIN + 2, { align: "right" });
    if (options.watermark) pdf.text(T(t.watermark), MARGIN, H - MARGIN + 2);
    pdf.setDrawColor(ui.light.accent);
    pdf.setLineWidth(0.8);
    pdf.line(MARGIN, MARGIN + 14, MARGIN + 18, MARGIN + 14);
  };
  const pages = (boxes.at(-1)?.page ?? 0) + 1;
  boxes.forEach((b, i) => {
    if (i > 0 && b.page !== boxes[i - 1]!.page) pdf.addPage();
    if (i === 0 || b.page !== boxes[i - 1]!.page) head(b.page, pages);
    const caption = board.phases[i]?.caption?.trim();
    pdf.setFont(F.display, "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(ui.light.text);
    pdf.text(T(t.phase(i + 1)), b.x, b.labelY + 5);
    if (caption) {
      pdf.setFont(F.text, "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(ui.light.textMuted);
      const label = pdf.splitTextToSize(T(caption), b.w - 22)[0] as string;
      pdf.text(label, b.x + 20, b.labelY + 5);
    }
    pdf.addImage(images[i]!.url, "PNG", b.x, b.y, b.w, b.h, undefined, "FAST");
    if (options.paper) {
      pdf.setDrawColor(ui.light.line);
      pdf.setLineWidth(0.3);
      pdf.rect(b.x, b.y, b.w, b.h);
    }
  });
  return pdf.output("blob");
}
