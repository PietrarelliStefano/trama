import { describe, expect, it } from "vitest";
import { arrowPath, progressAt, tipAt } from "./arrow";

/** Where the texts and the button sit (fractions of the screen), measured on the page. */
const TEXTS = {
  wide: { x0: 0.36, x1: 0.64, y0: 0.22, y1: 0.7 },
  tall: { x0: 0.05, x1: 0.95, y0: 0.2, y1: 0.72 },
};

describe("sign-in arrow", () => {
  for (const [name, w, h, box] of [
    ["desktop", 1440, 900, TEXTS.wide],
    ["laptop", 1280, 800, TEXTS.wide],
    ["phone", 390, 844, TEXTS.tall],
  ] as const) {
    it(`never runs under the texts (${name})`, () => {
      const path = arrowPath(w, h);
      for (const s of path.samples) {
        const inside = s.x > box.x0 * w && s.x < box.x1 * w && s.y > box.y0 * h && s.y < box.y1 * h;
        expect(inside).toBe(false);
        expect(s.x).toBeGreaterThanOrEqual(0);
        expect(s.x).toBeLessThanOrEqual(w);
        expect(s.y).toBeLessThanOrEqual(h);
      }
    });
  }

  it("follows the mouse along the path, and ignores it far away", () => {
    const path = arrowPath(1440, 900);
    const start = path.samples[0]!;
    const end = path.samples[path.samples.length - 1]!;
    expect(progressAt(path, start, 50)).toBe(0);
    expect(progressAt(path, end, 50)).toBe(1);
    const mid = path.samples[120]!;
    expect(progressAt(path, { x: mid.x + 10, y: mid.y }, 50)).toBeCloseTo(mid.at / path.length, 1);
    expect(progressAt(path, { x: 720, y: 450 }, 50)).toBeNull();
  });

  it("puts the tip on the path, pointing forward", () => {
    const path = arrowPath(1440, 900);
    const tip = tipAt(path, 1);
    const end = path.samples[path.samples.length - 1]!;
    expect(Math.hypot(tip.at.x - end.x, tip.at.y - end.y)).toBeLessThan(1);
    // At the end the run goes up the screen.
    expect(Math.sin(tip.angle)).toBeLessThan(0);
  });
});
