/**
 * The call-up as an image (docs/SQUAD_BASE.md §4.2, F1): one opaque card in the «Regia» look of the video cards
 * (`cards.ts`: same fonts, tokens and club theme), square 1080×1080 or tall 1080×1920, to send on WhatsApp. Pure
 * drawing on any 2D context; the texts arrive ready (Italian strings live in the app), the list of players finds by
 * itself the columns and the size that fit its box.
 *
 * No `ctx.letterSpacing` (missing in Safari/WKWebView): the spaced headings go letter by letter.
 */
import { luminance, type Ctx2D } from "@trama/board-render";
import { card, cut, font, wordmarkPaths } from "@trama/tokens";
import { drawWordmark } from "./cards";
import { fitText, type Measure } from "./caption";
import type { Box } from "./layout";
import { mix, type ExportLook } from "./theme";

const DISPLAY = (size: number) => `700 ${size}px ${font.display}`;
const TEXT = (size: number) => `400 ${size}px ${font.text}`;
const TEXT_BOLD = (size: number) => `600 ${size}px ${font.text}`;
/** Identity 3.0 (BRAND §13, I4): the opponent in Archivo, as typed; date, time and numbers stay condensed. */
const TITLE = (size: number) => `700 ${size}px ${font.title}`;

/** Fonts of the call-up card, to load before drawing. */
export const CALLUP_FONTS = [DISPLAY(40), TEXT(40), TEXT_BOLD(40), TITLE(40)];

export interface CallupPlayer {
  /** Shirt number as text, or null. */
  number: string | null;
  name: string;
}

export interface CallupCardInfo {
  /** Small spaced heading: «Juniores U19 · Convocazione». */
  eyebrow: string;
  /** Large: the opponent («contro Vis Nova»). */
  title: string;
  /** In the club colour: day and kick-off. */
  when: string;
  /** One line each: meeting time and place, ground, competition. Empty lines are left out. */
  details: string[];
  /** Heading of the list: «Convocati (18)». */
  heading: string;
  players: CallupPlayer[];
  /** Shown instead of the list when nobody is called up yet. */
  empty: string;
  /** Bottom line: «Creata il 03/12 alle 11:40». */
  footer: string;
}

export interface ListLayout {
  cols: number;
  rows: number;
  /** Font size of the names. */
  size: number;
  /** Distance between two baselines. */
  lineH: number;
  colW: number;
  /** Width kept for the shirt numbers, at the left of each column. */
  numW: number;
  gap: number;
}

/**
 * Columns (1–3) and size for `n` names in `box`: the largest size at which every row fits, with fewer columns on a
 * near tie (one column reads better). Sizes from `max` down; names wider than their column are cut later with «…».
 */
export function listLayout(
  players: readonly CallupPlayer[],
  box: Pick<Box, "w" | "h">,
  measure: Measure,
  s: number,
  max = 40 * s,
): ListLayout {
  const n = Math.max(1, players.length);
  const gap = 36 * s;
  let best: ListLayout | null = null;
  for (let cols = 1; cols <= 3; cols++) {
    const rows = Math.ceil(n / cols);
    const colW = (box.w - (cols - 1) * gap) / cols;
    let size = Math.min(max, box.h / rows / 1.45);
    const fits = (z: number) => {
      const numW = players.some((p) => p.number) ? measure("00", z) + 14 * s : 0;
      return { numW, ok: players.every((p) => numW + measure(p.name, z) <= colW) };
    };
    // Shrink until the widest name fits, down to 70% (then the name is cut).
    const floor = size * 0.7;
    while (size > floor && !fits(size).ok) size *= 0.95;
    size = Math.max(size, floor);
    const layout: ListLayout = {
      cols,
      rows,
      size,
      lineH: Math.min(size * 1.45, box.h / rows),
      colW,
      numW: fits(size).numW,
      gap,
    };
    if (!best || layout.size > best.size * 1.08) best = layout;
  }
  return best!;
}

const measurer =
  (ctx: Ctx2D, style: (size: number) => string): Measure =>
  (text, size) => {
    ctx.font = style(size);
    return ctx.measureText(text).width;
  };

/** Cuts a line that does not fit, with «…» (font already set on `ctx`). */
function fitted(ctx: Ctx2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let end = text.length;
  while (end > 0 && ctx.measureText(`${text.slice(0, end)}…`).width > maxWidth) end -= 1;
  return `${text.slice(0, end).trimEnd()}…`;
}

/** Letter by letter with a gap (no `ctx.letterSpacing`). */
function fillSpaced(ctx: Ctx2D, text: string, x: number, y: number, gap: number): void {
  let at = x;
  for (const ch of text) {
    ctx.fillText(ch, at, y);
    at += ctx.measureText(ch).width + gap;
  }
}

/** Width of a spaced text, to cut it before drawing. */
function spacedWidth(ctx: Ctx2D, text: string, gap: number): number {
  let w = 0;
  for (const ch of text) w += ctx.measureText(ch).width + gap;
  return w;
}

function cutBar(ctx: Ctx2D, x: number, y: number, w: number, h: number, c: number): void {
  const k = Math.max(0, Math.min(c, w));
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w - k, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.fill();
}

/** The club colour as text on the dark background (a too dark one is lifted). */
const accentText = (look: ExportLook) =>
  luminance(look.accent) < 0.2 ? mix(look.accent, card.lift, 0.45) : look.accent;

