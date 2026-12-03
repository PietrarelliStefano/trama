/**
 * PDF of the match plan (docs/SQUAD_BASE.md §4), on the model of the coach's «Piano gara»: first page with the
 * starting eleven on a vertical pitch (numbers, short names, captain and vice), bench, penalty takers and the key
 * concepts; then the boards of the phases and of the set pieces, two per page, with their notes. A4, suite
 * colours (`@trama/tokens`) and fonts (`pdfFonts.ts`).
 */
import { field, ui } from "@trama/tokens";
import { jsPDF } from "jspdf";
import { it } from "../../it";
import { pdfText } from "../train/pdf";
import { addSuiteFonts, type PdfFonts } from "../train/pdfFonts";
import type { Spot } from "./planLayout";

const t = it.modules.squad.plan;

export interface PlanPdfPlayer {
  id: string;
  number: number | null;
  label: string;
}

export interface PlanPdfInput {
  /** e.g. «HOME – AWAY». */
  title: string;
  /** «sabato 21 novembre 2026 · ore 15:30 · Campionato · in casa». */
  subtitle: string;
  team: string;
  system: string;
  spots: Spot[];
  players: PlanPdfPlayer[];
  bench: string[];
  captain: string | null;
  viceCaptain: string | null;
  penalties: string[];
  concepts: { title: string; text: string }[];
  diagrams: {
    title: string;
    section: "play" | "setPieces";
    note: string;
    image: { url: string; ratio: number } | null;
  }[];
  notes: string;
}

const W = 210;
const H = 297;
const M = 14;

