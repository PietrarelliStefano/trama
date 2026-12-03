import { LIMITS } from "@trama/plans";
import { describe, expect, it } from "vitest";
import { boardFeatures } from "./boardFeatures";

const free = { ...LIMITS.board.free! };
const pro = {
  ...free,
  export_max_height: 2160,
  video_watermark: false,
  pdf_watermark: false,
  svg: true,
  effects: true,
  presentation: true,
};

describe("Trama Board on each plan", () => {
  it("selling off: everything as today (SVG and presentation open, marks on the free plan)", () => {
    expect(boardFeatures(free, false)).toEqual({
      videoWatermark: true,
      pdfWatermark: true,
      svg: true,
      presentation: true,
      maxHeight: 1080,
      upsell: false,
    });
    // No usable right (limits unknown): marks on, nothing closed.
    expect(boardFeatures(null, false)).toMatchObject({ videoWatermark: true, svg: true, upsell: false });
  });

  it("selling on, free plan: SVG and presentation closed, marks on, 1080p, the offer of Pro", () => {
    expect(boardFeatures(free, true)).toEqual({
      videoWatermark: true,
      pdfWatermark: true,
      svg: false,
      presentation: false,
      maxHeight: 1080,
      upsell: true,
    });
  });

  it("Pro: no mark, 4K, SVG and presentation, no offer", () => {
    expect(boardFeatures(pro, true)).toEqual({
      videoWatermark: false,
      pdfWatermark: false,
      svg: true,
      presentation: true,
      maxHeight: 2160,
      upsell: false,
    });
    expect(boardFeatures(pro, false)).toMatchObject({ videoWatermark: false, maxHeight: 2160 });
  });
});
