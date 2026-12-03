/**
 * The fixed texts of the reminders (docs/PIANO_GIOCATORI.md §4.3, INFORMATIVA_BOZZA.md §5): the same for everyone,
 * never a name or a value. The kind comes from push_outbox; the tap opens the player's app.
 */
export type PushKind = "wellness" | "rpe" | "callup";

export const MESSAGES: Record<PushKind, { title: string; body: string }> = {
  wellness: { title: "Trama", body: "Come stai stamattina? Compila il benessere." },
  rpe: { title: "Trama", body: "Com'è andato l'allenamento? Inserisci l'RPE." },
  callup: { title: "Trama", body: "Sei stato convocato: rispondi alla convocazione." },
};

/** What the service worker receives: text and where to go. Unknown kinds give nothing. */
export function payloadOf(kind: string, appUrl: string): string | null {
  const m = MESSAGES[kind as PushKind];
  if (!m) return null;
  return JSON.stringify({ ...m, url: `${appUrl.replace(/\/+$/, "")}/#/io`, tag: `trama-${kind}` });
}
