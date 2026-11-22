/** Colour helpers: readable text on any shirt (§12: light shirts get black numbers and labels). */

import { pitchObjects } from "@trama/tokens";

/** Parses #rgb / #rrggbb (other formats: null). */
export function parseHex(color: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return null;
  const h = m[1]!;
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h;
  return [0, 2, 4].map((k) => parseInt(full.slice(k, k + 2), 16)) as [number, number, number];
}

/** WCAG relative luminance, 0 (black) – 1 (white). */
export function luminance(color: string): number {
  const rgb = parseHex(color);
  if (!rgb) return 0.5;
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours, 1–21. */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export const INK_DARK = pitchObjects.textDark;
export const INK_LIGHT = pitchObjects.white;

/**
 * Text colour on `background`: the preferred one if it reaches WCAG 4.5:1, otherwise black or
 * white, whichever reads better.
 */
export function readableOn(background: string, preferred?: string): string {
  if (preferred && parseHex(preferred) && contrast(preferred, background) >= 4.5) return preferred;
  return contrast(INK_DARK, background) >= contrast(INK_LIGHT, background) ? INK_DARK : INK_LIGHT;
}
