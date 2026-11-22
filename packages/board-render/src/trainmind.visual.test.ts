/**
 * Criterion 7 (§13): every BASE_DRILLS exercise converted with `fromTrainMind` and drawn by
 * board-render looks like TrainMind's current `svgBoard`. Both SVGs are rasterised with resvg at
 * the same size and compared pixel by pixel, on the whole image and on 16×16 px blocks.
 *
 * TrainMind's SVG is normalised first: its rounded background corners are removed, and its
 * `orient="auto-start-reverse"` markers become `orient="auto"` (same result for an end marker in a
 * browser, but resvg leaves them unrotated).
 * Accepted differences: anti-aliasing and TrainMind's rounding of shape coordinates to 0.1 m,
 * visible on very small spaces (worst block measured: 22%, worst image: 0.57%). Text is not
 * rasterised (no system fonts) on either side.
 */
import { fromTrainMind, stillScene, type BoardDoc, type TrainMindSchema } from "@trama/board-core";
import { Resvg } from "@resvg/resvg-js";
import { describe, expect, it } from "vitest";
import library from "../../board-core/src/fixtures/trainmind-base-drills.json";
import trainmind from "./fixtures/trainmind-svg.json";
import { renderSvg } from "./svg";

const WIDTH = 600;
const BLOCK = 16;
/** A pixel differs when a channel differs by more than this (0–255). */
const CHANNEL_TOLERANCE = 48;
/** Share of differing pixels allowed on the whole image, and in the worst block. */
const MAX_IMAGE_DIFF = 0.01;
const MAX_BLOCK_DIFF = 0.3;

const drills = library.drills as Array<{ id: string; schema: TrainMindSchema }>;
const svgs = trainmind.svgs as Record<string, string>;

const normalise = (svg: string) =>
  svg.replace(/(<rect [^>]*?) rx="[^"]*"/, "$1").replaceAll('orient="auto-start-reverse"', 'orient="auto"');

interface Raster {
  width: number;
  height: number;
  pixels: Uint8Array;
}

function raster(svg: string): Raster {
  const img = new Resvg(svg, { fitTo: { mode: "width", value: WIDTH }, font: { loadSystemFonts: false } }).render();
  // `pixels` copies the whole buffer on every access: read it once.
  return { width: img.width, height: img.height, pixels: img.pixels };
}

function compare(a: Raster, b: Raster): { image: number; block: number } {
  const { width: w, height: h } = a;
  const differs = (i: number) =>
    Math.max(
      Math.abs(a.pixels[i]! - b.pixels[i]!),
      Math.abs(a.pixels[i + 1]! - b.pixels[i + 1]!),
      Math.abs(a.pixels[i + 2]! - b.pixels[i + 2]!),
    ) > CHANNEL_TOLERANCE;
  let total = 0;
  let block = 0;
  for (let by = 0; by < h; by += BLOCK) {
    for (let bx = 0; bx < w; bx += BLOCK) {
      let d = 0;
      let n = 0;
      for (let y = by; y < Math.min(by + BLOCK, h); y++) {
        for (let x = bx; x < Math.min(bx + BLOCK, w); x++) {
          n++;
          if (differs((y * w + x) * 4)) d++;
        }
      }
      total += d;
      block = Math.max(block, d / n);
    }
  }
  return { image: total / (w * h), block };
}

const ours = (doc: BoardDoc) => raster(renderSvg(stillScene(doc, 0)));
const theirs = (id: string) => raster(normalise(svgs[id]!));
const looksSame = (r: { image: number; block: number }) => r.image < MAX_IMAGE_DIFF && r.block < MAX_BLOCK_DIFF;

describe("criterion 7: BASE_DRILLS drawn like TrainMind's svgBoard", () => {
  it("has TrainMind's SVG for every exercise of the fixture", () => {
    expect(Object.keys(svgs).sort()).toEqual(drills.map((d) => d.id).sort());
  });

  it.each(drills.map((d) => [d.id, d] as const))("%s", (id, d) => {
    const a = ours(fromTrainMind(d.schema));
    const b = theirs(id);
    expect([a.width, a.height]).toEqual([b.width, b.height]);
    const r = compare(a, b);
    expect(r.image).toBeLessThan(MAX_IMAGE_DIFF);
    expect(r.block).toBeLessThan(MAX_BLOCK_DIFF);
  });

  describe("notices real differences", () => {
    const d = drills.find((x) => x.id === "b38")!;
    const b = theirs("b38");

    it("missing arrows", () => {
      const doc = fromTrainMind(d.schema);
      doc.phases[0]!.annotations = [];
      expect(looksSame(compare(ours(doc), b))).toBe(false);
    });

    it("wrong team colour", () => {
      const doc = fromTrainMind(d.schema);
      doc.teams[0]!.primary = "#2F6FDB";
      expect(looksSame(compare(ours(doc), b))).toBe(false);
    });

    it("a player 1 m away from where TrainMind draws it", () => {
      const doc = fromTrainMind(d.schema);
      const pos = doc.phases[0]!.positions.a1!;
      doc.phases[0]!.positions.a1 = { x: pos.x + 1, y: pos.y };
      expect(looksSame(compare(ours(doc), b))).toBe(false);
    });
  });
});