export async function planPdf(input: PlanPdfInput): Promise<Blob> {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const F: PdfFonts = await addSuiteFonts(doc);
  const T = (v: unknown) => pdfText(v, F.suite);
  const byId = new Map(input.players.map((p) => [p.id, p]));
  const num = (id: string) => byId.get(id)?.number ?? null;
  const label = (id: string) => byId.get(id)?.label ?? "";

  const font = (family: "text" | "display" | "extra", style: "normal" | "bold" = "bold") =>
    doc.setFont(
      family === "text" ? F.text : family === "display" ? F.display : F.displayExtra,
      family === "text" ? style : "bold",
    );

  /** A shirt: disc in the team's colour with the number, as on Trama Board. */
  const shirt = (
    x: number,
    y: number,
    r: number,
    n: number | null,
    fill: string = field.teamA,
    border: string = field.teamABorder,
  ) => {
    doc.setFillColor(fill);
    doc.setDrawColor(border);
    doc.setLineWidth(r * 0.12);
    doc.circle(x, y, r, "FD");
    if (n === null) return;
    font("extra");
    doc.setTextColor(field.paper);
    doc.setFontSize(r * 4.6);
    doc.text(String(n), x, y + r * 0.42, { align: "center" });
  };

  const footer = () => {
    font("text", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(ui.light.textMuted);
    doc.text(T(`${t.footer} · ${input.team}`), M, H - 8);
    doc.text(String(doc.getNumberOfPages()), W - M, H - 8, { align: "right" });
  };

  const header = (big: boolean) => {
    const band = big ? 34 : 16;
    doc.setFillColor(ui.dark.bg);
    doc.rect(0, 0, W, band, "F");
    doc.setFillColor(ui.light.accent);
    doc.rect(0, band, W, 1.2, "F");
    font("display");
    doc.setFontSize(big ? 9 : 8);
    doc.setTextColor(ui.dark.accentText);
    doc.text(T(t.kicker.toUpperCase()), M, big ? 9 : 6.5);
    font("extra");
    doc.setTextColor(ui.dark.text);
    doc.setFontSize(big ? 26 : 13);
    doc.text(T(input.title.toUpperCase()), M, big ? 21 : 12.5);
    if (big) {
      font("text", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(ui.dark.textMuted);
      doc.text(T(input.subtitle), M, 29);
    }
    return band + 6;
  };

  const sectionTitle = (text: string, y: number) => {
    font("extra");
    doc.setFontSize(14);
    doc.setTextColor(ui.light.text);
    doc.text(T(text.toUpperCase()), M, y);
    doc.setFillColor(ui.light.accent);
    doc.rect(M, y + 1.6, 18, 1, "F");
    return y + 7;
  };

  // ── Page 1: pitch, bench, penalty takers ──
  let y = header(true);
  const px = M;
  const pw = 112;
  const ph = 146;
  const py = y;
  doc.setFillColor(field.grass);
  doc.roundedRect(px, py, pw, ph, 2, 2, "F");
  doc.setFillColor(field.grassStripe);
  for (let i = 0; i < 8; i += 2) doc.rect(px + 4, py + 4 + (i * (ph - 8)) / 8, pw - 8, (ph - 8) / 8, "F");
  doc.setDrawColor(field.paper);
  doc.setLineWidth(0.5);
  const ix = px + 4;
  const iy = py + 4;
  const iw = pw - 8;
  const ih = ph - 8;
  doc.rect(ix, iy, iw, ih);
  doc.line(ix, iy + ih / 2, ix + iw, iy + ih / 2);
  doc.circle(ix + iw / 2, iy + ih / 2, iw * 0.13);
  const box = (top: boolean) => {
    const bw = iw * 0.6;
    const bh = ih * 0.16;
    const sw = iw * 0.28;
    const sh = ih * 0.055;
    const by = top ? iy : iy + ih - bh;
    doc.rect(ix + (iw - bw) / 2, by, bw, bh);
    doc.rect(ix + (iw - sw) / 2, top ? iy : iy + ih - sh, sw, sh);
  };
  box(true);
  box(false);
  // Own goal at the bottom: y = 0 is the bottom line.
  for (const s of input.spots) {
    const cx = ix + s.x * iw;
    const cy = iy + ih - s.y * ih * 0.94 - ih * 0.02;
    shirt(cx, cy, 4.6, num(s.playerId));
    const name = label(s.playerId);
    const mark = s.playerId === input.captain ? " (C)" : s.playerId === input.viceCaptain ? " (VC)" : "";
    font("text");
    doc.setFontSize(7);
    const text = T(`${name}${mark}`.toUpperCase());
    const tw = doc.getTextWidth(text) + 3;
    doc.setFillColor(field.paper);
    doc.roundedRect(cx - tw / 2, cy + 5.6, tw, 4.2, 1, 1, "F");
    doc.setTextColor(ui.light.text);
    doc.text(text, cx, cy + 8.7, { align: "center" });
  }
  if (input.system) {
    font("display");
    doc.setFontSize(9);
    doc.setTextColor(field.paper);
    doc.text(T(input.system), ix + 2, iy + ih - 2);
  }

  // Right column.
  const rx = px + pw + 8;
  const rw = W - M - rx;
  let ry = py + 4;
  font("extra");
  doc.setFontSize(14);
  doc.setTextColor(ui.light.text);
  doc.text(T(t.bench.toUpperCase()), rx, ry);
  doc.setFillColor(ui.light.accent);
  doc.rect(rx, ry + 1.6, 14, 1, "F");
  ry += 9;
  for (const id of input.bench) {
    shirt(rx + 3.2, ry - 1.3, 3.2, num(id), ui.light.panelRaised, ui.light.fieldBorder);
    if (num(id) !== null) {
      font("extra");
      doc.setFontSize(3.2 * 4.6);
      doc.setTextColor(ui.light.text);
      doc.text(String(num(id)), rx + 3.2, ry - 1.3 + 3.2 * 0.42, { align: "center" });
    }
    font("text");
    doc.setFontSize(10);
    doc.setTextColor(ui.light.text);
    doc.text(T(label(id).toUpperCase()), rx + 9, ry);
    ry += 8.5;
  }
  if (!input.bench.length) {
    font("text", "normal");
    doc.setFontSize(9);
    doc.setTextColor(ui.light.textMuted);
    doc.text(T(t.noBench), rx, ry);
    ry += 8;
  }
  if (input.penalties.length) {
    ry += 6;
    font("extra");
    doc.setFontSize(14);
    doc.setTextColor(ui.light.text);
    doc.text(T(t.penalties.toUpperCase()), rx, ry);
    doc.setFillColor(ui.light.accent);
    doc.rect(rx, ry + 1.6, 14, 1, "F");
    ry += 9;
    input.penalties.forEach((id, i) => {
      font("display");
      doc.setFontSize(9);
      doc.setTextColor(ui.light.textMuted);
      doc.text(`${i + 1}°`, rx, ry);
      shirt(rx + 10, ry - 1.3, 3.2, num(id));
      font("text");
      doc.setFontSize(10);
      doc.setTextColor(ui.light.text);
      doc.text(T(label(id).toUpperCase()), rx + 15.5, ry, { maxWidth: rw - 16 });
      ry += 8.5;
    });
  }

  // Key concepts, flowing on.
  y = py + ph + 10;
  const ensure = (h: number) => {
    if (y + h > H - 16) {
      footer();
      doc.addPage();
      y = header(false);
    }
  };
  if (input.concepts.length) {
    ensure(20);
    y = sectionTitle(t.concepts, y);
    for (const c of input.concepts) {
      font("text", "normal");
      doc.setFontSize(10);
      const lines = doc.splitTextToSize(T(c.text), W - 2 * M - 8) as string[];
      const h = 8 + lines.length * 4.6 + 3;
      ensure(h);
      doc.setFillColor(ui.light.panelRaised);
      doc.rect(M, y - 4, W - 2 * M, h, "F");
      doc.setFillColor(ui.light.accent);
      doc.rect(M, y - 4, 1.6, h, "F");
      font("display");
      doc.setFontSize(11);
      doc.setTextColor(ui.light.accentText);
      doc.text(T(c.title.toUpperCase()), M + 5, y + 1);
      font("text", "normal");
      doc.setFontSize(10);
      doc.setTextColor(ui.light.text);
      doc.text(lines, M + 5, y + 6.5);
      y += h + 3;
    }
  }

  // Boards: phases, then set pieces, two per page.
  for (const section of ["play", "setPieces"] as const) {
    const list = input.diagrams.filter((d) => d.section === section);
    if (!list.length) continue;
    footer();
    doc.addPage();
    y = header(false);
    y = sectionTitle(section === "play" ? t.sectionPlay : t.sectionSetPieces, y + 2);
    list.forEach((d, i) => {
      font("text", "normal");
      doc.setFontSize(9.5);
      const note = d.note ? (doc.splitTextToSize(T(d.note), W - 2 * M) as string[]) : [];
      const maxW = W - 2 * M;
      const maxH = 100;
      const iwid = d.image ? Math.min(maxW, maxH / d.image.ratio) : 0;
      const ihgt = d.image ? iwid * d.image.ratio : 0;
      const h = 9 + ihgt + note.length * 4.4 + 6;
      if (i > 0) ensure(h);
      font("display");
      doc.setFontSize(12);
      doc.setTextColor(ui.light.text);
      doc.text(T(d.title.toUpperCase()), M, y + 2);
      y += 6;
      if (d.image) {
        doc.addImage(d.image.url, "PNG", M + (maxW - iwid) / 2, y, iwid, ihgt, undefined, "FAST");
        y += ihgt + 4;
      }
      if (note.length) {
        font("text", "normal");
        doc.setFontSize(9.5);
        doc.setTextColor(ui.light.text);
        doc.text(note, M, y + 1);
        y += note.length * 4.4 + 2;
      }
      y += 6;
    });
  }
  if (input.notes) {
    ensure(20);
    y = sectionTitle(t.notes, y + 2);
    font("text", "normal");
    doc.setFontSize(10);
    doc.setTextColor(ui.light.text);
    const lines = doc.splitTextToSize(T(input.notes), W - 2 * M) as string[];
    doc.text(lines, M, y);
  }
  footer();
  return doc.output("blob");
}
