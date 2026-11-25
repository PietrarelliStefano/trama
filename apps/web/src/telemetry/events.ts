/**
 * The closed list of events of the beta (docs/BETA_ADMIN.md §5): actions, never contents. Each property is a
 * list of allowed strings, "int" (0–100000) or "bool". The database keeps the same list (private.event_catalog)
 * and refuses anything else; `events.test.ts` checks that the two are equal.
 */
export type PropSpec = readonly string[] | "int" | "bool";

export const EVENTS = {
  "app.open": { entry: ["direct", "link", "pwa"] },
  "page.view": {},
  "notice.seen": {},
  "player.created": {},
  "event.created": { kind: ["match", "training", "other"] },
  "attendance.saved": { with_rpe: "bool" },
  "availability.saved": {},
  "session.saved": {},
  "session.printed": {},
  "week.saved": {},
  "weekmodel.saved": {},
  "drill.saved": {},
  "season.saved": {},
  "principle.saved": {},
  "rating.saved": {},
  "evaluation.saved": {},
  "fieldmode.synced": { ops: "int" },
  "board.saved": {},
  "board.exported": { format: ["mp4", "webm", "png", "pdf", "svg"] },
  "share.created": { kind: ["session", "week"] },
  "ai.used": {
    kind: ["week", "session", "chat", "review", "exercise", "drawing", "adapt", "board", "today"],
    ok: "bool",
  },
  "import.done": { source: ["trainmind", "ical"] },
  "callup.saved": {},
  "lineup.saved": {},
  "result.saved": {},
  "matchplan.saved": {},
  "staff.invited": {},
  "search.used": {},
  "feedback.sent": { kind: ["problem", "idea", "question", "other"] },
} as const satisfies Record<string, Record<string, PropSpec>>;

export type EventName = keyof typeof EVENTS;

type Value<S> = S extends "int" ? number : S extends "bool" ? boolean : S extends readonly (infer V)[] ? V : never;

/** The properties an event accepts, all optional. */
export type EventProps<N extends EventName> = { [K in keyof (typeof EVENTS)[N]]?: Value<(typeof EVENTS)[N][K]> };

/** Events that are not a real use (they do not make a day «active»). */
export const NOT_USE: readonly EventName[] = ["app.open", "page.view", "notice.seen"];

/** Null when the properties are allowed for the event, otherwise why not (same rules as the database). */
export function propsProblem(name: string, props: Record<string, unknown>): string | null {
  const spec = (EVENTS as Record<string, Record<string, PropSpec>>)[name];
  if (!spec) return `evento sconosciuto: ${name}`;
  for (const [k, v] of Object.entries(props)) {
    const s = spec[k];
    if (!s) return `proprietà non prevista: ${k}`;
    if (s === "int") {
      if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 100000) return `numero non valido: ${k}`;
    } else if (s === "bool") {
      if (typeof v !== "boolean") return `valore non valido: ${k}`;
    } else if (typeof v !== "string" || !s.includes(v)) return `valore non previsto: ${k}`;
  }
  return null;
}

/**
 * The address as a model: ids (uuids, long codes, numbers) become `:id`, the query goes. It says where, not what:
 * `#/settimana/seduta/2026-11-16/0b9f…` → `#/settimana/seduta/:id/:id`.
 */
export function routeTemplate(hash: string): string {
  const path = (hash || "#/").replace(/[?].*$/, "");
  const parts = path.replace(/^#\/?/, "").split("/");
  const clean = parts.map((p) => {
    if (p === "") return p;
    let s = p;
    try {
      s = decodeURIComponent(p);
    } catch {
      return ":id";
    }
    if (/^[a-z][a-z-]{0,30}$/.test(s)) return s;
    return ":id";
  });
  const out = `#/${clean.join("/")}`.replace(/\/+$/, "");
  return out === "#" ? "#/" : out;
}
