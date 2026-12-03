/**
 * The suite's fonts in jsPDF (docs/BRAND.md §4, §13): Inter for text, Archivo for titles, Barlow Condensed for
 * figures and the Regia labels, from the TTF files
 * of `@trama/tokens/fonts/pdf` (bundled, never from a CDN). If they cannot be loaded the PDF uses its standard
 * font, so a PDF is always made.
 */
import type { jsPDF } from "jspdf";
import interRegular from "@trama/tokens/fonts/pdf/Inter_400Regular.ttf?url";
import interBold from "@trama/tokens/fonts/pdf/Inter_700Bold.ttf?url";
import barlowBold from "@trama/tokens/fonts/pdf/BarlowCondensed_700Bold.ttf?url";
import barlowExtra from "@trama/tokens/fonts/pdf/BarlowCondensed_800ExtraBold.ttf?url";
import archivoBold from "@trama/tokens/fonts/pdf/Archivo_700Bold.ttf?url";

export interface PdfFonts {
  /** Family for body text («normal» and «bold»). */
  text: string;
  /** Titles («bold»): Archivo, as typed, never in capitals (identity 3.0, I4). */
  title: string;
  /** Figures and Regia labels («bold» = 700, «extra» = 800 when the suite's fonts are there). */
  display: string;
  displayExtra: string;
  /** True with the suite's fonts: typographic characters can be written. */
  suite: boolean;
}

export const STANDARD_FONTS: PdfFonts = {
  text: "helvetica",
  title: "helvetica",
  display: "helvetica",
  displayExtra: "helvetica",
  suite: false,
};

const FILES = [
  ["Inter-Regular.ttf", interRegular, "Inter", "normal"],
  ["Inter-Bold.ttf", interBold, "Inter", "bold"],
  ["Barlow-Bold.ttf", barlowBold, "BarlowCondensed", "bold"],
  ["Barlow-ExtraBold.ttf", barlowExtra, "BarlowCondensedExtra", "bold"],
  ["Archivo-Bold.ttf", archivoBold, "Archivo", "bold"],
] as const;

let cache: Promise<string[]> | null = null;

const base64 = (buf: ArrayBuffer) => {
  const bytes = new Uint8Array(buf);
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
};

/** Adds the suite's fonts to `doc`; the standard ones when they are not available. */
export async function addSuiteFonts(doc: jsPDF): Promise<PdfFonts> {
  try {
    cache ??= Promise.all(
      FILES.map(async ([, url]) => {
        const res = await fetch(url);
        if (!res.ok) throw new Error(String(res.status));
        return base64(await res.arrayBuffer());
      }),
    );
    const data = await cache;
    FILES.forEach(([file, , family, style], i) => {
      doc.addFileToVFS(file, data[i]!);
      doc.addFont(file, family, style);
    });
    return {
      text: "Inter",
      title: "Archivo",
      display: "BarlowCondensed",
      displayExtra: "BarlowCondensedExtra",
      suite: true,
    };
  } catch {
    cache = null;
    return STANDARD_FONTS;
  }
}
