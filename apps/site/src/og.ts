/**
 * Open Graph pictures (docs/PIANO_SITO.md S6): 1200 × 630 PNG for chats and social networks, which do not show SVG.
 * `ogSvg` is pure (the card as SVG: wordmark, eyebrow, title, the board's first frame); `ogRenderer` rasterises it with
 * resvg compiled to WebAssembly, so the Vercel function needs no native module. Fonts: the TTF of @trama/tokens
 * (resvg does not read woff2), Archivo 680 for the title, Inter for the rest, Barlow Condensed for the shirt numbers.
 */
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import { ui } from "@trama/tokens";
import wordmark from "@trama/tokens/icons/trama-wordmark-dark.svg?raw";
import { it } from "./it";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/** The font files the renderer needs, in `@trama/tokens/fonts/pdf/` (copied next to the function by the build). */
export const OG_FONTS = [
  "Archivo_680SemiBold.ttf",
  "Inter_400Regular.ttf",
  "Inter_700Bold.ttf",
  "BarlowCondensed_800ExtraBold.ttf",
];

const c = ui.dark;
const PAD = 64;
const TEXT_W = 440;
const TITLE_SIZE = 50;
const TITLE_LINE = 58;
const MAX_LINES = 4;
/** Archivo 680 averages about 0.48 em per character on Italian titles (spaces and digits included): enough to wrap without measuring. */
const CHARS_PER_LINE = Math.floor(TEXT_W / (TITLE_SIZE * 0.48));

const esc = (s: string) =>
  s.replace(/[<>&'"]/g, (ch) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[ch]!);

/** Words to lines of at most `max` characters; the last line ends with «…» when the text does not fit. */
export function wrap(text: string, max = CHARS_PER_LINE, lines = MAX_LINES): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (next.length <= max || !line) line = next;
    else {
      out.push(line);
      line = word;
    }
  }
  if (line) out.push(line);
  if (out.length <= lines) return out;
  const kept = out.slice(0, lines);
  kept[lines - 1] = `${kept[lines - 1]!.replace(/[\s,.;:]+$/, "")}…`;
  return kept;
}

/** An SVG document placed in a box of the card (keeps its own viewBox, centred). */
function place(svg: string, x: number, y: number, w: number, h: number): string {
  return svg.replace(/<\?xml[^>]*>\s*/, "").replace(/<svg\b([^>]*)>/, (_, attrs: string) => {
    const kept = attrs.replace(/\s(?:width|height|x|y|role|aria-label)="[^"]*"/g, "");
    return `<svg${kept} x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet">`;
  });
}

export interface OgCard {
  /** Small line above the title (category of an exercise, «Lavagna condivisa»…). */
  eyebrow: string;
  title: string;
  /** Lines of the title as written (the home's payoff); absent = `title` wrapped. */
  lines?: readonly string[];
  /** The board's first frame (`boardView(...).svg`); absent = text only. */
  boardSvg?: string;
}

export function ogSvg(card: OgCard): string {
  const lines = card.lines ?? wrap(card.title, card.boardSvg ? CHARS_PER_LINE : CHARS_PER_LINE * 2);
  const titleTop = OG_HEIGHT / 2 - ((lines.length - 1) * TITLE_LINE) / 2 + 10;
  const title = lines.map((l, i) => `<tspan x="${PAD}" y="${titleTop + i * TITLE_LINE}">${esc(l)}</tspan>`).join("");
  const boardX = PAD + TEXT_W + 24;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}" viewBox="0 0 ${OG_WIDTH} ${OG_HEIGHT}">` +
    `<rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="${c.bg}"/>` +
    place(wordmark, PAD, PAD - 8, 117, 50) +
    `<text x="${PAD}" y="${titleTop - TITLE_LINE - 6}" font-family="Inter" font-weight="700" font-size="24" fill="${c.textMuted}">${esc(card.eyebrow)}</text>` +
    `<text font-family="Archivo" font-weight="680" font-size="${TITLE_SIZE}" letter-spacing="-0.5" fill="${c.text}">${title}</text>` +
    `<text x="${PAD}" y="${OG_HEIGHT - PAD + 8}" font-family="Inter" font-weight="400" font-size="24" fill="${c.textMuted}">${esc(it.domain)}</text>` +
    (card.boardSvg ? place(card.boardSvg, boardX, PAD, OG_WIDTH - boardX - PAD / 2, OG_HEIGHT - 2 * PAD) : "") +
    `</svg>`
  );
}

export interface OgFiles {
  wasm: Uint8Array;
  fonts: Uint8Array[];
}

/** A PNG renderer; the WebAssembly module starts once per process, at the first picture. */
export function ogRenderer(load: () => OgFiles): (card: OgCard) => Promise<Uint8Array> {
  let ready: Promise<Uint8Array[]> | undefined;
  return async (card) => {
    ready ??= (async () => {
      const files = load();
      await initWasm(files.wasm);
      return files.fonts;
    })();
    const fonts = await ready;
    const svg = ogSvg(card);
    return new Resvg(svg, {
      font: { fontBuffers: fonts, defaultFontFamily: "Inter", sansSerifFamily: "Inter" },
      fitTo: { mode: "width", value: OG_WIDTH },
    })
      .render()
      .asPng();
  };
}
