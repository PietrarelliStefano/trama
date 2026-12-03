/**
 * A board for the local preview and the tests (never served by the real site): a 4 v 2 rondo, anonymous,
 * numbers only, drawn by the ordinary engine.
 */
import { createBoard, type BoardDoc } from "@trama/board-core";
import type { LibraryRow } from "./data";

export const DEMO_SHARED_SLUG = "demoDemoDemoDemoDemo01";

export function demoBoard(): BoardDoc {
  const doc = createBoard({ id: "demo-rondo", title: "Rondo 4 contro 2", now: "2026-12-03T00:00:00Z" });
  const p = (id: string, team: "A" | "B", label: string) => ({ id, kind: "player", team, label }) as const;
  doc.entities = [p("a1", "A", "2"), p("a2", "A", "4"), p("a3", "A", "6"), p("a4", "A", "8")];
  doc.entities.push(p("b1", "B", "9"), p("b2", "B", "10"), { id: "ball", kind: "ball" });
  doc.phases = [
    {
      id: "f1",
      duration: 0,
      hold: 0.5,
      positions: {
        a1: { x: 45, y: 26 },
        a2: { x: 60, y: 26 },
        a3: { x: 60, y: 42 },
        a4: { x: 45, y: 42 },
        b1: { x: 50, y: 32 },
        b2: { x: 55, y: 36 },
        ball: { x: 46, y: 27 },
      },
      ball: { type: "carry", owner: "a1" },
      annotations: [],
    },
    {
      id: "f2",
      duration: 1.2,
      hold: 0.5,
      positions: { b1: { x: 54, y: 29 }, b2: { x: 57, y: 33 } },
      ball: { type: "pass", from: "a1", to: "a4", start: 0.1, end: 0.8 },
      annotations: [],
    },
  ];
  return doc;
}

/** Two exercises of the demo library (made up, numbers only). */
export function demoLibrary(): LibraryRow[] {
  const rondo = demoBoard();
  const wide = { ...demoBoard(), title: "Rondo 4 contro 2 largo" };
  const row = (slug: string, doc: BoardDoc, summary: string): LibraryRow => ({
    slug,
    title: doc.title,
    summary,
    category: "possesso",
    doc,
    updated_at: "2026-12-03T10:00:00Z",
  });
  return [
    row("rondo-4-contro-2", rondo, "Possesso a due tocchi in un quadrato di 15 metri, due difensori al centro."),
    row("rondo-4-contro-2-largo", wide, "La stessa idea in uno spazio più largo, per chi comincia."),
  ];
}
