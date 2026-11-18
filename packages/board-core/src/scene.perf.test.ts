/** Criterion 11 (§13): `sceneAt` under 1 ms with 60 entities and 10 annotations. */
import { describe, expect, it } from "vitest";
import { createBoard } from "./create";
import { sceneAt } from "./scene";
import { totalDuration } from "./timeline";
import type { Entity, Phase } from "./types";
import { assertBoard } from "./validate";

function heavyBoard() {
  const doc = createBoard({ id: "perf" });
  const entities: Entity[] = [];
  for (let i = 0; i < 11; i++)
    entities.push({ id: `a${i}`, kind: i === 0 ? "goalkeeper" : "player", team: "A", label: `${i + 1}` });
  for (let i = 0; i < 11; i++)
    entities.push({ id: `b${i}`, kind: i === 0 ? "goalkeeper" : "player", team: "B", label: `${i + 1}` });
  entities.push({ id: "ball", kind: "ball" });
  while (entities.length < 60) entities.push({ id: `c${entities.length}`, kind: "cone" });
  doc.entities = entities;

  const phases: Phase[] = [];
  for (let k = 0; k < 12; k++) {
    const positions: Phase["positions"] = {};
    for (const [n, e] of entities.entries()) {
      if (e.kind === "ball") continue;
      if (k === 0 || (e.kind !== "cone" && (n + k) % 3 === 0)) {
        positions[e.id] = { x: 5 + ((n * 7 + k * 5) % 95), y: 5 + ((n * 11 + k * 3) % 58) };
      }
    }
    const owner = `a${1 + (k % 10)}`;
    const next = `a${1 + ((k + 1) % 10)}`;
    phases.push({
      id: `f${k}`,
      duration: k === 0 ? 0 : 2,
      hold: 0.5,
      positions,
      motion: k === 0 ? {} : { [owner]: { via: { x: 50, y: 34 } } },
      ball: k % 2 ? { type: "pass", from: owner, to: next, lofted: true } : { type: "carry", owner },
      annotations: Array.from({ length: 10 }, (_, j) =>
        j % 2
          ? {
              id: `z${j}`,
              type: "zone" as const,
              shape: "polygon" as const,
              points: [{ entity: "b1" }, { entity: "b2" }, { entity: "b3" }, { entity: "b4" }],
              fill: "#000",
              opacity: 0.2,
            }
          : {
              id: `r${j}`,
              type: "arrow" as const,
              style: "run" as const,
              from: { entity: `a${j}` },
              to: { x: 50, y: 30 },
            },
      ),
    });
  }
  doc.phases = phases;
  doc.settings.showTrails = true;
  return assertBoard(doc);
}

/** High-resolution clock where available (Node, browsers); the package has no DOM/Node typings. */
const now: () => number =
  (globalThis as { performance?: { now(): number } }).performance?.now.bind(
    (globalThis as { performance?: { now(): number } }).performance,
  ) ?? Date.now;

describe("sceneAt performance", () => {
  it("stays under 1 ms per frame with 60 entities and 10 annotations", () => {
    const doc = heavyBoard();
    const total = totalDuration(doc);
    for (let k = 0; k < 200; k++) sceneAt(doc, (total * k) / 200); // warm-up

    const frames = 3000;
    const t0 = now();
    for (let k = 0; k < frames; k++) sceneAt(doc, (total * k) / frames);
    const perFrame = (now() - t0) / frames;

    expect(sceneAt(doc, total / 2).entities.length).toBeGreaterThanOrEqual(23);
    expect(perFrame).toBeLessThan(1);
  });
});
