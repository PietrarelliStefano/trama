/**
 * The action played on the sign-in pitch (docs/BRAND.md §10-11): a build-up from the goalkeeper, a ball
 * to the wing and a cross to the striker, with the Focus on him at the end. An ordinary Trama Board
 * document, drawn by the same engine as the app; anonymous, numbers only.
 */
import { createBoard, type BoardDoc } from "@trama/board-core";

export function loginAction(): BoardDoc {
  const doc = createBoard({ id: "accesso-uscita", title: "Uscita dal basso", now: "2026-11-22T00:00:00Z" });
  const a = (n: number, kind: "player" | "goalkeeper" = "player") =>
    ({ id: `a${n}`, kind, team: "A", label: String(n) }) as const;
  const b = (n: number, kind: "player" | "goalkeeper" = "player") =>
    ({ id: `b${n}`, kind, team: "B", label: String(n) }) as const;
  doc.entities = [
    a(1, "goalkeeper"),
    a(2),
    a(3),
    a(4),
    a(5),
    a(6),
    a(7),
    a(8),
    a(9),
    a(10),
    a(11),
    b(1, "goalkeeper"),
    b(4),
    b(5),
    b(6),
    b(7),
    b(9),
    b(10),
    b(11),
    { id: "ball", kind: "ball" },
  ];
  doc.phases = [
    {
      id: "f1",
      duration: 0,
      hold: 0.5,
      positions: {
        a1: { x: 5, y: 34 },
        a4: { x: 17, y: 24 },
        a5: { x: 17, y: 44 },
        a2: { x: 30, y: 8 },
        a3: { x: 30, y: 60 },
        a6: { x: 30, y: 34 },
        a8: { x: 42, y: 24 },
        a10: { x: 52, y: 40 },
        a7: { x: 58, y: 9 },
        a11: { x: 60, y: 58 },
        a9: { x: 70, y: 34 },
        b9: { x: 34, y: 30 },
        b10: { x: 36, y: 44 },
        b7: { x: 46, y: 16 },
        b11: { x: 48, y: 52 },
        b6: { x: 56, y: 32 },
        b4: { x: 78, y: 28 },
        b5: { x: 78, y: 42 },
        b1: { x: 100, y: 34 },
        ball: { x: 6, y: 34 },
      },
      ball: { type: "carry", owner: "a1" },
      annotations: [],
    },
    {
      // The goalkeeper plays to the centre-back who opened wide; the 9 presses him.
      id: "f2",
      duration: 1.6,
      hold: 0.2,
      positions: { a4: { x: 14, y: 16 }, b9: { x: 22, y: 22 }, a6: { x: 26, y: 30 } },
      ball: { type: "pass", from: "a1", to: "a4", lofted: false, start: 0.05, end: 0.75 },
      annotations: [
        {
          id: "p1",
          type: "arrow",
          style: "pass",
          from: { entity: "a1" },
          to: { entity: "a4" },
          reveal: { at: 0, fade: 0.25, mode: "draw" },
        },
      ],
    },
    {
      // Out of the press: to the holding midfielder who dropped between the lines.
      id: "f3",
      duration: 1.5,
      hold: 0.2,
      positions: { a6: { x: 28, y: 26 }, b9: { x: 18, y: 18 }, a8: { x: 46, y: 18 }, b10: { x: 32, y: 34 } },
      ball: { type: "pass", from: "a4", to: "a6", lofted: false, start: 0.1, end: 0.7 },
      annotations: [
        {
          id: "p2",
          type: "arrow",
          style: "pass",
          from: { entity: "a4" },
          to: { entity: "a6" },
          reveal: { at: 0, fade: 0.25, mode: "draw" },
        },
      ],
    },
    {
      // The 6 turns and finds the wing running down the line.
      id: "f4",
      duration: 1.8,
      hold: 0.1,
      positions: {
        a7: { x: 72, y: 8 },
        a2: { x: 44, y: 8 },
        a9: { x: 80, y: 34 },
        b7: { x: 56, y: 12 },
        b4: { x: 82, y: 26 },
      },
      motion: { a7: { start: 0, end: 1, easing: "inOut" } },
      ball: { type: "pass", from: "a6", to: "a7", lofted: true, start: 0.15, end: 0.95 },
      annotations: [
        {
          id: "p3",
          type: "arrow",
          style: "long",
          from: { entity: "a6" },
          to: { entity: "a7" },
          reveal: { at: 0, fade: 0.25, mode: "draw" },
        },
      ],
    },
    {
      // The wing carries to the edge of the box, the 9 attacks the far post.
      id: "f5",
      duration: 1.5,
      hold: 0,
      positions: {
        a7: { x: 86, y: 12 },
        a9: { x: 92, y: 38 },
        a10: { x: 80, y: 30 },
        b4: { x: 90, y: 30 },
        b5: { x: 92, y: 42 },
      },
      motion: { a9: { start: 0.2, end: 1, via: { x: 86, y: 30 }, easing: "inOut" } },
      ball: { type: "carry", owner: "a7" },
      annotations: [
        {
          id: "r9",
          type: "arrow",
          style: "run",
          from: { x: 80, y: 34 },
          to: { x: 92, y: 38 },
          via: { x: 86, y: 30 },
          reveal: { at: 0, fade: 0.25, mode: "draw" },
        },
      ],
    },
    {
      // Cross: the Focus lands on the 9.
      id: "f6",
      duration: 1.2,
      hold: 3,
      positions: { a9: { x: 96, y: 36 } },
      ball: { type: "pass", from: "a7", to: "a9", lofted: true, start: 0, end: 0.8 },
      annotations: [
        {
          id: "p4",
          type: "arrow",
          style: "long",
          from: { entity: "a7" },
          to: { entity: "a9" },
          reveal: { at: 0, fade: 0.25, mode: "draw" },
        },
        { id: "focus", type: "spotlight", target: "a9", style: "focus", reveal: { at: 0.7, fade: 0.4 } },
      ],
    },
  ];
  doc.settings = { ...doc.settings, playerSize: "m", showLabels: true, showTrails: true };
  return doc;
}
