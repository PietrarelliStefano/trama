/**
 * What Trama Board allows on this organisation's plan (docs/PIANO_VENDITA.md V4, BOARDMIND_PROGETTAZIONE §9.3,
 * TRAINMIND_SCORPORO §12.2). Checked in the browser, where exports happen: it can be bypassed, and that is accepted
 * (§12.1). While selling is off nothing changes for who uses the app today: SVG and presentation stay open to the
 * free plan, the video at 1080p; the marks follow the limits of the plan as before.
 */
import type { LimitValue } from "@trama/plans";

export interface BoardFeatures {
  /** «Fatto con Trama Board» on the video. */
  videoWatermark: boolean;
  /** The same mark on the PDF. */
  pdfWatermark: boolean;
  svg: boolean;
  presentation: boolean;
  /** Highest video height: 1080 or 2160. */
  maxHeight: number;
  /** Selling is on and the plan lacks something: show «Passa a Trama Board Pro». */
  upsell: boolean;
}

export function boardFeatures(limits: Record<string, LimitValue> | null, selling: boolean): BoardFeatures {
  const l = limits ?? {};
  const watermark = (key: string) => l[key] !== false;
  const height = typeof l.export_max_height === "number" && l.export_max_height >= 2160 ? 2160 : 1080;
  if (!selling)
    return {
      videoWatermark: watermark("video_watermark"),
      pdfWatermark: watermark("pdf_watermark"),
      svg: true,
      presentation: true,
      maxHeight: height,
      upsell: false,
    };
  const f = {
    videoWatermark: watermark("video_watermark"),
    pdfWatermark: watermark("pdf_watermark"),
    svg: l.svg === true,
    presentation: l.presentation === true,
    maxHeight: height,
  };
  return { ...f, upsell: f.videoWatermark || f.pdfWatermark || !f.svg || !f.presentation || f.maxHeight < 2160 };
}
