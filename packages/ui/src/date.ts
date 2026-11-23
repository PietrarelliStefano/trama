/**
 * Day-month-year text for DateField: the field shows gg/mm/aaaa, the app keeps ISO days (yyyy-mm-dd),
 * the same value an `<input type="date">` used to give.
 */

/** "2026-11-23" → "23/11/2026"; anything else → "". */
export function isoToDmy(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

/**
 * While typing: keeps digits only and puts the slashes in (2311 → 23/11, 23112026 → 23/11/2026).
 * A slash typed by hand closes a part early (1/ → 01/). With `trailing` a full day or month gets
 * its slash at once (23 → 23/); the field turns it off while deleting, or the slash would come back.
 */
export function maskDmy(text: string, trailing = true): string {
  const sizes = [2, 2, 4];
  const parts = [""];
  for (const ch of text) {
    const i = parts.length - 1;
    if (ch >= "0" && ch <= "9") {
      if (parts[i]!.length < sizes[i]!) parts[i] += ch;
      else if (i < 2) parts.push(ch);
    } else if (ch === "/" && i < 2 && parts[i]) {
      parts[i] = parts[i]!.padStart(2, "0");
      parts.push("");
    }
  }
  const last = parts.length - 1;
  if (trailing && last < 2 && parts[last]!.length === sizes[last]) parts.push("");
  return parts.join("/");
}

/**
 * "23/11/2026" (or "23/11/26", "1/2/2026") → "2026-11-23"; null when it is not a real day.
 * Two-digit years are 20yy.
 */
export function dmyToIso(text: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(text.trim());
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || year < 1900 || year > 2200) return null;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > last) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
