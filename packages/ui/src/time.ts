/**
 * Hour-minute text for TimeField: the field shows hh:mm on 24 hours, the app keeps "HH:MM",
 * the same value an `<input type="time">` used to give.
 */

/**
 * While typing: keeps digits only and puts the colon in (18 → 18:, 1830 → 18:30). A colon typed by hand
 * closes the hour early (9: → 09:). With `trailing` a full hour gets its colon at once; the field turns it
 * off while deleting, or the colon would come back.
 */
export function maskHm(text: string, trailing = true): string {
  const parts = [""];
  for (const ch of text) {
    const i = parts.length - 1;
    if (ch >= "0" && ch <= "9") {
      if (parts[i]!.length < 2) parts[i] += ch;
      else if (i === 0) parts.push(ch);
    } else if ((ch === ":" || ch === "." || ch === ",") && i === 0 && parts[0]) {
      parts[0] = parts[0].padStart(2, "0");
      parts.push("");
    }
  }
  if (trailing && parts.length === 1 && parts[0]!.length === 2) parts.push("");
  return parts.join(":");
}

/**
 * "18:30" (or "9:5", "9", "18:", "930", "1830", "18.30") → "18:30" / "09:05" / "09:00"; null when it is not a
 * time of day on 24 hours.
 */
export function parseHm(text: string): string | null {
  const t = text.trim();
  let m = /^(\d{1,2})(?:[:.,](\d{0,2}))?$/.exec(t);
  if (!m && /^\d{3,4}$/.test(t)) m = /^(\d{1,2})(\d{2})$/.exec(t);
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = m[2] ? Number(m[2]) : 0;
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}
