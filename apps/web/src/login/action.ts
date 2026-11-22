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
  // Light on purpose (22/11, Stefano): five of ours, three opponents, four passes.
  doc.entities = [
    a(1, "goalkeeper"),
    a(4),
    a(6),
    a(7),
    a(9),
    b(1, "goalkeeper"),
    b(9),
    b(4),
    { id: "ball", kind: "ball" },
  ];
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
      hold: 0.4,
      positions: {
        a1: { x: 5, y: 34 },
        a4: { x: 17, y: 24 },
        a6: { x: 30, y: 36 },
        a7: { x: 56, y: 10 },
        a9: { x: 68, y: 36 },
        b9: { x: 32, y: 28 },
        b4: { x: 80, y: 32 },
        b1: { x: 100, y: 34 },
        ball: { x: 6, y: 34 },
      },
      ball: { type: "carry", owner: "a1" },
      annotations: [],
    },
    {
      // The goalkeeper plays to the centre-back who opened wide; their 9 presses.
      id: "f2",
      duration: 1.4,
      hold: 0.1,
      positions: { a4: { x: 14, y: 16 }, b9: { x: 22, y: 22 }, a6: { x: 27, y: 28 } },
      ball: { type: "pass", from: "a1", to: "a4", lofted: false, start: 0.05, end: 0.75 },
      annotations: [arrow("p1", "pass", "a1", "a4")],
    },
    {
      // Out of the press: to the 6 between the lines.
      id: "f3",
      duration: 1.3,
      hold: 0.1,
      positions: { a6: { x: 29, y: 25 }, b9: { x: 18, y: 18 } },
      ball: { type: "pass", from: "a4", to: "a6", lofted: false, start: 0.1, end: 0.7 },
      annotations: [arrow("p2", "pass", "a4", "a6")],
    },
    {
      // The 6 finds the 7 running down the line; the 9 attacks the box.
      id: "f4",
      duration: 1.7,
      hold: 0,
      positions: { a7: { x: 84, y: 12 }, a9: { x: 86, y: 32 }, b4: { x: 88, y: 30 } },
      motion: { a7: { start: 0, end: 1, easing: "inOut" } },
      ball: { type: "pass", from: "a6", to: "a7", lofted: true, start: 0.15, end: 0.95 },
      annotations: [arrow("p3", "long", "a6", "a7")],
    },
    {
      // Cross: the Focus lands on the 9.
      id: "f5",
      duration: 1.2,
      hold: 2.5,
      positions: { a9: { x: 95, y: 36 } },
      ball: { type: "pass", from: "a7", to: "a9", lofted: true, start: 0, end: 0.8 },
      annotations: [
        arrow("p4", "long", "a7", "a9"),
        { id: "focus", type: "spotlight", target: "a9", style: "focus", reveal: { at: 0.7, fade: 0.4 } },
      ],
    },
  ];
  doc.settings = { ...doc.settings, playerSize: "l", showLabels: true, showTrails: true };
  return doc;
}