/** The call-up card, opaque, filling the whole frame (1080×1080 or 1080×1920). */
export function drawCallupCard(ctx: Ctx2D, info: CallupCardInfo, w: number, h: number, look: ExportLook): void {
  const s = Math.min(w, h) / 1080;
  const tall = h / w > 1.3;
  const left = 72 * s;
  const right = w - 72 * s;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = look.background;
  ctx.fillRect(0, 0, w, h);

  // Crest at the top right; the texts above the list keep clear of it.
  const crest = look.logo && look.logoSize ? (tall ? 190 : 150) * s : 0;
  if (crest && look.logo && look.logoSize) {
    const fit = Math.min(crest / look.logoSize.width, crest / look.logoSize.height);
    const [cw, ch] = [look.logoSize.width * fit, look.logoSize.height * fit];
    ctx.drawImage(look.logo, right - crest / 2 - cw / 2, (tall ? 110 : 64) * s + crest / 2 - ch / 2, cw, ch);
  }
  const head = right - left - (crest ? crest + 32 * s : 0);
  let y = (tall ? 150 : 104) * s;

  // Eyebrow: a short bar in the club colour and the spaced heading.
  ctx.fillStyle = look.accent;
  cutBar(ctx, left, y - 16 * s, 56 * s, 10 * s, cut.sm * s);
  ctx.fillStyle = card.eyebrow;
  ctx.font = DISPLAY(28 * s);
  const gapE = 4.6 * s;
  let eyebrow = info.eyebrow.toUpperCase();
  while (eyebrow.length > 1 && spacedWidth(ctx, eyebrow, gapE) > head - 76 * s)
    eyebrow = `${eyebrow.slice(0, -2).trimEnd()}…`;
  fillSpaced(ctx, eyebrow, left + 76 * s, y, gapE);

  // Title: the opponent, large, two lines at most, then smaller.
  const title = fitText(info.title, head, (tall ? 116 : 92) * s, measurer(ctx, TITLE), 2, 0.45);
  y += 34 * s + title.fontSize * 0.8;
  ctx.fillStyle = card.title;
  ctx.font = TITLE(title.fontSize);
  title.lines.forEach((line, k) => ctx.fillText(line, left, y + k * title.fontSize * 0.95));
  y += (title.lines.length - 1) * title.fontSize * 0.95;

  if (info.when.trim()) {
    const size = (tall ? 50 : 42) * s;
    y += 22 * s + size * 0.85;
    ctx.fillStyle = accentText(look);
    ctx.font = DISPLAY(size);
    ctx.fillText(fitted(ctx, info.when.toUpperCase(), right - left), left, y);
  }

  const details = info.details.map((d) => d.trim()).filter(Boolean);
  if (details.length) {
    const size = (tall ? 32 : 28) * s;
    y += 14 * s;
    ctx.fillStyle = card.body;
    ctx.font = TEXT(size);
    for (const d of details) {
      y += size * 1.4;
      ctx.fillText(fitted(ctx, d, right - left), left, y);
    }
  }

  // Rule and heading of the list.
  y += 34 * s;
  ctx.fillStyle = card.rule;
  ctx.fillRect(left, y, right - left, Math.max(1, s));
  y += 30 * s + 26 * s;
  ctx.fillStyle = card.eyebrow;
  ctx.font = DISPLAY(26 * s);
  fillSpaced(ctx, fitted(ctx, info.heading.toUpperCase(), right - left), left, y, 4 * s);
  y += 22 * s;

  // The list, in the box left above the footer.
  const footerY = h - 46 * s;
  const box = { x: left, y, w: right - left, h: footerY - 40 * s - y };
  if (!info.players.length) {
    ctx.fillStyle = card.body;
    ctx.font = TEXT(34 * s);
    ctx.fillText(fitted(ctx, info.empty, box.w), left, box.y + 34 * s * 1.2);
  } else {
    const L = listLayout(info.players, box, measurer(ctx, TEXT_BOLD), s, (tall ? 56 : 46) * s);
    info.players.forEach((p, i) => {
      const col = Math.floor(i / L.rows);
      const row = i % L.rows;
      const x = box.x + col * (L.colW + L.gap);
      const base = box.y + row * L.lineH + L.size;
      if (p.number) {
        ctx.fillStyle = accentText(look);
        ctx.font = DISPLAY(L.size);
        ctx.textAlign = "right";
        ctx.fillText(p.number, x + L.numW - 14 * s, base);
        ctx.textAlign = "left";
      }
      ctx.fillStyle = card.title;
      ctx.font = TEXT_BOLD(L.size);
      ctx.fillText(fitted(ctx, p.name, L.colW - L.numW), x + L.numW, base);
    });
  }

  // Footer: when the image was made (the call-up may change after it is sent).
  ctx.fillStyle = card.faint;
  ctx.font = TEXT(22 * s);
  // The wordmark at the bottom right (BRAND e1), on the footer's line.
  const markH = 34 * s;
  const markW = drawWordmark(
    ctx,
    right - (wordmarkPaths.width / wordmarkPaths.height) * markH,
    footerY - markH * 0.8,
    markH,
  );
  ctx.fillText(fitted(ctx, info.footer, right - left - markW - 24 * s), left, footerY);
  ctx.restore();
}
