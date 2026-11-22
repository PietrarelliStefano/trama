/**
 * Demo board: build-up from the back in 4 phases, 11 v 11 on a full pitch (team A attacks +x).
 * Exercises every part of the engine: carry, pass, lofted pass, curved run, arrows, a zone
 * anchored to four players, captions. Anonymous: players are numbers.
 */
import { field } from "@trama/tokens";
import { assertBoard, createBoard, type BoardDoc, type Entity } from "@trama/board-core";

const A: Array<[string, string, number, number]> = [
  ["a1", "1", 5, 34],
  ["a2", "2", 24, 60],
  ["a3", "3", 24, 8],
  ["a4", "4", 17, 44],
  ["a5", "5", 17, 24],
  ["a6", "6", 30, 34],
  ["a7", "7", 52, 60],
  ["a8", "8", 40, 22],
  ["a9", "9", 62, 34],
  ["a10", "10", 42, 46],
  ["a11", "11", 52, 8],
];
const B: Array<[string, string, number, number]> = [
  ["b1", "1", 100, 34],
  ["b2", "2", 74, 12],
  ["b3", "3", 74, 56],
  ["b4", "4", 70, 28],
  ["b5", "5", 70, 40],
  ["b6", "6", 50, 30],
  ["b7", "7", 52, 12],
  ["b8", "8", 50, 40],
  ["b11", "11", 52, 56],
  ["b9", "9", 30, 28],
  ["b10", "10", 30, 42],
];

export function demoBoard(): BoardDoc {
  const doc = createBoard({ id: "demo-uscita", title: "Uscita dal basso", now: "2026-11-18T10:00:00Z" });
  const entities: Entity[] = [
    ...A.map(([id, label], i): Entity => ({ id, kind: i === 0 ? "goalkeeper" : "player", team: "A", label })),
    ...B.map(([id, label], i): Entity => ({ id, kind: i === 0 ? "goalkeeper" : "player", team: "B", label })),
    { id: "ball", kind: "ball" },
  ];
  doc.entities = entities;
  doc.settings.showTrails = true;

  const start = Object.fromEntries([...A, ...B].map(([id, , x, y]) => [id, { x, y }]));
  // The space behind the opponents' midfield line, between their wide midfielders and full-backs.
  const behind = ["b7", "b2", "b3", "b11"].map((entity) => ({ entity }));

  doc.phases = [
    {
      id: "f0",
      duration: 0,
      hold: 1.2,
      positions: start,
      ball: { type: "carry", owner: "a1" },
      annotations: [],
      caption: "Situazione iniziale: il portiere ha palla",
    },
    {
      id: "f1",
      duration: 2,
      hold: 0.6,
      positions: {
        a4: { x: 12, y: 50 },
        a2: { x: 30, y: 63 },
        b10: { x: 20, y: 46 },
        b9: { x: 24, y: 32 },
        a6: { x: 26, y: 38 },
      },
      motion: { b10: { start: 0.3 }, b9: { start: 0.3 } },
      ball: { type: "pass", from: "a1", to: "a4", start: 0.15, end: 0.7 },
      annotations: [
        { id: "p1", type: "arrow", style: "pass", from: { entity: "a1" }, to: { x: 12, y: 50 } },
        { id: "r1", type: "arrow", style: "press", from: { x: 30, y: 42 }, to: { x: 21, y: 46 } },
      ],
      caption: "Il portiere apre sul centrale, il 10 avversario esce in pressione",
    },
    {
      id: "f2",
      duration: 2,
      hold: 0.6,
      positions: {
        a4: { x: 20, y: 52 },
        b10: { x: 22, y: 50 },
        a6: { x: 24, y: 42 },
        a10: { x: 36, y: 50 },
        b8: { x: 44, y: 44 },
      },
      motion: { a6: { via: { x: 22, y: 36 } } },
      ball: { type: "carry", owner: "a4" },
      annotations: [
        { id: "d1", type: "arrow", style: "dribble", from: { x: 12, y: 50 }, to: { x: 20, y: 52 } },
        { id: "r2", type: "arrow", style: "run", from: { x: 26, y: 38 }, to: { x: 24, y: 42 }, via: { x: 22, y: 36 } },
      ],
      caption: "Il centrale conduce e attira la pressione; il mediano si abbassa",
    },
    {
      id: "f3",
      duration: 1.6,
      hold: 0.6,
      positions: { a6: { x: 27, y: 40 }, b9: { x: 26, y: 36 }, a7: { x: 58, y: 62 }, b11: { x: 54, y: 52 } },
      ball: { type: "pass", from: "a4", to: "a6", start: 0.1, end: 0.6 },
      annotations: [
        { id: "p3", type: "arrow", style: "pass", from: { entity: "a4" }, to: { entity: "a6" } },
        { id: "t3", type: "text", at: { x: 40, y: 66 }, text: "Superiorità sul lato forte", size: "m" },
      ],
      caption: "Scarico sul mediano, che riceve orientato",
    },
    {
      id: "f4",
      duration: 2.4,
      hold: 1.5,
      positions: {
        a7: { x: 66, y: 62 },
        a6: { x: 30, y: 40 },
        b3: { x: 72, y: 58 },
        b11: { x: 58, y: 56 },
        a9: { x: 66, y: 38 },
      },
      motion: { a7: { start: 0.2 }, b3: { start: 0.45 } },
      ball: { type: "pass", from: "a6", to: "a7", lofted: true, start: 0.1, end: 0.85 },
      annotations: [
        { id: "z4", type: "zone", shape: "polygon", points: behind, fill: field.teamN, opacity: 0.22 },
        { id: "p4", type: "arrow", style: "long", from: { entity: "a6" }, to: { x: 66, y: 62 } },
        { id: "s4", type: "spotlight", target: "a7", reveal: { at: 0.85, fade: 0.3 } },
      ],
      caption: "Cambio di gioco sull'esterno alle spalle della linea di centrocampo",
    },
  ];
  return assertBoard(doc);
}
