/**
 * The club theme of the export (§4.4 `BoardSettings.brand`, Pro): crest and colour used by the
 * title card, the line-up card and the banner. Logic taken from MatchMind's montage
 * (`app/src/editor/theme.ts`): a club colour too dark to read on the dark band is lifted keeping
 * its hue, the background is a near-black with a hint of it, and without a colour the strongest
 * colour of the crest is used.
 */
import type { BoardDoc } from "@trama/board-core";
import { luminance } from "@trama/board-render";
import { card, ui } from "@trama/tokens";

export interface ExportLook {
  /** The club colour, readable on `background`. */
  accent: string;
  /** Background of cards and banner. */
  background: string;
  /** Text readable on the accent. */
  onAccent: string;
  /** Whether the colour is the club's (`brand.color` or the crest's), not the brand amber used without one. */
  club: boolean;
  /** The crest, decoded and ready to draw; null for none. */
  logo: CanvasImageSource | null;
  /** Natural size of the crest. */
  logoSize: { width: number; height: number } | null;
}

/** Below this luminance a colour vanishes on the dark band. */
const MIN_ACCENT_LUMINANCE = 0.1;

function rgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  return m ? [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)] : null;
}

const toHex = (c: number[]) =>
  `#${c
    .map((v) =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`.toUpperCase();

/** Between two colours: 0 = the first, 1 = the second. */
export function mix(a: string, b: string, amount: number): string {
  const [ca, cb] = [rgb(a), rgb(b)];
  return ca && cb ? toHex(ca.map((v, i) => v + (cb[i]! - v) * amount)) : a;
}

/** A club in black or navy would vanish on a dark band: lifted just enough to read, keeping its hue. */
export function visibleAccent(hex: string): string {
  if (!rgb(hex)) return ui.dark.accent;
  let out = hex;
  for (let i = 0; i < 12 && luminance(out) < MIN_ACCENT_LUMINANCE; i++) out = mix(out, card.lift, 0.08);
  return out;
}

/** The graphite with a hint of the club (BRAND e1: graphite, not a tinted near-black). */
export const darkFrom = (accent: string) => mix(card.base, accent, 0.03);

/** The look from a club colour (brand amber when missing) and a decoded crest. */
export function lookFrom(
  color: string | undefined,
  logo: { image: CanvasImageSource; width: number; height: number } | null = null,
): ExportLook {
  const club = Boolean(color && rgb(color));
  const accent = visibleAccent(club ? color! : ui.dark.accent);
  const background = darkFrom(accent);
  return {
    accent,
    club,
    background,
    onAccent: luminance(accent) > 0.3 ? background : card.lift,
    logo: logo?.image ?? null,
    logoSize: logo ? { width: logo.width, height: logo.height } : null,
  };
}

/** The strongest colour of a crest (RGBA pixels): the most common among those neither grey nor see-through. */
export function dominantColor(data: ArrayLike<number>): string | null {
  const counts = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 3 < data.length; i += 4) {
    const [r, g, b, a] = [data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!];
    if (a < 200) continue;
    const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)];
    if (hi < 40 || hi - lo < 40) continue;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bin = counts.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bin.n += 1;
    bin.r += r;
    bin.g += g;
    bin.b += b;
    counts.set(key, bin);
  }
  let best: { n: number; r: number; g: number; b: number } | null = null;
  for (const bin of counts.values()) if (!best || bin.n > best.n) best = bin;
  return best ? toHex([best.r / best.n, best.g / best.n, best.b / best.n]) : null;
}

/**
 * A data URL as a Blob without `fetch` (the site's Content-Security-Policy allows connections only to its own hosts,
 * docs/PIANO_CRITICITA.md C4).
 */
export function blobOfDataUrl(url: string): Blob {
  const comma = url.indexOf(",");
  const head = url.slice(5, comma);
  const type = head.split(";")[0] || "text/plain";
  const data = url.slice(comma + 1);
  if (!/;base64$/i.test(head)) return new Blob([decodeURIComponent(data)], { type });
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

/** Side of the square the crest is read at to find its colour. */
const SAMPLE = 64;

/** A crest (data URL or URL) decoded for drawing, with its strongest colour. Browser only; null if unreadable. */
export async function loadLogo(
  src: string,
): Promise<{ image: ImageBitmap; width: number; height: number; color: string | null } | null> {
  try {
    const blob = src.startsWith("data:") ? blobOfDataUrl(src) : await (await fetch(src)).blob();
    const image = await createImageBitmap(blob);
    let color: string | null = null;
    if (typeof OffscreenCanvas !== "undefined") {
      const ctx = new OffscreenCanvas(SAMPLE, SAMPLE).getContext("2d");
      if (ctx) {
        ctx.drawImage(image, 0, 0, SAMPLE, SAMPLE);
        color = dominantColor(ctx.getImageData(0, 0, SAMPLE, SAMPLE).data);
      }
    }
    return { image, width: image.width, height: image.height, color };
  } catch {
    return null;
  }
}

/**
 * The look of a board: its brand colour, else the crest's colour, else the brand amber. The crest
 * is loaded once here, before drawing (a canvas draws only decoded images).
 */
export async function lookOf(doc: Pick<BoardDoc, "settings">): Promise<ExportLook> {
  const brand = doc.settings.brand;
  const logo = brand?.logo ? await loadLogo(brand.logo) : null;
  return lookFrom(brand?.color ?? logo?.color ?? undefined, logo);
}
