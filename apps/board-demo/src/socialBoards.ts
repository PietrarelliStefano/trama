/**
 * The three social models of identity 3.0 (docs/PIANO_IDENTITA.md I8, BRAND e1): an exercise with its rules, a
 * principle of play and a match action («Da partita a lavagna»), exported by Board itself in 9:16 (`e2e/social.mjs`
 * writes them to docs/identita/social/). Anonymous: players are numbers, the teams invented.
 *
 * Captions: the first line goes on the phase strip of the e1 frame, the rest under it (`splitCaption`).
 */
import { field } from "@trama/tokens";
import { assertBoard, createBoard, type BoardDoc, type Entity, type Phase } from "@trama/board-core";

type Spot = [id: string, label: string, x: number, y: number];

const NOW = "2026-12-03T10:00:00Z";

function people(team: "A" | "B" | "N", spots: Spot[], keeper = false): Entity[] {
  return spots.map(([id, label], i) => ({
    id,
    kind: keeper && i === 0 ? "goalkeeper" : "player",
    team,
    label,
  }));
}

const at = (spots: Spot[]) => Object.fromEntries(spots.map(([id, , x, y]) => [id, { x, y }]));

/** An exercise with rules: a 5 v 2 rondo in a 24 × 18 m square, two touches. */
export function exerciseBoard(): BoardDoc {
  const doc = createBoard({ id: "social-esercizio", title: "Rondo 5 contro 2 a due tocchi", now: NOW });
  doc.pitch = { ...doc.pitch, kind: "rect", w: 24, h: 18, marks: "none" };
  const A: Spot[] = [
    ["a1", "1", 3, 9],
    ["a2", "2", 9, 2],
    ["a3", "3", 18, 2],
    ["a4", "4", 21, 12],
    ["a5", "5", 10, 16],
  ];
  const B: Spot[] = [
    ["b1", "6", 9, 9],
    ["b2", "8", 14, 7],
  ];
  const cones: Entity[] = ["c1", "c2", "c3", "c4"].map((id) => ({ id, kind: "cone" }));
  doc.entities = [...people("A", A), ...people("B", B), ...cones, { id: "ball", kind: "ball" }];
  const corners = {
    c1: { x: 0.5, y: 0.5 },
    c2: { x: 23.5, y: 0.5 },
    c3: { x: 23.5, y: 17.5 },
    c4: { x: 0.5, y: 17.5 },
  };
  const phases: Phase[] = [
    {
      id: "f0",
      duration: 0,
      hold: 1.4,
      positions: { ...at(A), ...at(B), ...corners },
      ball: { type: "carry", owner: "a1" },
      annotations: [],
      caption: "Disposizione\nQuadrato 24 × 18 m: cinque fuori, due dentro a pressare",
    },
    {
      id: "f1",
      duration: 1.6,
      hold: 0.6,
      positions: { b1: { x: 6, y: 7 }, b2: { x: 12, y: 5 } },
      motion: { b1: { start: 0.2 }, b2: { start: 0.3 } },
      ball: { type: "pass", from: "a1", to: "a5", start: 0.1, end: 0.6 },
      annotations: [
        { id: "p1", type: "arrow", style: "pass", from: { entity: "a1" }, to: { entity: "a5" } },
        { id: "r1", type: "arrow", style: "press", from: { x: 9, y: 9 }, to: { x: 6, y: 7 } },
      ],
      caption: "Due tocchi\nRegola: massimo due tocchi, il passaggio filtrante tra i due vale doppio",
    },
    {
      id: "f2",
      duration: 1.6,
      hold: 1.2,
      positions: { b1: { x: 9, y: 13 }, b2: { x: 14, y: 11 } },
      motion: { b1: { start: 0.25 }, b2: { start: 0.25 } },
      ball: { type: "pass", from: "a5", to: "a3", start: 0.1, end: 0.7 },
      annotations: [
        { id: "p2", type: "arrow", style: "pass", from: { entity: "a5" }, to: { entity: "a3" } },
        { id: "s2", type: "spotlight", target: "a3", reveal: { at: 0.7, fade: 0.3 } },
      ],
      caption: "Filtrante\nDieci passaggi di fila: un punto; chi perde palla entra al centro",
    },
  ];
  doc.phases = phases;
  doc.settings.aspect = "9:16";
  return assertBoard(doc);
}

