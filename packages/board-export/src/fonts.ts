/**
 * The suite's fonts for a canvas in a worker (§8, export in a worker). A worker has its own font set
 * and sees nothing the page loaded, so the page lists its `@font-face` rules and the worker registers
 * the same files (same origin, bundled from @fontsource: never a CDN).
 */
import { CARD_FONTS } from "./cards";

/** One `@font-face` rule of the page, with its file as an absolute URL. */
export interface FontSource {
  family: string;
  url: string;
  weight: string;
  style: string;
  unicodeRange?: string;
}

/** Families drawn by the exports (BRAND §4, §13): board, captions, cards; Archivo for the titles from I4. */
export const EXPORT_FAMILIES = ["Inter", "Barlow Condensed", "Archivo Variable"] as const;

/** Waits for the suite's fonts before the first frame (§12), when the page has any. */
export async function fontsReady(cards: boolean): Promise<void> {
  // In a worker `loadWorkerFonts` has already loaded every face it needs (and there `fonts.ready` may never
  // settle in Chromium): only the page waits here.
  const fonts = (globalThis as { document?: { fonts?: FontFaceSet } }).document?.fonts;
  if (!fonts) return;
  // A canvas uses only fonts already loaded: the weights of the cards are asked for by name.
  if (cards) await Promise.all(CARD_FONTS.map((f) => fonts.load(f).catch(() => [])));
  await fonts.ready;
}

const unquote = (v: string) => v.trim().replace(/^["']|["']$/g, "");

/** The first `url(…)` of a `src` descriptor, made absolute against `base`. Null without one. */
export function fontUrl(src: string, base: string): string | null {
  const m = /url\(\s*(["']?)([^"')]+)\1\s*\)/.exec(src);
  if (!m) return null;
  try {
    return new URL(m[2]!, base).href;
  } catch {
    return null;
  }
}

/**
 * True for faces with the Latin letters (Italian accents included, U+0020–00FF): the only ones a worker loads
 * (other alphabets are rare in titles and fall back to the system font).
 */
export function coversLatin(range: string | undefined): boolean {
  if (!range) return true;
  return range.split(",").some((part) => {
    const m = /U\+([0-9A-F?]+)(?:-([0-9A-F]+))?/i.exec(part.trim());
    if (!m) return false;
    const lo = parseInt(m[1]!.replace(/\?/g, "0"), 16);
    const hi = m[2] ? parseInt(m[2], 16) : parseInt(m[1]!.replace(/\?/g, "F"), 16);
    return lo <= 0x7e && hi >= 0x41;
  });
}

/** Style sheets as the CSSOM gives them, reduced to what is read here (testable without a browser). */
interface SheetLike {
  href: string | null;
  cssRules: ArrayLike<{ type?: number; style?: { getPropertyValue(name: string): string } }>;
}

/** The `@font-face` rules of the page for the export's families. Sheets that cannot be read are skipped. */
export function pageFontSources(
  sheets: ArrayLike<SheetLike> | undefined = (globalThis as { document?: { styleSheets?: ArrayLike<SheetLike> } })
    .document?.styleSheets,
  base: string = (globalThis as { document?: { baseURI?: string } }).document?.baseURI ?? "",
): FontSource[] {
  const out: FontSource[] = [];
  const families = new Set<string>(EXPORT_FAMILIES);
  for (const sheet of Array.from(sheets ?? [])) {
    let rules: SheetLike["cssRules"];
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // another origin's sheet
    }
    for (const rule of Array.from(rules)) {
      // CSSRule.FONT_FACE_RULE = 5
      if (rule.type !== 5 || !rule.style) continue;
      const family = unquote(rule.style.getPropertyValue("font-family"));
      if (!families.has(family)) continue;
      const url = fontUrl(rule.style.getPropertyValue("src"), sheet.href ?? base);
      if (!url) continue;
      const range = rule.style.getPropertyValue("unicode-range").trim();
      out.push({
        family,
        url,
        weight: rule.style.getPropertyValue("font-weight").trim() || "400",
        style: rule.style.getPropertyValue("font-style").trim() || "normal",
        ...(range ? { unicodeRange: range } : {}),
      });
    }
  }
  return out;
}

/** Registers and loads the Latin faces in the worker's font set. Faces that fail are skipped. */
export async function loadWorkerFonts(sources: readonly FontSource[]): Promise<number> {
  const g = globalThis as { fonts?: FontFaceSet; FontFace?: typeof FontFace };
  if (!g.fonts || !g.FontFace) return 0;
  const faces = sources
    .filter((s) => coversLatin(s.unicodeRange))
    .map(
      (s) =>
        new g.FontFace!(s.family, `url("${s.url}")`, {
          weight: s.weight,
          style: s.style,
          ...(s.unicodeRange ? { unicodeRange: s.unicodeRange } : {}),
        }),
    );
  const loaded = await Promise.all(
    faces.map(async (f) => {
      try {
        await f.load();
        g.fonts!.add(f);
        return 1;
      } catch {
        return 0;
      }
    }),
  );
  return loaded.reduce<number>((a, b) => a + b, 0);
}
