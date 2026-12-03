/** Dates and props of the admin pages, in Italian (pure, tested). */
import { it } from "../../it";

const a = it.admin;
const WEEKDAYS = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];

const two = (n: number) => String(n).padStart(2, "0");
const sameDay = (x: Date, y: Date) =>
  x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();

export const dmy = (iso: string): string => {
  const d = new Date(iso);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`;
};

export const hm = (iso: string): string => {
  const d = new Date(iso);
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
};

/** «oggi 18:42», «ieri 21:05», «lun 22:14» within a week, then «17/11». */
export function when(iso: string | null, now = new Date()): string {
  if (!iso) return a.never;
  const d = new Date(iso);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return `${a.today} ${hm(iso)}`;
  if (sameDay(d, yesterday)) return `${a.yesterday} ${hm(iso)}`;
  if (now.getTime() - d.getTime() < 6 * 86_400_000) return `${WEEKDAYS[d.getDay()]} ${hm(iso)}`;
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}`;
}

/** «Ha esportato una lavagna (mp4)», «Ha segnato le presenze (con RPE)»: the label and the allowed props. */
export function eventLabel(name: string, props: Record<string, unknown>): string {
  const base = a.events[name] ?? name;
  const extra: string[] = [];
  for (const [k, v] of Object.entries(props)) {
    if (k === "with_rpe") extra.push(v ? "con RPE" : "senza RPE");
    else if (k === "ok") {
      if (v === false) extra.push("non riuscita");
    } else if (k === "ops") extra.push(`${String(v)} operazioni`);
    else if (k === "kind" && name === "ai.used") extra.push(String(v));
    else if (typeof v === "string") extra.push(v);
  }
  return extra.length ? `${base} (${extra.join(", ")})` : base;
}

/** «ig-bio», «invito-marco», «altro: newsletter», «—» when not saved (docs/PIANO_BETA_PUBBLICA.md, block 3). */
export function originLabel(origin: string | null | undefined, detail: string | null | undefined): string {
  if (!origin) return a.originNone;
  if (origin === "invito" && detail) return `invito-${detail}`;
  if (origin === "altro" && detail) return `${a.origins.altro}: ${detail}`;
  return a.origins[origin as keyof typeof a.origins] ?? origin;
}
