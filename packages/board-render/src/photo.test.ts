import { createBoard, stillScene, type BoardDoc } from "@trama/board-core";
import { describe, expect, it } from "vitest";
import { drawListToCanvas } from "./canvas";
import { buildDrawList } from "./draw";
import { cropSquare, type PhotoSource } from "./primitives";
import { renderSvg } from "./svg";

function board(): BoardDoc {
  const doc = createBoard({ id: "b", now: "2026-12-03T10:00:00.000Z" });
  doc.entities = [
    { id: "a9", kind: "player", team: "A", label: "9", photo: { asset: "ph-1", crop: { x: 0.5, y: 0.4, scale: 1.5 } } },
    {
      id: "a1",
      kind: "goalkeeper",
      team: "A",
      label: "1",
      photo: { asset: "ph-missing", crop: { x: 0.5, y: 0.5, scale: 1 } },
    },
  ];
  doc.phases[0]!.positions = { a9: { x: 50, y: 34 }, a1: { x: 5, y: 34 } };
  return doc;
}

const src: PhotoSource = { width: 400, height: 300, href: "blob:https://tramafootball.app/abc" };
const photos = new Map([["ph-1", src]]);

describe("player photos (§4.1, §16.2)", () => {
  it("crops a square of the picture around the chosen centre, inside the picture", () => {
    expect(cropSquare(src, { x: 0.5, y: 0.5, scale: 1 })).toEqual({ sx: 50, sy: 0, side: 300 });
    expect(cropSquare(src, { x: 0.5, y: 0.5, scale: 2 })).toEqual({ sx: 125, sy: 75, side: 150 });
    // A centre near the edge stays inside.
    expect(cropSquare(src, { x: 0, y: 1, scale: 2 })).toEqual({ sx: 0, sy: 150, side: 150 });
  });

  it("draws the photo in the disc instead of the number, only when the photo is loaded", () => {
    const scene = stillScene(board(), 0);
    const plain = buildDrawList(scene).primitives;
    expect(plain.some((p) => p.t === "image")).toBe(false);
    expect(plain.some((p) => p.t === "text" && p.text === "9")).toBe(true);

    const withPhoto = buildDrawList(scene, { photos }).primitives;
    const img = withPhoto.filter((p) => p.t === "image");
    expect(img).toHaveLength(1);
    expect(img[0]).toMatchObject({ cx: 50, cy: 34, src, crop: { x: 0.5, y: 0.4, scale: 1.5 } });
    expect(withPhoto.some((p) => p.t === "text" && p.text === "9")).toBe(false);
    // The goalkeeper's photo is not loaded: number as before.
    expect(withPhoto.some((p) => p.t === "text" && p.text === "1")).toBe(true);
  });

  it("SVG: the picture clipped to the disc, with ids unique across SVGs", () => {
    const scene = stillScene(board(), 0);
    const a = renderSvg(scene, { photos });
    const b = renderSvg(scene, { photos });
    expect(a).toContain('<image href="blob:https://tramafootball.app/abc"');
    const id = (s: string) => /clipPath id="([^"]+)"/.exec(s)![1];
    expect(id(a)).not.toBe(id(b));
    expect(a).toContain(`clip-path="url(#${id(a)})"`);
    // Without an URL (canvas-only source) nothing is written.
    expect(renderSvg(scene, { photos: new Map([["ph-1", { width: 10, height: 10 }]]) })).not.toContain("<image");
  });

  it("canvas: clips to the disc and draws the cropped square", () => {
    const calls: unknown[][] = [];
    const ctx = new Proxy(
      {},
      {
        get: (_t, k) =>
          k === "drawImage" || k === "clip" || k === "arc"
            ? (...args: unknown[]) => calls.push([k, ...args])
            : k === "measureText"
              ? () => ({ width: 1 })
              : () => {},
        set: () => true,
      },
    ) as unknown as CanvasRenderingContext2D;
    const image = {} as CanvasImageSource;
    const list = buildDrawList(stillScene(board(), 0), { photos: new Map([["ph-1", { ...src, image }]]) });
    drawListToCanvas(ctx, list, 1050, 680);
    const draw = calls.find((c) => c[0] === "drawImage")!;
    const { sx, sy, side } = cropSquare(src, { x: 0.5, y: 0.4, scale: 1.5 });
    expect(draw.slice(1, 6)).toEqual([image, sx, sy, side, side]);
    expect(calls.filter((c) => c[0] === "clip").length).toBeGreaterThanOrEqual(2);
  });
});
