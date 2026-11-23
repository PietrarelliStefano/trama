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

export interface PdfOptions {
  layout: PdfLayout;
  paper: boolean;
  watermark: boolean;
}

/** Boards of a collection in reading order: by title, numbers in natural order («2.» before «10.»). */
export function collectionOrder<T extends { title: string }>(boards: readonly T[]): T[] {
  return [...boards].sort((a, b) => a.title.localeCompare(b.title, "it", { numeric: true, sensitivity: "base" }));
}

/** First page (1-based) of each board in a collection, after `front` pages (cover and index). */
export function collectionPages(pagesPerBoard: readonly number[], front: number): number[] {
  let next = front + 1;
  return pagesPerBoard.map((n) => {
    const at = next;
    next += n;
    return at;
  });
}

type Fonts = Awaited<ReturnType<typeof addSuiteFonts>>;

interface Prepared {
  board: BoardDoc;
  images: { url: string; ratio: number }[];
  boxes: PdfBox[];
  pages: number;
}

async function prepare(board: BoardDoc, options: PdfOptions): Promise<Prepared> {
  const source = options.paper ? onPaper(board) : board;
  const images = await Promise.all(source.phases.map((_, i) => phaseImage(source, i, 1800)));
  const ratio = images[0]?.ratio ?? 68 / 105;
  const boxes = pdfLayout(ratio, images.length, options.layout);
  return { board, images, boxes, pages: (boxes.at(-1)?.page ?? 0) + 1 };
}

/**
 * Draws a prepared board from the current page on. `numbering`: the page numbers of the whole document (a
 * collection), otherwise the board's own. The first page of the board is the current one.
 */
function drawBoard(
  pdf: jsPDF,
  F: Fonts,
  p: Prepared,
  options: PdfOptions,
  numbering?: { first: number; total: number },
) {
  const t = it.boardPdf;
  const { board, images, boxes } = p;
  const { w: W, h: H } = pageSize(options.layout);
  const T = (v: string) => pdfText(v, F.suite);
  const head = (page: number) => {
    pdf.setFont(F.displayExtra, "bold");
    pdf.setFontSize(18);
    pdf.setTextColor(ui.light.text);
    pdf.text(T(board.title || t.untitled).toUpperCase(), MARGIN, MARGIN + 7);
    pdf.setFont(F.text, "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(ui.light.textMuted);
    pdf.text(T(t.phases(board.phases.length)), MARGIN, MARGIN + 12);
    const label = numbering ? t.page(numbering.first + page, numbering.total) : t.page(page + 1, p.pages);
    pdf.text(T(label), W - MARGIN, H - MARGIN + 2, { align: "right" });
    if (options.watermark) pdf.text(T(t.watermark), MARGIN, H - MARGIN + 2);
    pdf.setDrawColor(ui.light.accent);
    pdf.setLineWidth(0.8);
    pdf.line(MARGIN, MARGIN + 14, MARGIN + 18, MARGIN + 14);
  };
  boxes.forEach((b, i) => {
    if (i > 0 && b.page !== boxes[i - 1]!.page) pdf.addPage();
    if (i === 0 || b.page !== boxes[i - 1]!.page) head(b.page);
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
}

const newPdf = (layout: PdfLayout) =>
  new jsPDF({ unit: "mm", format: "a4", orientation: layout === "page" ? "landscape" : "portrait" });

export async function boardPdf(board: BoardDoc, options: PdfOptions): Promise<Blob> {
  const prepared = await prepare(board, options);
  const pdf = newPdf(options.layout);
  const F = await addSuiteFonts(pdf);
  drawBoard(pdf, F, prepared, options);
  return pdf.output("blob");
}

/** Index lines that fit on the cover page; more boards go on index pages after it. */
const INDEX_ROW = 7;

/**
 * A4 PDF of a collection (playbook): a cover with the folder's name and the index of the boards with their page,
 * then every board as in its own PDF, page numbers counted on the whole document.
 */
export async function collectionPdf(name: string, boards: readonly BoardDoc[], options: PdfOptions): Promise<Blob> {
  const t = it.boardPdf;
  const prepared: Prepared[] = [];
  for (const b of boards) prepared.push(await prepare(b, options));
  const pdf = newPdf(options.layout);
  const F = await addSuiteFonts(pdf);
  const T = (v: string) => pdfText(v, F.suite);
  const { w: W, h: H } = pageSize(options.layout);
  const indexTop = MARGIN + 40;
  const perPage = Math.max(1, Math.floor((H - MARGIN - FOOT - indexTop) / INDEX_ROW));
  const front = Math.max(1, Math.ceil(prepared.length / perPage));
  const total = front + prepared.reduce((n, p) => n + p.pages, 0);
  const starts = collectionPages(
    prepared.map((p) => p.pages),
    front,
  );
  for (let page = 0; page < front; page++) {
    if (page > 0) pdf.addPage();
    if (page === 0) {
      pdf.setFont(F.displayExtra, "bold");
      pdf.setFontSize(28);
      pdf.setTextColor(ui.light.text);
      pdf.text(T(name.toUpperCase()), MARGIN, MARGIN + 16);
      pdf.setFont(F.text, "normal");
      pdf.setFontSize(10);
      pdf.setTextColor(ui.light.textMuted);
      pdf.text(T(t.collection(prepared.length)), MARGIN, MARGIN + 24);
      pdf.setDrawColor(ui.light.accent);
      pdf.setLineWidth(1);
      pdf.line(MARGIN, MARGIN + 28, MARGIN + 24, MARGIN + 28);
    }
    prepared.slice(page * perPage, (page + 1) * perPage).forEach((p, k) => {
      const i = page * perPage + k;
      const y = indexTop + k * INDEX_ROW;
      pdf.setFont(F.display, "bold");
      pdf.setFontSize(11);
      pdf.setTextColor(ui.light.text);
      pdf.text(T(`${i + 1}`), MARGIN, y);
      pdf.setFont(F.text, "normal");
      const title = pdf.splitTextToSize(T(p.board.title || t.untitled), W - 2 * MARGIN - 40)[0] as string;
      pdf.text(title, MARGIN + 10, y);
      pdf.setTextColor(ui.light.textMuted);
      pdf.text(T(t.phaseCount(p.board.phases.length)), W - MARGIN - 14, y, { align: "right" });
      pdf.setTextColor(ui.light.text);
      pdf.text(T(`${starts[i]}`), W - MARGIN, y, { align: "right" });
    });
    pdf.setFont(F.text, "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(ui.light.textMuted);
    pdf.text(T(t.page(page + 1, total)), W - MARGIN, H - MARGIN + 2, { align: "right" });
    if (options.watermark) pdf.text(T(t.watermark), MARGIN, H - MARGIN + 2);
  }
  prepared.forEach((p, i) => {
    pdf.addPage();
    drawBoard(pdf, F, p, options, { first: starts[i]!, total });
  });
  return pdf.output("blob");
}
