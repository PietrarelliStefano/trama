import { describe, expect, it } from "vitest";
import { pdfFileName, pdfText, sessionPdf, type PdfSession } from "./pdf";

const ex = (name: string, minutes: number, extra: object = {}) => ({
  name,
  phase: "centrale",
  minutes,
  space: "30x20 m",
  players: "8c8",
  description: "Possesso a due tocchi",
  principle: "Riaggressione",
  coaching: "Riaggredire subito",
  ...extra,
});

const session: PdfSession = {
  title: "Durata",
  team: "U19 Prova",
  day: "martedì 24 novembre 2026",
  time: "18:30",
  md: "MD-3",
  minutes: 90,
  plannedRpe: 7,
  focus: "Ampiezza",
  weekGoal: "Riaggressione nei 5 secondi",
  match: "sabato contro Avversaria - sistema 1-4-3-3",
  groups: [
    {
      name: "Gruppo",
      items: [
        ex("Rondo 4c2", 15, { steps: [{ titolo: "Base", descrizione: "libero" }] }),
        ex("Partita a tema", 25, { constraints: "gol doppio dopo recupero" }),
      ],
    },
  ],
  teams: [{ name: "Squadra 1", goalkeepers: ["Portiere Uno"], a: ["Gioc A"], b: ["Gioc B"] }],
  notes: "",
  present: 18,
};

const text = async (b: Blob) => Buffer.from(await b.arrayBuffer()).toString("latin1");

describe("PDF of a session", () => {
  it("writes header, week, teams and every exercise with its texts", async () => {
    const pdf = await text(await sessionPdf(session, "full", async () => null));
    expect(pdf.startsWith("%PDF")).toBe(true);
    for (const s of [
      "Durata",
      "MD-3",
      "RPE 7",
      "Riaggressione nei 5 secondi",
      "Squadra 1",
      "Rondo 4c2",
      "Partita a tema",
      "Vincoli: gol doppio",
      "Step 1 - Base",
      "Presenti: 18",
    ])
      expect(pdf).toContain(s);
  });

  it("the field version gives each exercise its clock time", async () => {
    const pdf = await text(await sessionPdf(session, "field", async () => null));
    expect(pdf).toContain("18:30");
    expect(pdf).toContain("18:45");
    expect(pdf).toContain("19:10");
  });

  it("keeps only what the standard font can write, and names files as TrainMind", () => {
    expect(pdfText("15′ – «tocco» → 3×3 … ✓")).toBe("15' - «tocco» -> 3x3 ... ");
    expect(pdfFileName("2026-11-24", "MD-3", "full")).toBe("Seduta 24-11-2026 MD-3.pdf");
    expect(pdfFileName("2026-11-24", "", "field")).toBe("Seduta 24-11-2026 campo.pdf");
  });
});
