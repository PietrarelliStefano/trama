/**
 * The Monday email of the beta (docs/BETA_ADMIN.md §10, P3), from what `beta_digest()` returns. Pure: no network,
 * tested. Names and counts only, never the text of a report; the link opens the dashboard.
 */
export interface Digest {
  to: string[];
  testers: number;
  active: number;
  activePrev: number;
  newTesters: string[];
  activated: string[];
  stopped: { name: string; days: number | null }[];
  feedbackNew: number;
  feedbackWeek: Partial<Record<"problem" | "idea" | "question" | "other", number>>;
  errorsWeek: number;
  errorKindsNew: number;
  answersWeek: number;
  average: number | null;
  /** Testers who joined in the week by origin (docs/PIANO_BETA_PUBBLICA.md, block 3); absent from older databases. */
  newByOrigin?: Record<string, number>;
}

/** The origins in the order of the list of the public beta, then the others. */
const ORIGINS = [
  "ig-bio",
  "ig-reel",
  "tiktok",
  "yt",
  "sito",
  "passaparola",
  "invito",
  "altro",
  "diretto",
  "sconosciuta",
];

/** «ig-bio 3, sito 1, passaparola 1», biggest first, or «nessuno». */
export function originCounts(byOrigin: Record<string, number> | undefined): string {
  const rows = Object.entries(byOrigin ?? {}).filter(([, n]) => n > 0);
  rows.sort(([a, x], [b, y]) => y - x || ORIGINS.indexOf(a) - ORIGINS.indexOf(b));
  return rows.length ? rows.map(([k, n]) => `${k} ${n}`).join(", ") : "nessuno";
}

const KINDS = { problem: "problemi", idea: "idee", question: "domande", other: "altro" } as const;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const list = (names: readonly string[]) => (names.length ? names.join(", ") : "nessuno");

const delta = (now: number, before: number) =>
  now === before
    ? "come la settimana prima"
    : `${now > before ? "+" : "−"}${Math.abs(now - before)} sulla settimana prima`;

/** Subject, plain text and HTML of the email. */
export function digestEmail(d: Digest, dashboardUrl: string): { subject: string; text: string; html: string } {
  const week = Object.entries(d.feedbackWeek)
    .filter(([, n]) => (n ?? 0) > 0)
    .map(([k, n]) => `${n} ${KINDS[k as keyof typeof KINDS]}`)
    .join(", ");
  const stopped = d.stopped.map((s) => (s.days === null ? `${s.name} (mai usata)` : `${s.name} (da ${s.days} giorni)`));
  const lines: [string, string][] = [
    ["Tester attivi", `${d.active} su ${d.testers} (${delta(d.active, d.activePrev)})`],
    ["Entrati", list(d.newTesters)],
    ["Da dove sono arrivati", originCounts(d.newByOrigin)],
    ["Hanno programmato la prima settimana", list(d.activated)],
    ["Fermi, da sentire", list(stopped)],
    ["Segnalazioni", `${d.feedbackNew} da leggere${week ? ` · questa settimana ${week}` : ""}`],
    ["Errori", `${d.errorsWeek} questa settimana · ${d.errorKindsNew} di tipo nuovo`],
    [
      "«Quanto ti mancherebbe Trama?»",
      `${d.answersWeek} risposte nuove${d.average === null ? "" : ` · media ${String(d.average).replace(".", ",")} su 5`}`,
    ],
  ];
  const subject = `Trama, la beta questa settimana: ${d.active} attivi su ${d.testers}${d.stopped.length ? `, ${d.stopped.length} fermi` : ""}`;
  const text = `${lines.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nDashboard: ${dashboardUrl}\n`;
  const html = `<!doctype html><html lang="it"><body style="font-family:Inter,Arial,sans-serif">
<h1 style="font-size:20px">La beta di Trama questa settimana</h1>
<table cellpadding="6" style="border-collapse:collapse">${lines
    .map(([k, v]) => `<tr><th align="left" valign="top">${esc(k)}</th><td>${esc(v)}</td></tr>`)
    .join("")}</table>
<p><a href="${esc(dashboardUrl)}">Apri la dashboard</a></p>
</body></html>`;
  return { subject, text, html };
}
