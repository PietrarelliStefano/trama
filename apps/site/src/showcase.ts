/**
 * The action that plays in the home page (docs/PIANO_SITO.md S5, BOARDMIND_PROGETTAZIONE §16.4 «video in loop»):
 * a switch of play and a cut-back, drawn by the ordinary engine on the Trama field (BRAND §13). Anonymous, numbers only.
 */
import { createBoard, type BoardDoc } from "@trama/board-core";

export function showcaseBoard(): BoardDoc {
  const doc = createBoard({ id: "sito-azione", title: "Cambio di gioco e palla dietro", now: "2026-12-03T00:00:00Z" });
  doc.pitch.view = "tilted";
  const a = (n: number) => ({ id: `a${n}`, kind: "player", team: "A", label: String(n) }) as const;
  const b = (n: number) => ({ id: `b${n}`, kind: "player", team: "B", label: String(n) }) as const;
  doc.entities = [a(6), a(8), a(3), a(11), a(9), b(2), b(5), b(4), b(1), { id: "ball", kind: "ball" }];
  const arrow = (id: string, style: "pass" | "long", from: string, to: string) =>
    ({
      id,
      type: "arrow",
      style,
      from: { entity: from },
      to: { entity: to },
      reveal: { at: 0, fade: 0.25, mode: "draw" },
    }) as const;
  doc.phases = [
    {
      id: "f1",
      duration: 0,
      hold: 0.6,
      positions: {
        a6: { x: 50, y: 40 },
        a8: { x: 60, y: 20 },
        a3: { x: 62, y: 60 },
        a11: { x: 78, y: 58 },
        a9: { x: 82, y: 34 },
        b2: { x: 84, y: 54 },
        b5: { x: 88, y: 38 },
        b4: { x: 88, y: 28 },
        b1: { x: 101, y: 34 },
        ball: { x: 51, y: 40 },
      },
      ball: { type: "carry", owner: "a6" },
      annotations: [],
    },
    {
      id: "f2",
      duration: 1.4,
      hold: 0.2,
      positions: { a3: { x: 72, y: 62 }, b2: { x: 80, y: 56 } },
      ball: { type: "pass", from: "a6", to: "a3", lofted: true, start: 0.05, end: 0.85 },
      annotations: [arrow("p1", "long", "a6", "a3")],
    },
    {
      id: "f3",
      duration: 1.6,
      hold: 0.2,
      positions: { a11: { x: 96, y: 60 }, a3: { x: 76, y: 60 }, b2: { x: 86, y: 58 }, a9: { x: 90, y: 40 } },
      motion: { a11: { start: 0, end: 1, easing: "inOut" } },
      ball: { type: "pass", from: "a3", to: "a11", start: 0.2, end: 0.8 },
      annotations: [arrow("p2", "pass", "a3", "a11")],
    },
    {
      id: "f4",
      duration: 1.3,
      hold: 1.4,
      positions: { a8: { x: 86, y: 44 }, b5: { x: 92, y: 40 } },
      ball: { type: "pass", from: "a11", to: "a8", start: 0.1, end: 0.75 },
      annotations: [arrow("p3", "pass", "a11", "a8")],
    },
  ];
  return doc;
}
