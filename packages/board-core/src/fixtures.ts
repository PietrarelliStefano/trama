/** Test fixtures: anonymous boards (no real names). Not exported from the package. */
import { createBoard } from "./create";
import type { BoardDoc } from "./types";

/** A complete, valid board exercising every part of the format. */
export function richBoard(): BoardDoc {
  const doc = createBoard({ id: "lavagna-1", title: "Uscita dal basso", now: "2026-11-18T10:00:00Z" });
  doc.teams.push({ id: "N", name: "Jolly", primary: "#facc15", secondary: "#a16207", text: "#000" });
  doc.entities = [
    { id: "a1", kind: "goalkeeper", team: "A", label: "1" },
    { id: "a4", kind: "player", team: "A", label: "4" },
    { id: "a6", kind: "player", team: "A", label: "6", rosterRef: "r-06" },
    { id: "b9", kind: "player", team: "B", label: "9" },
    { id: "n1", kind: "player", team: "N" },
    { id: "ball", kind: "ball" },
    { id: "c1", kind: "cone" },
    { id: "g1", kind: "goal", rotation: 90 },
  ];
  doc.phases = [
    {
      id: "f1",
      duration: 0,
      hold: 1,
      positions: {
        a1: { x: 4, y: 34 },
        a4: { x: 16, y: 24, r: 45 },
        a6: { x: 30, y: 34 },
        b9: { x: 25, y: 30 },
        ball: { x: 5, y: 34 },
        c1: { x: 40, y: 10 },
        g1: { x: 0, y: 34 },
      },
      ball: { type: "carry", owner: "a1" },
      annotations: [{ id: "t1", type: "text", at: { x: 50, y: 5 }, text: "Costruzione", size: "l" }],
    },
    {
      id: "f2",
      duration: 2,
      hold: 0.6,
      positions: { a4: { x: 18, y: 20 }, b9: { x: 20, y: 26 } },
      motion: { b9: { start: 0.2, end: 0.9, via: { x: 22, y: 30 }, easing: "out" } },
      ball: { type: "pass", from: "a1", to: "a4", lofted: false, start: 0.1, end: 0.7 },
      annotations: [
        { id: "p1", type: "arrow", style: "pass", from: { entity: "a1" }, to: { entity: "a4", dx: 0.5 } },
        {
          id: "r1",
          type: "arrow",
          style: "press",
          from: { entity: "b9" },
          to: { x: 18, y: 20 },
          color: "#ff0000",
          reveal: { at: 0, fade: 0.25 },
        },
      ],
    },
    {
      id: "f3",
      duration: 1.5,
      hold: 0.6,
      positions: { a4: { x: 28, y: 18 }, n1: { x: 50, y: 34 } },
      enter: ["n1"],
      exit: ["c1"],
      ball: { type: "carry", owner: "a4" },
      annotations: [
        {
          id: "z1",
          type: "zone",
          shape: "polygon",
          points: [{ entity: "a1" }, { entity: "a4" }, { entity: "a6" }],
          fill: "#22c55e",
          opacity: 0.3,
        },
        {
          id: "z2",
          type: "zone",
          shape: "rect",
          points: [
            { x: 10, y: 10 },
            { x: 20, y: 20 },
          ],
          fill: "#000",
          opacity: 0.1,
        },
        { id: "l1", type: "line", points: [{ entity: "a4" }, { entity: "a6" }], style: "dashed" },
        { id: "s1", type: "spotlight", target: "a6" },
      ],
      caption: "Il 4 conduce",
    },
    {
      id: "f4",
      duration: 0,
      hold: 2,
      positions: { ball: { x: 60, y: 34 }, a6: { x: -4, y: 72 } },
      ball: { type: "free" },
      annotations: [],
    },
  ];
  doc.settings = {
    playerSize: "l",
    showLabels: true,
    showTrails: true,
    brand: { logo: "logo.png", color: "#123456", watermark: true },
    aspect: "9:16",
  };
  doc.meta.tags = ["costruzione", "u15"];
  return doc;
}
