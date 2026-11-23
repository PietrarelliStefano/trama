/**
 * PDF of a session, downloadable (parity with TrainMind's «Esporta PDF» and «PDF da campo»): A4, header
 * with team, day, MD, minutes and RPE, the week's goal and match, the teams of the day, then each exercise
 * with its drawing and texts. The field version is compact, with the clock time of each exercise.
 * Built with jsPDF in the suite's fonts (`pdfFonts.ts`, standard font as fallback); drawings come as PNG from
 * the board engine.
 * Never wellness, loads or notes on players.
 */
import { ui } from "@trama/tokens";
import { jsPDF } from "jspdf";
import type { Exercise, TrainProfile } from "@trama/method";
import { exerciseText, isTeamGame, stepBoard, stepsOf, teamsLine, teamsMode } from "./exercises";
import { spaceCheck } from "./space";
import { it } from "../../it";
import { addSuiteFonts, type PdfFonts } from "./pdfFonts";

const s = it.modules.train.pdf;

export interface PdfTeam {
  name: string;
  goalkeepers: string[];
  a: string[];
  b: string[];
}

export interface PdfSession {
  title: string;
  team: string;
  /** E.g. «martedì 24 novembre 2026». */
  day: string;
  /** "HH:MM" or "". */
  time: string;
  md: string;
  minutes: number;
  plannedRpe: number | null;
  focus: string;
  weekGoal: string;
  /** E.g. «sabato contro Avversaria · sistema 1-4-3-3». */
  match: string;
  groups: { name: string; items: Exercise[] }[];
  teams: PdfTeam[];
  notes: string;
  present: number | null;
  /** The team's space ranges (Train › Metodo): m² per player beside each exercise, as TrainMind's field PDF. */
  spaces?: TrainProfile["spaces"];
}

export type Drawing = { url: string; ratio: number } | null;

/** The teams of the day in this exercise («Campo 1: Rossi A – Blu A …»), or "" (TrainMind's field PDF). */
export function teamsText(e: Exercise, teamCount: number): string {
  if (!teamCount || !(e.teams || isTeamGame(e))) return "";
  return teamsLine(teamsMode(e), teamCount);
}

/** «21 m²/giocatore» with «stretto» / «largo» outside the range of the kind of work, or "". */
export function spaceText(e: Exercise, md: string, spaces?: TrainProfile["spaces"]): string {
  const c = spaceCheck(e, md || null, spaces);
  return c ? it.modules.train.sessionEdit.spacePerPlayer(c.perPlayer, c.verdict) : "";
}

/**
 * Text the PDF's fonts can write: with the suite's fonts the Latin set and the typographic signs of their
 * subset (`@trama/tokens/fonts/pdf/README.md`), with the standard font Latin-1 only (signs replaced).
 */
export const pdfText = (v: unknown, suite = false): string =>
  suite
    ? String(v ?? "").replace(/[^\x20-\x7E\xA0-\xFF\n‘’“”–—…′″←↑→↓×€•]/g, "")
    : String(v ?? "")
        .replace(/[′’‘]/g, "'")
        .replace(/[″”“]/g, '"')
        .replace(/[–—]/g, "-")
        .replace(/…/g, "...")
        .replace(/×/g, "x")
        .replace(/→/g, "->")
        .replace(/·/g, "-")
        .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "");

