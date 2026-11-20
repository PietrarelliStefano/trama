/** Dates of the calendar in the device's time zone (events are stored with their UTC offset). */

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" + "HH:MM" in local time → ISO date-time with offset, e.g. 2026-11-24T18:00:00+01:00. */
export function localIso(date: string, time: string): string {
  const d = new Date(`${date}T${time || "00:00"}:00`);
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  return `${date}T${time || "00:00"}:00${sign}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
}

/** Local date "YYYY-MM-DD" and time "HH:MM" of an ISO date-time. */
export function localParts(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

/** Today in local time, "YYYY-MM-DD". */
export const today = () => localParts(new Date().toISOString()).date;

/** "lun 24 nov" for a list of events. */
export function dayLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });
}

/** Season of a date: from July "2026/27", before July "2025/26". */
export function seasonOf(date = new Date()): string {
  const y = date.getMonth() >= 6 ? date.getFullYear() : date.getFullYear() - 1;
  return `${y}/${String((y + 1) % 100).padStart(2, "0")}`;
}
