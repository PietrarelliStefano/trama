/** Still exports (§8): PNG per phase, SVG per phase, JSON, and file names. */
import { serializeBoard, stillScene, type BoardDoc } from "@trama/board-core";
import { renderSvg } from "@trama/board-render";
import { fontsReady } from "./fonts";
import { drawFrame, framedFor, layoutFor, type FrameOptions } from "./frame";
import { it } from "./it";
import { frameSize, type Aspect, type Resolution } from "./layout";
import { lookOf } from "./theme";

/** A file-name-safe version of the title: lowercase ASCII words joined by hyphens. */
export function slug(title: string): string {
  const s = title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return s || it.defaultName;
}

/** File name for an export: `uscita-dal-basso.mp4`, `uscita-dal-basso-fase-2.png`. */
export function fileName(doc: Pick<BoardDoc, "title">, extension: string, phaseIndex?: number): string {
  const base = slug(doc.title);
  return phaseIndex === undefined ? `${base}.${extension}` : `${base}-${it.phaseFile(phaseIndex)}.${extension}`;
}

export interface PngOptions extends FrameOptions {
  aspect?: Aspect;
  resolution?: Resolution;
}

/** Phase `i` as a PNG frame (movement completed, every annotation visible). Browser only. */
export async function exportPng(doc: BoardDoc, phaseIndex: number, options: PngOptions = {}): Promise<Blob> {
  const { width, height } = frameSize(options.aspect ?? doc.settings.aspect, options.resolution ?? 1080);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const branded = options.banner === true || doc.settings.brand?.watermark === true;
  await fontsReady(branded || framedFor(doc, options));
  const frame = branded && !options.look ? { ...options, look: await lookOf(doc) } : options;
  drawFrame(ctx, doc, stillScene(doc, phaseIndex), layoutFor(doc, width, height, frame), frame);
  return canvas.convertToBlob({ type: "image/png" });
}

/** Phase `i` as a standalone SVG (vector: PDF, ebooks). */
export function exportSvg(doc: BoardDoc, phaseIndex: number): Blob {
  return new Blob([renderSvg(stillScene(doc, phaseIndex), { label: doc.title })], { type: "image/svg+xml" });
}

/** The board itself, to save or share. */
export function exportJson(doc: BoardDoc): Blob {
  return new Blob([serializeBoard(doc)], { type: "application/json" });
}
