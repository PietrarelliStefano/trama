/** Italian dates for lists and save status. */
import { it } from "../../it";

const time = new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit" });
const date = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", year: "numeric" });

export const formatTime = (iso: string | Date) => time.format(typeof iso === "string" ? new Date(iso) : iso);

export function formatWhen(iso: string, now = new Date()): string {
  const d = new Date(iso);
  return d.toDateString() === now.toDateString() ? it.today(time.format(d)) : `il ${date.format(d)}`;
}
