/**
 * Caption fitting (§12): «va a capo su massimo 2 righe, poi si riduce». Pure: text width comes
 * from a `measure` function (canvas `measureText` in the browser, an estimate in tests).
 */

export type Measure = (text: string, fontSize: number) => number;

export interface FittedText {
  lines: string[];
  fontSize: number;
}

function wrap(words: string[], size: number, maxWidth: number, measure: Measure): string[] {
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && measure(next, size) > maxWidth) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Fits `text` in `maxLines` lines of at most `maxWidth`: first wraps, then shrinks the font down
 * to `minScale` of `fontSize`, and as a last resort shortens the last line with «…».
 */
export function fitText(
  text: string,
  maxWidth: number,
  fontSize: number,
  measure: Measure,
  maxLines = 2,
  minScale = 0.6,
): FittedText {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return { lines: [], fontSize };
  for (let size = fontSize; size >= fontSize * minScale - 1e-9; size *= 0.92) {
    const lines = wrap(words, size, maxWidth, measure);
    if (lines.length <= maxLines && lines.every((l) => measure(l, size) <= maxWidth)) return { lines, fontSize: size };
  }
  const size = fontSize * minScale;
  const lines = wrap(words, size, maxWidth, measure).slice(0, maxLines);
  let last = lines[maxLines - 1] ?? "";
  while (last.length > 1 && measure(`${last}…`, size) > maxWidth) last = last.slice(0, -1).trimEnd();
  lines[lines.length - 1] = `${last}…`;
  return { lines, fontSize: size };
}