/** A principle of play: counter-pressing within five seconds of losing the ball, on the full pitch. */
export function principleBoard(): BoardDoc {
  const doc = createBoard({ id: "social-principio", title: "Riaggressione entro cinque secondi", now: NOW });
  const A: Spot[] = [
    ["a1", "1", 6, 34],
    ["a2", "2", 50, 60],
    ["a3", "3", 50, 10],
    ["a4", "4", 40, 42],
    ["a5", "5", 40, 26],
    ["a6", "6", 56, 34],
    ["a7", "7", 76, 58],
    ["a8", "8", 68, 24],
    ["a9", "9", 84, 34],
    ["a10", "10", 72, 44],
    ["a11", "11", 78, 10],
  ];
  const B: Spot[] = [
    ["b1", "1", 100, 34],
    ["b2", "2", 86, 56],
    ["b3", "3", 86, 12],
    ["b4", "4", 90, 42],
    ["b5", "5", 90, 26],
    ["b6", "6", 76, 36],
    ["b7", "7", 70, 56],
    ["b8", "8", 74, 46],
    ["b11", "11", 70, 14],
    ["b9", "9", 62, 30],
    ["b10", "10", 60, 46],
  ];
  doc.entities = [...people("A", A, true), ...people("B", B, true), { id: "ball", kind: "ball" }];
  doc.phases = [
    {
      id: "f0",
      duration: 0,
      hold: 1.2,
      positions: { ...at(A), ...at(B) },
      ball: { type: "carry", owner: "a10" },
      annotations: [],
      caption: "Palla persa\nIl 10 perde palla al limite: la squadra è corta, vicina alla palla",
    },
    {
      id: "f1",
      duration: 1.2,
      hold: 0.4,
      positions: { b8: { x: 72, y: 44 } },
      ball: { type: "carry", owner: "b8" },
      annotations: [],
      caption: "Il primo vicino attacca\nChi è più vicino va sulla palla, senza aspettare",
    },
    {
      id: "f2",
      duration: 1.8,
      hold: 1.6,
      positions: {
        a10: { x: 73, y: 45 },
        a7: { x: 74, y: 51 },
        a6: { x: 68, y: 40 },
        a8: { x: 70, y: 32 },
        a9: { x: 78, y: 42 },
      },
      motion: { a6: { start: 0.1 }, a8: { start: 0.2 } },
      ball: { type: "carry", owner: "b8" },
      annotations: [
        { id: "r1", type: "arrow", style: "press", from: { x: 76, y: 58 }, to: { x: 74, y: 51 } },
        { id: "r2", type: "arrow", style: "press", from: { x: 56, y: 34 }, to: { x: 68, y: 40 } },
        { id: "r3", type: "arrow", style: "press", from: { x: 84, y: 34 }, to: { x: 78, y: 42 } },
        {
          id: "z2",
          type: "zone",
          shape: "polygon",
          points: [{ entity: "a9" }, { entity: "a7" }, { entity: "a6" }, { entity: "a8" }],
          fill: field.teamN,
          opacity: 0.2,
        },
        { id: "s2", type: "spotlight", target: "b8", reveal: { at: 0.6, fade: 0.3 } },
      ],
      caption: "Gabbia sulla palla\nTre addosso, gli altri chiudono le linee di passaggio vicine",
    },
  ];
  doc.settings.aspect = "9:16";
  return assertBoard(doc);
}

/** A match action («Da partita a lavagna»): the goal of a made-up match, from the recovery to the finish. */
export function matchBoard(): BoardDoc {
  const doc = createBoard({ id: "social-partita", title: "Il gol del 2-1, 67'", now: NOW });
  doc.teams = doc.teams.map((t) => ({ ...t, name: t.id === "A" ? "Leoni U17" : "Falchi U17" }));
  const A: Spot[] = [
    ["a2", "2", 58, 62],
    ["a4", "4", 46, 44],
    ["a5", "5", 46, 26],
    ["a6", "6", 60, 34],
    ["a7", "7", 74, 60],
    ["a8", "8", 66, 22],
    ["a9", "9", 82, 36],
    ["a10", "10", 70, 42],
    ["a11", "11", 80, 12],
  ];
  const B: Spot[] = [
    ["b1", "1", 102, 34],
    ["b2", "2", 90, 54],
    ["b3", "3", 90, 14],
    ["b4", "4", 92, 40],
    ["b5", "5", 92, 28],
    ["b6", "6", 80, 34],
    ["b8", "8", 76, 46],
    ["b10", "10", 74, 24],
  ];
  doc.entities = [...people("A", A), ...people("B", B, true), { id: "ball", kind: "ball" }];
  doc.phases = [
    {
      id: "f0",
      duration: 0,
      hold: 1.2,
      positions: { ...at(A), ...at(B) },
      ball: { type: "carry", owner: "a10" },
      annotations: [],
      caption: "Recupero alto\nIl 10 recupera palla sulla trequarti dopo la riaggressione",
    },
    {
      id: "f1",
      duration: 2,
      hold: 0.5,
      positions: { a7: { x: 88, y: 62 }, b2: { x: 92, y: 58 }, a9: { x: 90, y: 38 }, b4: { x: 96, y: 38 } },
      motion: { a7: { start: 0.1 }, b2: { start: 0.35 } },
      ball: { type: "pass", from: "a10", to: "a7", start: 0.1, end: 0.6 },
      annotations: [
        { id: "p1", type: "arrow", style: "pass", from: { entity: "a10" }, to: { x: 88, y: 62 } },
        { id: "r1", type: "arrow", style: "run", from: { x: 74, y: 60 }, to: { x: 88, y: 62 } },
      ],
      caption: "Ampiezza\nApertura immediata sul 7, che attacca la profondità sull'esterno",
    },
    {
      id: "f2",
      duration: 1.8,
      hold: 1.8,
      positions: { a9: { x: 97, y: 32 }, b4: { x: 98, y: 36 }, a10: { x: 88, y: 40 }, b5: { x: 96, y: 30 } },
      motion: { a9: { via: { x: 92, y: 30 } } },
      ball: { type: "pass", from: "a7", to: "a9", lofted: true, start: 0.2, end: 0.8 },
      annotations: [
        { id: "p2", type: "arrow", style: "long", from: { entity: "a7" }, to: { x: 97, y: 32 } },
        { id: "r2", type: "arrow", style: "run", from: { x: 90, y: 38 }, to: { x: 97, y: 32 }, via: { x: 92, y: 30 } },
        { id: "s2", type: "spotlight", target: "a9", reveal: { at: 0.8, fade: 0.3 } },
      ],
      caption: "Attacco del primo palo\nCross teso, il 9 anticipa il centrale sul primo palo",
    },
  ];
  doc.settings.aspect = "9:16";
  return assertBoard(doc);
}

export const socialBoards = { esercizio: exerciseBoard, principio: principleBoard, partita: matchBoard };