const shorten = (text: string, n: number) => {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n);
  const k = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("; "));
  return k > n * 0.45 ? cut.slice(0, k + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}...`;
};

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;

/** The session as a PDF; `drawingOf` renders an exercise's drawing (null when it has none). */
export async function sessionPdf(
  data: PdfSession,
  mode: "full" | "field",
  drawingOf: (e: Exercise) => Promise<Drawing>,
): Promise<Blob> {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const F: PdfFonts = await addSuiteFonts(doc);
  const T = (v: unknown) => pdfText(v, F.suite);
  const W = 210;
  const M = mode === "full" ? 14 : 12;
  const bottom = mode === "full" ? 287 : 290;
  let y = M;
  const need = (h: number) => {
    if (y + h > bottom) {
      doc.addPage();
      y = M;
    }
  };
  const lh = (size: number) => size * (mode === "full" ? 0.42 : 0.4);
  const lines = (text: string, size: number, width: number) => {
    doc.setFontSize(size);
    return doc.splitTextToSize(T(text), width) as string[];
  };
  const write = (
    text: string,
    size: number,
    style: "normal" | "bold",
    x: number,
    width: number,
    color: string = ui.light.text,
  ) => {
    if (!text) return 0;
    doc.setFont(F.text, style);
    doc.setTextColor(color);
    const ls = lines(text, size, width);
    doc.text(ls, x, y);
    return ls.length * lh(size) + (mode === "full" ? 1.2 : 0.8);
  };
  const height = (text: string, size: number, width: number) =>
    text ? lines(text, size, width).length * lh(size) + (mode === "full" ? 1.2 : 0.8) : 0;
  const rule = () => {
    doc.setDrawColor(ui.light.line);
    doc.line(M, y, W - M, y);
  };

  // Header band.
  const band = mode === "full" ? 24 : 17;
  doc.setFillColor(ui.dark.bg);
  doc.rect(0, 0, W, band, "F");
  doc.setTextColor(ui.dark.text);
  doc.setFont(F.displayExtra, "bold");
  const facts = [data.md, `${data.minutes}'`, data.plannedRpe ? `RPE ${data.plannedRpe}` : ""].filter(Boolean);
  if (mode === "full") {
    doc.setFontSize(F.suite ? 19 : 16);
    doc.text(T(data.title), M, 11);
    doc.setFont(F.text, "normal");
    doc.setFontSize(9.5);
    doc.text(T([data.team, `${data.day}${data.time ? ` ${s.at} ${data.time}` : ""}`, ...facts].join(" · ")), M, 18);
    y = 31;
  } else {
    doc.setFontSize(13);
    doc.text(T([`${data.day}${data.time ? ` - ${s.at} ${data.time}` : ""}`, ...facts].join(" · ")), M, 8);
    doc.setFont(F.text, "normal");
    doc.setFontSize(8.5);
    doc.text(T([data.team, data.match].filter(Boolean).join(" · ")), M, 13.5);
    y = 22;
  }
  const full = W - 2 * M;
  if (data.focus) y += write(`${s.focus}: ${data.focus}`, mode === "full" ? 10 : 9.5, "bold", M, full);
  if (mode === "full") {
    if (data.weekGoal) y += write(`${s.weekGoal}: ${data.weekGoal}`, 9, "normal", M, full, ui.light.textMuted);
    if (data.match) y += write(`${s.match}: ${data.match}`, 9, "normal", M, full, ui.light.textMuted);
  }
  if (data.teams.length) {
    y += 2;
    if (mode === "full") y += write(s.teams.toUpperCase(), 8, "bold", M, full, ui.light.textMuted);
    for (const t of data.teams)
      y += write(
        `${t.name}${t.goalkeepers.length ? ` (P ${t.goalkeepers.join(", ")})` : ""}  A: ${t.a.join(", ")}  |  B: ${t.b.join(", ")}`,
        mode === "full" ? 8.5 : 8,
        "normal",
        M,
        full,
      );
  }
  y += mode === "full" ? 3 : 2;

  const startClock = /^(\d{1,2})[:.](\d{2})$/.exec(data.time);
  let minute = startClock ? Number(startClock[1]) * 60 + Number(startClock[2]) : null;
  for (const g of data.groups) {
    if (data.groups.length > 1) {
      need(10);
      y += write(g.name.toUpperCase(), 9, "bold", M, full, ui.light.accentText);
    }
    for (const e of g.items) {
      const img = await drawingOf(e).catch(() => null);
      const constraints = exerciseText(e.constraints);
      const setup = exerciseText(e.setup);
      const conditional = exerciseText(e.conditional);
      const steps = stepsOf(e);
      if (mode === "full") {
        const iw = 74;
        const ih = img ? Math.min(60, iw * img.ratio) : 0;
        const tx = M + iw + 6;
        const tw = W - M - tx;
        const parts: [string, number][] = [
          [e.description, 9],
          [e.principle ? `${s.principle}: ${e.principle}` : "", 8.5],
          [e.coaching ? `${s.coaching}: ${e.coaching}` : "", 8.5],
          [constraints ? `${s.constraints}: ${constraints}` : "", 8.5],
          ...steps.map((st, k): [string, number] => [
            `${s.step} ${k + 1}${st.title ? ` - ${st.title}` : ""}${st.players ? ` (${st.players})` : ""}: ${st.description}`,
            8.5,
          ]),
          [setup ? `${s.setup}: ${setup}` : "", 8.5],
          [conditional ? `${s.conditional}: ${conditional}` : "", 8.5],
        ];
        const th = 12 + parts.reduce((a, [x, size]) => a + height(x, size, tw), 0);
        need(Math.max(ih, th) + 8);
        rule();
        y += 4;
        const y0 = y;
        if (img) doc.addImage(img.url, "PNG", M, y, ih / img.ratio, ih, undefined, "FAST");
        doc.setFont(F.text, "bold");
        doc.setFontSize(7.5);
        doc.setTextColor(ui.light.textMuted);
        doc.text(
          T(
            [String(e.phase).toUpperCase(), `${e.minutes}'`, e.system && e.system !== "entrambi" ? e.system : ""]
              .filter(Boolean)
              .join("  -  "),
          ),
          tx,
          y + 2,
        );
        y += 6;
        y += write(e.name, 11, "bold", tx, tw);
        y += write(
          [e.space, e.players, spaceText(e, data.md, data.spaces), teamsText(e, data.teams.length)]
            .filter(Boolean)
            .join(" · "),
          8.5,
          "normal",
          tx,
          tw,
          ui.light.textMuted,
        );
        for (const [x, size] of parts) y += write(x, size, "normal", tx, tw);
        y = Math.max(y, y0 + ih) + 4;
        // The steps' own drawings in a row under the exercise (TrainMind's full PDF).
        const drawn = steps.map((st, k) => ({ st, k })).filter(({ st }) => stepBoard(st, e.name));
        if (drawn.length) {
          const sw = Math.min(44, (full - (drawn.length - 1) * 4) / drawn.length);
          const pics = await Promise.all(
            drawn.map(({ st }) =>
              drawingOf({ ...e, name: st.title || e.name, board: st.board, schema: st.schema }).catch(() => null),
            ),
          );
          const sh = Math.max(...pics.map((p) => (p ? sw * p.ratio : 0)));
          if (sh > 0) {
            need(sh + 8);
            drawn.forEach(({ k }, n) => {
              const p = pics[n];
              const x = M + n * (sw + 4);
              doc.setFont(F.text, "bold");
              doc.setFontSize(7);
              doc.setTextColor(ui.light.textMuted);
              doc.text(T(`${s.step} ${k + 1}`), x, y + 2);
              if (p) doc.addImage(p.url, "PNG", x, y + 3, sw, sw * p.ratio, undefined, "FAST");
            });
            y += sh + 7;
          }
        }
      } else {
        const iw = 38;
        const ih = img ? Math.min(28, iw * img.ratio) : 0;
        const tx = M + 20 + iw + 4;
        const tw = W - M - tx;
        const meta = [
          String(e.phase),
          `${e.minutes}'`,
          e.space,
          e.players,
          spaceText(e, data.md, data.spaces),
          teamsText(e, data.teams.length),
        ]
          .filter(Boolean)
          .join(" · ");
        const stepLine = steps.length
          ? `${s.steps}: ${steps.map((x, k) => `${k + 1}) ${x.title || shorten(x.description, 40)}`).join("  ->  ")}`
          : "";
        const rows: [string, number, "normal" | "bold", string][] = [
          [e.name, 10, "bold", ui.light.text],
          [meta, 7.8, "normal", ui.light.textMuted],
          [e.description ? `${s.rules}: ${shorten(e.description, 190)}` : "", 8.3, "normal", ui.light.text],
          [stepLine, 8.3, "normal", ui.light.text],
          [e.coaching ? `${s.key}: ${shorten(e.coaching, 130)}` : "", 8.3, "bold", ui.light.select],
        ];
        const th = rows.reduce((a, r) => a + height(r[0], r[1], tw), 0);
        need(Math.max(ih, th) + 4);
        doc.setDrawColor(ui.light.line);
        doc.line(M, y - 1, W - M, y - 1);
        const y0 = y + 1;
        doc.setFont(F.text, "bold");
        doc.setFontSize(9);
        doc.setTextColor(ui.light.text);
        if (minute !== null) {
          doc.text(clock(minute), M, y0 + 3);
          doc.setFont(F.text, "normal");
          doc.setFontSize(7.5);
          doc.setTextColor(ui.light.textMuted);
          doc.text(clock(minute + (e.minutes || 0)), M, y0 + 7);
          minute += e.minutes || 0;
        } else doc.text(`${e.minutes}'`, M, y0 + 3);
        if (img) doc.addImage(img.url, "PNG", M + 20, y0, ih / img.ratio, ih, undefined, "FAST");
        y = y0 + 2.5;
        for (const [x, size, style, color] of rows) y += write(x, size, style, tx, tw, color);
        y = Math.max(y, y0 + ih) + 3;
      }
    }
  }
  need(14);
  rule();
  y += 5;
  const blank = "_______________________________________________";
  write(
    `${s.notes}: ${data.notes || blank}${data.present !== null ? `   -   ${s.present}: ${data.present}` : ""}`,
    8.5,
    "normal",
    M,
    full,
    ui.light.textMuted,
  );
  return doc.output("blob");
}

/** File name as TrainMind: «Seduta 24-11-2026 MD-3.pdf», «… campo.pdf». */
export function pdfFileName(date: string, md: string, mode: "full" | "field"): string {
  const [y, m, d] = date.split("-");
  return `${[s.file, `${d}-${m}-${y}`, md, mode === "field" ? s.fieldSuffix : ""].filter(Boolean).join(" ")}.pdf`;
}
